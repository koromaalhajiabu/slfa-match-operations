import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import { Webhook } from "npm:standardwebhooks@1.0.0";

function envKey(name: string, fallback?: string): string {
  const value = Deno.env.get(name);
  if (value) return value;
  if (fallback) {
    const bundle = Deno.env.get(fallback);
    if (bundle) {
      try {
        const keys = JSON.parse(bundle);
        return keys.default || Object.values(keys)[0] as string || "";
      } catch { return bundle; }
    }
  }
  return "";
}
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
function hex(bytes: Uint8Array) {
  return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}
async function sha256(value: string) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
}
async function hmacSha256Hex(secret: string, payload: string) {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  return hex(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload))));
}
function constantTimeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return mismatch === 0;
}
function iso(value: unknown) {
  if (typeof value !== "string" || !value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
function adminClient() {
  const url = Deno.env.get("SUPABASE_URL") || "";
  const key = envKey("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEYS");
  if (!url || !key) throw new Error("Supabase server credentials are not configured");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
async function saveEvent(admin: ReturnType<typeof createClient>, input: {
  provider: "resend" | "meta_whatsapp";
  eventId: string;
  messageId: string;
  type: string;
  status: "sent" | "delivered" | "read" | "bounced" | "complained" | "delayed" | "failed";
  occurredAt: string | null;
  errorCode?: string | null;
  metadata?: Record<string, unknown>;
}) {
  const { data, error } = await admin.rpc("nt_apply_callup_delivery_event", {
    p_provider_key: input.provider,
    p_provider_event_id: input.eventId,
    p_provider_message_id: input.messageId,
    p_event_type: input.type,
    p_delivery_status: input.status,
    p_provider_occurred_at: input.occurredAt,
    p_error_code: input.errorCode || null,
    p_metadata: input.metadata || {},
  });
  if (error) throw error;
  return data as { duplicate?: boolean; matched?: boolean };
}

Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  const provider = url.searchParams.get("provider") || "";

  if (req.method === "GET" && provider === "meta_whatsapp") {
    const verifyToken = Deno.env.get("META_WEBHOOK_VERIFY_TOKEN") || "";
    const mode = url.searchParams.get("hub.mode");
    const supplied = url.searchParams.get("hub.verify_token") || "";
    const challenge = url.searchParams.get("hub.challenge") || "";
    if (verifyToken && mode === "subscribe" && supplied === verifyToken && challenge) {
      return new Response(challenge, { status: 200, headers: { "Content-Type": "text/plain" } });
    }
    return new Response("Webhook verification failed", { status: 403 });
  }

  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const raw = await req.text();
  if (raw.length > 1024 * 1024) return json({ error: "Payload too large" }, 413);

  try {
    const admin = adminClient();
    let events: Array<{
      provider: "resend" | "meta_whatsapp";
      eventId: string;
      messageId: string;
      type: string;
      status: "sent" | "delivered" | "read" | "bounced" | "complained" | "delayed" | "failed";
      occurredAt: string | null;
      errorCode?: string | null;
      metadata?: Record<string, unknown>;
    }> = [];

    if (provider === "resend") {
      const secret = Deno.env.get("RESEND_WEBHOOK_SECRET") || "";
      if (!secret) return json({ error: "Resend webhook secret is not configured" }, 503);
      const headers = {
        "svix-id": req.headers.get("svix-id") || "",
        "svix-timestamp": req.headers.get("svix-timestamp") || "",
        "svix-signature": req.headers.get("svix-signature") || "",
      };
      let event: any;
      try {
        event = new Webhook(secret).verify(raw, headers);
      } catch {
        return json({ error: "Invalid Resend webhook signature" }, 401);
      }
      const statusByType: Record<string, "sent" | "delivered" | "bounced" | "complained" | "delayed"> = {
        "email.sent": "sent",
        "email.delivered": "delivered",
        "email.bounced": "bounced",
        "email.complained": "complained",
        "email.delivery_delayed": "delayed",
      };
      const status = statusByType[String(event.type || "")];
      const messageId = String(event.data?.email_id || "");
      if (status && messageId) {
        events.push({
          provider: "resend",
          eventId: headers["svix-id"],
          messageId,
          type: String(event.type),
          status,
          occurredAt: iso(event.created_at || event.data?.created_at),
          errorCode: event.data?.bounce?.type ? String(event.data.bounce.type) : null,
          metadata: { email_event_type: String(event.type) },
        });
      }
    } else if (provider === "meta_whatsapp") {
      const secret = Deno.env.get("META_APP_SECRET") || "";
      if (!secret) return json({ error: "Meta webhook app secret is not configured" }, 503);
      const supplied = req.headers.get("x-hub-signature-256") || "";
      const expected = "sha256=" + await hmacSha256Hex(secret, raw);
      if (!supplied.startsWith("sha256=") || !constantTimeEqual(supplied, expected)) {
        return json({ error: "Invalid Meta webhook signature" }, 401);
      }
      const body = JSON.parse(raw);
      const entries = Array.isArray(body.entry) ? body.entry : [];
      for (const entry of entries) {
        for (const change of (Array.isArray(entry.changes) ? entry.changes : [])) {
          const statuses = Array.isArray(change.value?.statuses) ? change.value.statuses : [];
          for (const statusItem of statuses) {
            const statusByType: Record<string, "sent" | "delivered" | "read" | "failed"> = {
              sent: "sent", delivered: "delivered", read: "read", failed: "failed",
            };
            const status = statusByType[String(statusItem.status || "")];
            const messageId = String(statusItem.id || "");
            if (!status || !messageId) continue;
            const timestamp = statusItem.timestamp ? new Date(Number(statusItem.timestamp) * 1000).toISOString() : null;
            const errorCode = Array.isArray(statusItem.errors) && statusItem.errors[0]?.code
              ? String(statusItem.errors[0].code) : null;
            const eventId = "meta-" + await sha256([
              messageId, String(statusItem.status), String(statusItem.timestamp || ""), errorCode || "",
            ].join("|"));
            events.push({
              provider: "meta_whatsapp",
              eventId,
              messageId,
              type: "whatsapp.message." + String(statusItem.status),
              status,
              occurredAt: timestamp,
              errorCode,
              metadata: { recipient_id: String(statusItem.recipient_id || "") },
            });
          }
        }
      }
    } else {
      return json({ error: "Unsupported provider. Use resend or meta_whatsapp." }, 400);
    }

    let matched = 0;
    let duplicates = 0;
    for (const event of events) {
      const result = await saveEvent(admin, event);
      if (result.duplicate) duplicates++;
      else if (result.matched) matched++;
    }
    return json({ ok: true, received: events.length, matched, duplicates, unlinked: events.length - matched - duplicates });
  } catch (error) {
    console.error("Provider delivery webhook processing error", error);
    return json({ error: "Webhook event could not be processed" }, 500);
  }
});
