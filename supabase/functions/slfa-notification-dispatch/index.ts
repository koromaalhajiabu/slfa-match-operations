import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-slfa-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type SecretMap = Record<string, string>;
type ChannelStatus = "pending" | "sent" | "failed" | "disabled" | "not_configured";

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
if (!supabaseUrl || !serviceKey) throw new Error("Supabase service environment is not configured.");

const admin = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function getSecrets(): Promise<SecretMap> {
  const { data, error } = await admin.rpc("get_slfa_notification_secrets");
  if (error) throw new Error("Could not read secured provider settings: " + error.message);
  const out: SecretMap = {};
  for (const item of data ?? []) {
    if (item?.name && typeof item.secret_value === "string") out[item.name] = item.secret_value;
  }
  return out;
}

async function getCaller(req: Request) {
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return null;
  const token = authorization.slice(7);
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return null;
  const { data: memberships, error: membershipError } = await admin
    .from("user_memberships")
    .select("role")
    .eq("user_id", data.user.id)
    .eq("is_active", true);
  if (membershipError) throw new Error("Could not verify application role.");
  const roles = (memberships ?? []).map((x: {role:string}) => x.role);
  return {
    user: data.user,
    roles,
    developer: roles.includes("developer"),
    administrator: roles.some((r: string) => ["developer","super_admin","slfa_admin","competition_admin"].includes(r)),
  };
}

async function sendEmail(to: string, title: string, body: string, secrets: SecretMap, idempotencyKey: string) {
  const key = secrets.RESEND_API_KEY;
  const from = secrets.RESEND_FROM_EMAIL;
  if (!key || !from) return { status: "not_configured" as ChannelStatus, error: "Resend API key or verified sender address is missing." };
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Authorization": "Bearer " + key,
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify({ from, to: [to], subject: title, text: body }),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 800);
    return { status: "failed" as ChannelStatus, error: "Resend rejected the message (" + response.status + "): " + detail };
  }
  return { status: "sent" as ChannelStatus, error: null };
}

async function sendSms(to: string, body: string, secrets: SecretMap) {
  const sid = secrets.TWILIO_ACCOUNT_SID;
  const token = secrets.TWILIO_AUTH_TOKEN;
  const from = secrets.TWILIO_FROM_NUMBER;
  if (!sid || !token || !from) return { status: "not_configured" as ChannelStatus, error: "Twilio Account SID, Auth Token or sender number is missing." };
  const form = new URLSearchParams({ To: to, From: from, Body: body.slice(0, 1500) });
  const response = await fetch("https://api.twilio.com/2010-04-01/Accounts/" + sid + "/Messages.json", {
    method: "POST",
    headers: {
      "Authorization": "Basic " + btoa(sid + ":" + token),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: form,
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 800);
    return { status: "failed" as ChannelStatus, error: "Twilio rejected the message (" + response.status + "): " + detail };
  }
  return { status: "sent" as ChannelStatus, error: null };
}

async function sendPush(userId: string, title: string, body: string, secrets: SecretMap) {
  const publicKey = secrets.VAPID_PUBLIC_KEY;
  const privateKey = secrets.VAPID_PRIVATE_KEY;
  const subject = secrets.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) {
    return { status: "not_configured" as ChannelStatus, error: "VAPID public/private keys and subject are missing." };
  }
  const { data: subscriptions, error } = await admin
    .from("notification_push_subscriptions")
    .select("id,endpoint,p256dh,auth_key")
    .eq("user_id", userId);
  if (error) return { status: "failed" as ChannelStatus, error: "Could not load browser push subscriptions." };
  if (!subscriptions?.length) return { status: "not_configured" as ChannelStatus, error: "The user has not enabled browser push on a device." };

  const webPushModule = await import("npm:web-push@3.6.7");
  const webpush = webPushModule.default;
  webpush.setVapidDetails(subject, publicKey, privateKey);
  let delivered = 0;
  const errors: string[] = [];
  for (const sub of subscriptions) {
    try {
      await webpush.sendNotification({
        endpoint: sub.endpoint,
        keys: { p256dh: sub.p256dh, auth: sub.auth_key },
      }, JSON.stringify({
        title,
        body,
        url: "https://koromaalhajiabu.github.io/slfa-match-operations/",
      }));
      delivered += 1;
    } catch (error) {
      const statusCode = Number((error as {statusCode?:number})?.statusCode ?? 0);
      if (statusCode === 404 || statusCode === 410) {
        await admin.from("notification_push_subscriptions").delete().eq("id", sub.id);
      } else {
        errors.push(String((error as Error)?.message ?? error).slice(0, 300));
      }
    }
  }
  if (delivered > 0) return { status: "sent" as ChannelStatus, error: errors.length ? errors.join("; ") : null };
  return { status: "failed" as ChannelStatus, error: errors.join("; ") || "No browser push subscription accepted the message." };
}

function channelTerminal(status: ChannelStatus) {
  return status === "sent" || status === "disabled";
}

async function dispatchPending(secrets: SecretMap, maxRows = 40) {
  const { data: rows, error } = await admin
    .from("notification_outbox")
    .select("*")
    .in("overall_status", ["pending", "partial"])
    .order("created_at", { ascending: true })
    .limit(maxRows);
  if (error) throw new Error("Notification queue could not be read: " + error.message);

  let processed = 0;
  const results: Array<{id:string;email:string;sms:string;push:string}> = [];
  for (const row of rows ?? []) {
    const { data: preference } = await admin
      .from("user_notification_preferences")
      .select("*")
      .eq("user_id", row.target_user_id)
      .maybeSingle();
    const prefs = preference ?? { email_enabled: true, sms_enabled: false, push_enabled: false, phone_e164: null };
    const { data: authUser } = await admin.auth.admin.getUserById(row.target_user_id);
    const userEmail = authUser?.user?.email ?? null;
    let emailStatus = row.email_status as ChannelStatus;
    let smsStatus = row.sms_status as ChannelStatus;
    let pushStatus = row.push_status as ChannelStatus;
    const errors: string[] = [];

    if (!channelTerminal(emailStatus)) {
      if (!prefs.email_enabled) emailStatus = "disabled";
      else if (!userEmail) { emailStatus = "failed"; errors.push("Recipient email is unavailable."); }
      else {
        const result = await sendEmail(userEmail, row.title, row.message, secrets, "slfa-" + row.id + "-email");
        emailStatus = result.status;
        if (result.error) errors.push(result.error);
      }
    }
    if (!channelTerminal(smsStatus)) {
      if (!prefs.sms_enabled) smsStatus = "disabled";
      else if (!prefs.phone_e164) { smsStatus = "failed"; errors.push("SMS is enabled but no E.164 phone number is saved."); }
      else {
        const result = await sendSms(prefs.phone_e164, row.title + ": " + row.message, secrets);
        smsStatus = result.status;
        if (result.error) errors.push(result.error);
      }
    }
    if (!channelTerminal(pushStatus)) {
      if (!prefs.push_enabled) pushStatus = "disabled";
      else {
        const result = await sendPush(row.target_user_id, row.title, row.message, secrets);
        pushStatus = result.status;
        if (result.error) errors.push(result.error);
      }
    }

    const allTerminal = channelTerminal(emailStatus) && channelTerminal(smsStatus) && channelTerminal(pushStatus);
    const anyFailed = [emailStatus,smsStatus,pushStatus].some(x => x === "failed");
    const anyPending = [emailStatus,smsStatus,pushStatus].some(x => x === "pending" || x === "not_configured");
    const overall = anyPending ? "partial" : anyFailed ? "failed" : "sent";

    const { error: updateError } = await admin.from("notification_outbox").update({
      email_status: emailStatus,
      sms_status: smsStatus,
      push_status: pushStatus,
      overall_status: overall,
      attempt_count: Number(row.attempt_count ?? 0) + 1,
      last_attempt_at: new Date().toISOString(),
      last_error: errors.length ? errors.join(" | ").slice(0, 2000) : null,
      dispatched_at: allTerminal ? new Date().toISOString() : null,
    }).eq("id", row.id);
    if (updateError) console.error("Could not persist notification delivery state", row.id, updateError.message);

    processed += 1;
    results.push({ id: row.id, email: emailStatus, sms: smsStatus, push: pushStatus });
  }
  return { processed, results };
}


async function scanStorageUsage() {
  const { data: buckets, error: bucketError } = await admin.storage.listBuckets();
  if (bucketError) throw new Error("Storage bucket inventory failed: " + bucketError.message);
  let objectCount = 0;
  let bytesScanned = 0;
  let scanComplete = true;
  let foldersScanned = 0;
  const maxObjects = 2000;
  const maxFolders = 500;

  for (const bucket of buckets ?? []) {
    const pendingFolders = [""];
    while (pendingFolders.length) {
      const folder = pendingFolders.shift() ?? "";
      foldersScanned += 1;
      if (foldersScanned > maxFolders || objectCount >= maxObjects) {
        scanComplete = false;
        break;
      }
      for (let offset = 0; ; offset += 100) {
        const limit = Math.min(100, maxObjects - objectCount);
        if (limit <= 0) {
          scanComplete = false;
          break;
        }
        const { data: items, error } = await admin.storage.from(bucket.id).list(folder, {
          limit,
          offset,
          sortBy: { column: "name", order: "asc" },
        });
        if (error) throw new Error("Storage inventory failed for bucket " + bucket.id + ": " + error.message);
        const rows = items ?? [];
        for (const item of rows) {
          if (item.id === null) {
            pendingFolders.push(folder ? folder + "/" + item.name : item.name);
          } else {
            objectCount += 1;
            const size = Number(item.metadata?.size ?? 0);
            if (Number.isFinite(size) && size > 0) bytesScanned += size;
          }
        }
        if (rows.length < limit) break;
        if (objectCount >= maxObjects) {
          scanComplete = false;
          break;
        }
      }
      if (!scanComplete) break;
    }
    if (!scanComplete) break;
  }

  return {
    ok: true,
    bucket_count: buckets?.length ?? 0,
    object_count: objectCount,
    object_count_scanned: objectCount,
    bytes_scanned: bytesScanned,
    folders_scanned: foldersScanned,
    scan_complete: scanComplete,
    scan_cap_objects: maxObjects,
  };
}

async function handleRequest(req: Request) {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "POST required." }, 405);

  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action ?? "dispatch");
    const caller = await getCaller(req);
    let cronAuthorized = false;

    if (!caller) {
      const supplied = req.headers.get("x-slfa-cron-secret");
      if (supplied) {
        const secrets = await getSecrets();
        cronAuthorized = Boolean(secrets.SLFA_CRON_SECRET) && supplied === secrets.SLFA_CRON_SECRET;
      }
      if (!cronAuthorized) return json({ error: "Authentication required." }, 401);
    }

    if (action === "public-key") {
      if (!caller) return json({ error: "A signed-in user is required." }, 401);
      const secrets = await getSecrets();
      if (!secrets.VAPID_PUBLIC_KEY) return json({ error: "Browser push is not configured yet." }, 503);
      return json({ publicKey: secrets.VAPID_PUBLIC_KEY });
    }

    if (action === "status") {
      if (!caller?.developer) return json({ error: "Developer access required." }, 403);
      const secrets = await getSecrets();
      return json({
        email: Boolean(secrets.RESEND_API_KEY && secrets.RESEND_FROM_EMAIL),
        emailApiKey: Boolean(secrets.RESEND_API_KEY),
        emailSender: Boolean(secrets.RESEND_FROM_EMAIL),
        sms: Boolean(secrets.TWILIO_ACCOUNT_SID && secrets.TWILIO_AUTH_TOKEN && secrets.TWILIO_FROM_NUMBER),
        smsAccountSid: Boolean(secrets.TWILIO_ACCOUNT_SID),
        smsAuthToken: Boolean(secrets.TWILIO_AUTH_TOKEN),
        smsSender: Boolean(secrets.TWILIO_FROM_NUMBER),
        push: Boolean(secrets.VAPID_PUBLIC_KEY && secrets.VAPID_PRIVATE_KEY && secrets.VAPID_SUBJECT),
        githubDeploy: Boolean(secrets.GITHUB_DEPLOY_TOKEN),
        githubPushDeployment: true,
      });
    }


    if (action === "health") {
      if (!caller?.developer) return json({ error: "Developer access required." }, 403);
      const databaseStarted = performance.now();
      const { data: control, error: databaseError } = await admin
        .from("system_controls")
        .select("current_version,operating_state,updated_at")
        .eq("id", 1)
        .single();
      if (databaseError) throw new Error("Database health query failed: " + databaseError.message);
      const databaseLatencyMs = Math.round(performance.now() - databaseStarted);
      const secrets = await getSecrets();
      const storage = await scanStorageUsage();
      const { count: pushDeviceCount, error: pushDeviceError } = await admin
        .from("notification_push_subscriptions")
        .select("id", { count: "exact", head: true });
      if (pushDeviceError) throw new Error("Push device inventory failed: " + pushDeviceError.message);
      const { count: pushEnabledUsers, error: pushPreferenceError } = await admin
        .from("user_notification_preferences")
        .select("user_id", { count: "exact", head: true })
        .eq("push_enabled", true);
      if (pushPreferenceError) throw new Error("Push preferences inventory failed: " + pushPreferenceError.message);
      const { data: failedRows, error: failedError } = await admin
        .from("notification_outbox")
        .select("id,title,last_error,last_attempt_at,created_at")
        .eq("overall_status", "failed")
        .order("last_attempt_at", { ascending: false })
        .limit(6);
      if (failedError) throw new Error("Notification failure history could not be read: " + failedError.message);
      const { data: errorEvents, error: eventError } = await admin
        .from("system_activity_logs")
        .select("id,event_type,page,occurred_at")
        .or("event_type.ilike.%error%,event_type.ilike.%fail%")
        .order("occurred_at", { ascending: false })
        .limit(6);
      if (eventError) throw new Error("Application error history could not be read: " + eventError.message);
      const redact = (value: unknown) => String(value ?? "")
        .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email redacted]")
        .replace(/\+?\d[\d\s().-]{7,}\d/g, "[number redacted]")
        .slice(0, 240);
      const recentErrors = [
        ...(failedRows ?? []).map((row: any) => ({
          source: "Notification delivery",
          event: row.title || "Failed notification",
          description: redact(row.last_error || "Delivery attempt failed."),
          occurred_at: row.last_attempt_at || row.created_at,
        })),
        ...(errorEvents ?? []).map((row: any) => ({
          source: "Application activity",
          event: row.event_type,
          description: "Recorded error event on " + (row.page || "the application"),
          occurred_at: row.occurred_at,
        })),
      ].sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime()).slice(0, 10);
      return json({
        ok: true,
        function: "slfa-notification-dispatch",
        checked_at: new Date().toISOString(),
        database: { current_version: control.current_version, operating_state: control.operating_state, latency_ms: databaseLatencyMs },
        storage,
        provider_status: {
          email: Boolean(secrets.RESEND_API_KEY && secrets.RESEND_FROM_EMAIL),
          emailApiKey: Boolean(secrets.RESEND_API_KEY),
          emailSender: Boolean(secrets.RESEND_FROM_EMAIL),
          sms: Boolean(secrets.TWILIO_ACCOUNT_SID && secrets.TWILIO_AUTH_TOKEN && secrets.TWILIO_FROM_NUMBER),
          smsAccountSid: Boolean(secrets.TWILIO_ACCOUNT_SID),
          smsAuthToken: Boolean(secrets.TWILIO_AUTH_TOKEN),
          smsSender: Boolean(secrets.TWILIO_FROM_NUMBER),
          push: Boolean(secrets.VAPID_PUBLIC_KEY && secrets.VAPID_PRIVATE_KEY && secrets.VAPID_SUBJECT),
          githubDeploy: Boolean(secrets.GITHUB_DEPLOY_TOKEN),
          githubPushDeployment: true,
        },
        push_devices: {
          count: pushDeviceCount,
          enabled_users: pushEnabledUsers,
        },
        error_counts: { failed_notifications: failedRows?.length ?? 0, application_error_events: errorEvents?.length ?? 0 },
        recent_errors: recentErrors,
      });
    }

    if (action === "store-secret") {
      if (!caller?.developer) return json({ error: "Developer access required." }, 403);
      const name = String(body?.name ?? "");
      const value = String(body?.value ?? "");
      const allowed = [
        "RESEND_API_KEY","RESEND_FROM_EMAIL",
        "TWILIO_ACCOUNT_SID","TWILIO_AUTH_TOKEN","TWILIO_FROM_NUMBER",
        "VAPID_PUBLIC_KEY","VAPID_PRIVATE_KEY","VAPID_SUBJECT",
        "GITHUB_DEPLOY_TOKEN",
      ];
      if (!allowed.includes(name)) return json({ error: "Unsupported provider setting." }, 400);
      if (!value.trim() || value.length > 4000) return json({ error: "A valid provider value is required." }, 400);
      const { error } = await admin.rpc("store_slfa_notification_secret_service", {
        p_name: name,
        p_secret: value.trim(),
      });
      if (error) throw new Error("Vault could not save the provider credential: " + error.message);
      return json({ ok: true, name, message: "Provider value saved in encrypted Vault storage." });
    }

    if (action === "generate-vapid") {
      if (!caller?.developer) return json({ error: "Developer access required." }, 403);
      const webPushModule = await import("npm:web-push@3.6.7");
      const webpush = webPushModule.default;
      const keys = webpush.generateVAPIDKeys();
      const subject = String(body?.subject || "mailto:koromaalhajiabu0@gmail.com");
      for (const [name, value] of [
        ["VAPID_PUBLIC_KEY", keys.publicKey],
        ["VAPID_PRIVATE_KEY", keys.privateKey],
        ["VAPID_SUBJECT", subject],
      ]) {
        const { error } = await admin.rpc("store_slfa_notification_secret_service", {
          p_name: name,
          p_secret: value,
        });
        if (error) throw new Error("VAPID key generation could not be saved in Vault: " + error.message);
      }
      return json({ ok: true, publicKey: keys.publicKey, message: "VAPID keys generated and stored securely." });
    }

    if (action === "retry-failed") {
      if (!caller?.developer) return json({ error: "Developer access required." }, 403);
      const { data: failed, error: readError } = await admin
        .from("notification_outbox")
        .select("id,email_status,sms_status,push_status")
        .eq("overall_status", "failed")
        .limit(100);
      if (readError) throw new Error("Failed notifications could not be loaded.");
      let reset = 0;
      for (const row of failed ?? []) {
        const { error: resetError } = await admin.from("notification_outbox").update({
          overall_status: "pending",
          email_status: row.email_status === "failed" ? "pending" : row.email_status,
          sms_status: row.sms_status === "failed" ? "pending" : row.sms_status,
          push_status: row.push_status === "failed" ? "pending" : row.push_status,
          last_error: null,
          dispatched_at: null,
        }).eq("id", row.id);
        if (resetError) throw new Error("Failed notifications could not be re-queued.");
        reset += 1;
      }
      const secrets = await getSecrets();
      return json({ ok: true, reset, ...(await dispatchPending(secrets)) });
    }

    if (action === "deploy") {
      if (!caller?.developer) return json({ error: "Developer access required." }, 403);
      const secrets = await getSecrets();
      if (!secrets.GITHUB_DEPLOY_TOKEN) return json({ error: "Save a GitHub fine-grained token with Actions write permission first." }, 503);
      const response = await fetch("https://api.github.com/repos/koromaalhajiabu/slfa-match-operations/actions/workflows/pages.yml/dispatches", {
        method: "POST",
        headers: {
          "Authorization": "Bearer " + secrets.GITHUB_DEPLOY_TOKEN,
          "Accept": "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ref: "main" }),
      });
      if (response.status !== 204) {
        const detail = (await response.text()).slice(0, 1000);
        return json({ error: "GitHub could not start the deployment (" + response.status + "): " + detail }, 502);
      }
      return json({ ok: true, message: "GitHub Actions deployment was queued.", workflow: "pages.yml" });
    }

    if (action === "test") {
      if (!caller?.developer) return json({ error: "Developer access required." }, 403);
      const { error } = await admin.from("notification_outbox").insert({
        target_user_id: caller.user.id,
        event_type: "notification_test",
        title: "SLFA notification test",
        message: "This is a test delivery from SLFA Match Operations.",
        entity_table: "system_controls",
        entity_id: "1",
        dedupe_key: "test:" + caller.user.id + ":" + crypto.randomUUID(),
      });
      if (error) throw new Error("Could not queue test notification: " + error.message);
      const secrets = await getSecrets();
      const result = await dispatchPending(secrets, 5);
      return json({ ok: true, message: "Test notification processed.", result });
    }

    if (action === "dispatch") {
      if (caller && !caller.administrator) return json({ error: "An SLFA administrator or developer role is required to dispatch notifications manually." }, 403);
      const secrets = await getSecrets();
      return json({ ok: true, ...(await dispatchPending(secrets)) });
    }

    return json({ error: "Unknown action." }, 400);
  } catch (error) {
    console.error("SLFA notification dispatcher error", error);
    return json({ error: (error as Error)?.message ?? "Internal dispatcher error." }, 500);
  }
}

Deno.serve(handleRequest);
