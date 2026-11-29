import { createClient } from "npm:@supabase/supabase-js@2.119.2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
function env(name: string, fallback = "") { return Deno.env.get(name) || fallback; }
function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]!));
}
function digitsPhone(value: string) { return value.trim().replace(/[\s().-]/g, ""); }
function required(value: string, label: string) { if (!value) throw new Error(label + " is not configured in Supabase Edge Function Secrets."); return value; }

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = env("SUPABASE_URL");
  const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY") || (() => {
    try { const b = JSON.parse(env("SUPABASE_SECRET_KEYS", "{}")); return b.default || Object.values(b)[0] || ""; } catch { return env("SUPABASE_SECRET_KEYS"); }
  })();
  const publishableKey = env("SUPABASE_ANON_KEY") || (() => {
    try { const b = JSON.parse(env("SUPABASE_PUBLISHABLE_KEYS", "{}")); return b.default || Object.values(b)[0] || ""; } catch { return env("SUPABASE_PUBLISHABLE_KEYS"); }
  })();
  if (!supabaseUrl || !serviceKey || !publishableKey) return json({ error: "Supabase server configuration is incomplete." }, 503);

  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  if (!token || token === authHeader) return json({ error: "Sign in as an authorised National Teams officer." }, 401);

  const userClient = createClient(supabaseUrl, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: "Bearer " + token } },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser(token);
  if (userError || !userData.user) return json({ error: "Your staff session is invalid or expired." }, 401);
  const { data: allowed, error: roleError } = await userClient.rpc("has_active_slfa_module_role", {
    p_application_key: "NATIONAL_TEAMS",
    p_roles: ["NT_SYSTEM_ADMIN", "NT_TEAM_MANAGER"],
  });
  if (roleError || allowed !== true) return json({ error: "Only active National Teams System Administrators and Team Managers can send official call-ups." }, 403);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "A valid JSON request is required." }, 400); }
  const callupId = String(body.callup_id || "");
  const channel = String(body.channel || "").toLowerCase();
  if (!/^[0-9a-f-]{36}$/i.test(callupId) || !["email", "whatsapp", "sms"].includes(channel)) {
    return json({ error: "Select a valid call-up and one supported channel: email, WhatsApp or SMS." }, 400);
  }

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: callup, error: callError } = await admin.from("nt_callups")
    .select("id,event_id,player_id,selection_status").eq("id", callupId).maybeSingle();
  if (callError || !callup) return json({ error: "The selected call-up could not be found." }, 404);
  if (String(callup.selection_status).toUpperCase() !== "INVITED") return json({ error: "Only players with an outstanding invitation can receive a new official call-up notice." }, 409);

  const [{ data: player }, { data: event }, { data: contact }] = await Promise.all([
    admin.from("nt_players").select("id,player_name,current_club_name").eq("id", callup.player_id).maybeSingle(),
    admin.from("nt_events").select("id,event_title,start_date,end_date,venue,city,country").eq("id", callup.event_id).maybeSingle(),
    admin.from("nt_player_contacts").select("player_email,player_phone,whatsapp_phone,contact_verified").eq("player_id", callup.player_id).maybeSingle(),
  ]);
  if (!player || !event || !contact) return json({ error: "Player, event or verified contact record is missing." }, 409);
  if (contact.contact_verified !== true) return json({ error: "Verify the player's contact details before sending an official notice." }, 409);

  const recipient = channel === "email" ? String(contact.player_email || "") :
    channel === "whatsapp" ? String(contact.whatsapp_phone || "") : String(contact.player_phone || "");
  if (!recipient) return json({ error: "No verified " + channel + " destination is saved for this player." }, 409);
  const destination = channel === "email" ? recipient.trim() : digitsPhone(recipient);
  if (channel !== "email" && !/^\+[1-9]\d{7,14}$/.test(destination)) return json({ error: "The saved phone number must use international E.164 format, for example +232XXXXXXXX." }, 422);

  const dates = event.start_date ? (event.start_date + (event.end_date && event.end_date !== event.start_date ? " to " + event.end_date : "")) : "To be confirmed";
  const venue = [event.venue, event.city, event.country].filter(Boolean).join(", ") || "To be confirmed";
  const subject = "Official SLFA National Team Call-up: " + event.event_title;
  const message = "Dear " + player.player_name + ",\n\nThe Sierra Leone Football Association (SLFA) hereby notifies you of your selection for: " +
    event.event_title + ".\nDates: " + dates + ".\nVenue: " + venue + ".\n\nPlease contact the National Teams Department promptly to acknowledge this official call-up and confirm your availability.\n\nSincerely,\nSLFA National Teams Department.";
  const communication = {
    callup_id: callup.id, player_id: player.id, recipient_type: "player", channel,
    attempt_status: "initiated", recipient_name: player.player_name, recipient_address: destination,
    message_subject: subject, message_body: message, recorded_by: userData.user.id,
  };
  const { data: log, error: logError } = await admin.from("nt_callup_communications").insert(communication).select("id").single();
  if (logError || !log) return json({ error: "The communication audit record could not be created. No message was sent." }, 500);

  try {
    let provider = "";
    let providerMessageId = "";
    if (channel === "email") {
      provider = "resend";
      const apiKey = required(env("RESEND_API_KEY"), "RESEND_API_KEY");
      const from = required(env("RESEND_FROM_EMAIL"), "RESEND_FROM_EMAIL");
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { "Authorization": "Bearer " + apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [destination], subject, text: message, html: "<p>" + escapeHtml(message).replace(/\n/g, "<br>") + "</p>" }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.id) throw new Error("Resend rejected the email: " + String(result.message || result.name || response.status));
      providerMessageId = String(result.id);
    } else if (channel === "whatsapp") {
      provider = "meta_whatsapp";
      const accessToken = required(env("META_ACCESS_TOKEN"), "META_ACCESS_TOKEN");
      const phoneId = required(env("META_PHONE_NUMBER_ID"), "META_PHONE_NUMBER_ID");
      const version = required(env("META_GRAPH_API_VERSION"), "META_GRAPH_API_VERSION");
      const template = required(env("META_WHATSAPP_TEMPLATE_NAME"), "META_WHATSAPP_TEMPLATE_NAME");
      const language = env("META_WHATSAPP_TEMPLATE_LANGUAGE", "en");
      const response = await fetch("https://graph.facebook.com/" + version + "/" + phoneId + "/messages", {
        method: "POST",
        headers: { "Authorization": "Bearer " + accessToken, "Content-Type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp", recipient_type: "individual", to: destination.replace("+", ""),
          type: "template", template: { name: template, language: { code: language }, components: [{ type: "body", parameters: [
            { type: "text", text: player.player_name }, { type: "text", text: event.event_title },
            { type: "text", text: dates }, { type: "text", text: venue },
          ] }] },
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.messages?.[0]?.id) throw new Error("Meta WhatsApp rejected the message. Check the approved template has four matching body placeholders. " + String(result.error?.message || response.status));
      providerMessageId = String(result.messages[0].id);
    } else {
      provider = "twilio";
      const sid = required(env("TWILIO_ACCOUNT_SID"), "TWILIO_ACCOUNT_SID");
      const auth = required(env("TWILIO_AUTH_TOKEN"), "TWILIO_AUTH_TOKEN");
      const from = required(env("TWILIO_FROM_NUMBER"), "TWILIO_FROM_NUMBER");
      const callback = supabaseUrl + "/functions/v1/nt-provider-delivery-webhook?provider=twilio";
      const form = new URLSearchParams({ To: destination, From: from, Body: message, StatusCallback: callback });
      const response = await fetch("https://api.twilio.com/2010-04-01/Accounts/" + sid + "/Messages.json", {
        method: "POST",
        headers: { "Authorization": "Basic " + btoa(sid + ":" + auth), "Content-Type": "application/x-www-form-urlencoded" },
        body: form,
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.sid) throw new Error("Twilio rejected the SMS: " + String(result.message || response.status));
      providerMessageId = String(result.sid);
    }

    const { error: linkError } = await admin.rpc("nt_link_callup_provider_message", {
      p_communication_id: log.id, p_provider_key: provider, p_provider_message_id: providerMessageId,
    });
    if (linkError) throw new Error("The provider accepted the message, but the provider reference could not be linked. Reference: " + providerMessageId);
    await admin.rpc("nt_apply_callup_delivery_event", {
      p_provider_key: provider, p_provider_event_id: "accepted-" + providerMessageId,
      p_provider_message_id: providerMessageId, p_event_type: "provider.accepted",
      p_delivery_status: "sent", p_provider_occurred_at: new Date().toISOString(),
      p_error_code: null, p_metadata: { source: "outbound_api" },
    });
    return json({ ok: true, communication_id: log.id, provider, provider_message_id: providerMessageId, status: "sent", note: "Provider accepted the message. Final delivery will be updated by the signed provider receipt webhook." });
  } catch (error) {
    console.error("Official call-up send failed", { communication_id: log.id, channel, error: String(error) });
    return json({ error: String(error instanceof Error ? error.message : "The provider send failed."), communication_id: log.id, logged: true }, 502);
  }
});