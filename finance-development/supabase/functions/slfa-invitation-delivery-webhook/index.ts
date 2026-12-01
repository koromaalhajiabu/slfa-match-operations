import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import { Webhook } from "npm:standardwebhooks@1.0.0";

function env(name: string) { return Deno.env.get(name) || ""; }
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  const secret = env("RESEND_WEBHOOK_SECRET");
  if (!secret) return json({ error: "Resend webhook secret is not configured." }, 503);
  const raw = await req.text();
  if (raw.length > 1024 * 1024) return json({ error: "Payload too large." }, 413);
  const headers = {
    "svix-id": req.headers.get("svix-id") || "",
    "svix-timestamp": req.headers.get("svix-timestamp") || "",
    "svix-signature": req.headers.get("svix-signature") || "",
  };
  let event: any;
  try { event = new Webhook(secret).verify(raw, headers); }
  catch { return json({ error: "Invalid Resend webhook signature." }, 401); }

  const supabaseUrl = env("SUPABASE_URL");
  let serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceKey) {
    try {
      const keys = JSON.parse(env("SUPABASE_SECRET_KEYS") || "{}");
      serviceKey = keys.default || Object.values(keys)[0] as string || "";
    } catch { serviceKey = env("SUPABASE_SECRET_KEYS"); }
  }
  if (!supabaseUrl || !serviceKey) return json({ error: "Supabase server credentials are not configured." }, 503);

  const statusMap: Record<string, string> = {
    "email.sent": "sent",
    "email.delivered": "delivered",
    "email.delivery_delayed": "delivery_delayed",
    "email.bounced": "bounced",
    "email.complained": "complained",
    "email.failed": "failed",
    "email.suppressed": "failed",
  };
  const type = String(event.type || "");
  const status = statusMap[type];
  const messageId = String(event.data?.email_id || "");
  if (!status || !messageId) return json({ ok: true, ignored: true });

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const occurredAt = event.created_at || event.data?.created_at || new Date().toISOString();
  const incomingTime = new Date(occurredAt).getTime();
  const receivedAt = Number.isFinite(incomingTime) ? new Date(incomingTime).toISOString() : new Date().toISOString();

  const { data: attempt, error: attemptError } = await admin.from("slfa_invitation_delivery_attempts")
    .select("id,delivery_updated_at").eq("provider_message_id", messageId).maybeSingle();
  if (attemptError) {
    console.error("Invitation webhook lookup failed", attemptError);
    return json({ error: "Delivery record lookup failed." }, 500);
  }
  if (attempt) {
    const previousTime = attempt.delivery_updated_at ? new Date(attempt.delivery_updated_at).getTime() : 0;
    if (Number.isFinite(incomingTime) && incomingTime < previousTime) {
      return json({ ok: true, matched: true, ignored: "stale_event" });
    }
    const { error: updateError } = await admin.from("slfa_invitation_delivery_attempts").update({
      delivery_status: status,
      provider_event_id: headers["svix-id"],
      provider_event_type: type.slice(0, 100),
      delivery_updated_at: receivedAt,
    }).eq("id", attempt.id);
    if (updateError) {
      console.error("Invitation delivery status update failed", updateError);
      return json({ error: "Delivery status could not be saved." }, 500);
    }
    return json({ ok: true, matched: true, target: "staff_invitation", status });
  }

  const { data: workflowNotice, error: workflowError } = await admin
    .from("finance_email_notification_outbox")
    .select("id,delivery_updated_at")
    .eq("provider_message_id", messageId)
    .maybeSingle();
  if (workflowError) {
    console.error("Finance workflow delivery lookup failed", workflowError);
    return json({ error: "Workflow delivery record lookup failed." }, 500);
  }
  if (!workflowNotice) return json({ ok: true, matched: false });
  const previousTime = workflowNotice.delivery_updated_at
    ? new Date(workflowNotice.delivery_updated_at).getTime() : 0;
  if (Number.isFinite(incomingTime) && incomingTime < previousTime) {
    return json({ ok: true, matched: true, ignored: "stale_event" });
  }
  const { error: workflowUpdateError } = await admin.from("finance_email_notification_outbox").update({
    status,
    provider_event_id: headers["svix-id"],
    provider_event_type: type.slice(0, 100),
    delivery_updated_at: receivedAt,
    updated_at: new Date().toISOString(),
  }).eq("id", workflowNotice.id);
  if (workflowUpdateError) {
    console.error("Finance workflow email receipt update failed", workflowUpdateError);
    return json({ error: "Workflow email delivery status could not be saved." }, 500);
  }
  return json({ ok: true, matched: true, target: "finance_workflow_notification", status });
});
