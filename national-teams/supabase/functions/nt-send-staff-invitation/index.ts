import { createClient } from "npm:@supabase/supabase-js@2.119.2";

const APP_KEY = "NATIONAL_TEAMS";
const ADMIN_ROLE = "NT_SYSTEM_ADMIN";
const APP_LABEL = "National Teams";
const APP_URL = "https://koromaalhajiabu.github.io/slfa-match-operations/national-teams/";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
function env(name: string) { return Deno.env.get(name) || ""; }
function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]!));
}
function makeMessage(name: string, email: string, role: string, inviteUrl: string) {
  const subject = "SLFA " + APP_LABEL + " staff invitation";
  const text =
    "Dear " + name + ",\n\n" +
    "You have been invited to access the SLFA " + APP_LABEL + " application.\n\n" +
    "Assigned role: " + role + "\n" +
    "Invitation email: " + email + "\n\n" +
    "Accept your secure invitation: " + inviteUrl + "\n\n" +
    "Select Create account and register using the exact email address shown above. " +
    "Complete any email verification requested by Supabase. Your assigned role is activated after your account is matched to this pending invitation.\n\n" +
    "This invitation does not ask you to disclose or share a password. Create your own private password. " +
    "If you were not expecting this invitation, contact the SLFA system administrator.\n\n" +
    "Sierra Leone Football Association\n" + APP_LABEL + " Administration";
  const html =
    '<div style="font-family:Arial,sans-serif;max-width:620px;margin:auto;color:#172b3a;line-height:1.6">' +
    '<div style="background:#092f27;color:#fff;padding:22px 26px;border-radius:12px 12px 0 0">' +
    '<div style="font-size:12px;letter-spacing:1.5px">SIERRA LEONE FOOTBALL ASSOCIATION</div>' +
    '<h1 style="font-size:23px;margin:8px 0 0">Staff access invitation</h1></div>' +
    '<div style="padding:24px;border:1px solid #dce5e2;border-top:0;border-radius:0 0 12px 12px">' +
    '<p>Dear ' + escapeHtml(name) + ',</p>' +
    '<p>You have been invited to access the SLFA <strong>' + escapeHtml(APP_LABEL) + '</strong> application.</p>' +
    '<p><strong>Assigned role:</strong> ' + escapeHtml(role) + '<br><strong>Invitation email:</strong> ' + escapeHtml(email) + '</p>' +
    '<p><a href="' + inviteUrl + '" style="display:inline-block;background:#08734f;color:#fff;text-decoration:none;padding:12px 18px;border-radius:7px;font-weight:bold">Accept staff invitation</a></p>' +
    '<p>Select <strong>Create account</strong> and register using the exact email address shown above. Complete any email verification requested by Supabase. Your role is activated after the account is matched to this pending invitation.</p>' +
    '<p style="background:#f3f7f5;padding:12px;border-radius:7px;font-size:13px">Security: this invitation never asks you to disclose or share a password. Create your own private password. If you were not expecting this invitation, contact the SLFA system administrator.</p>' +
    '<p>Regards,<br><strong>Sierra Leone Football Association</strong><br>' + escapeHtml(APP_LABEL) + ' Administration</p>' +
    '</div></div>';
  return { subject, text, html };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const apiKey = env("RESEND_API_KEY");
  const from = env("RESEND_FROM_EMAIL");
  if (!apiKey || !from) {
    return json({ error: "Email delivery is not configured. Add RESEND_API_KEY and RESEND_FROM_EMAIL to this Supabase project's Edge Function Secrets." }, 503);
  }

  const supabaseUrl = env("SUPABASE_URL");
  let serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceKey) {
    try {
      const keys = JSON.parse(env("SUPABASE_SECRET_KEYS") || "{}");
      serviceKey = keys.default || Object.values(keys)[0] as string || "";
    } catch { serviceKey = env("SUPABASE_SECRET_KEYS"); }
  }
  let publishableKey = env("SUPABASE_ANON_KEY");
  if (!publishableKey) {
    try {
      const keys = JSON.parse(env("SUPABASE_PUBLISHABLE_KEYS") || "{}");
      publishableKey = keys.default || Object.values(keys)[0] as string || "";
    } catch { publishableKey = env("SUPABASE_PUBLISHABLE_KEYS"); }
  }
  if (!supabaseUrl || !serviceKey || !publishableKey) return json({ error: "Supabase server configuration is incomplete." }, 503);

  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  if (!token || token === authHeader) return json({ error: "Sign in as an authorised application administrator." }, 401);

  const userClient = createClient(supabaseUrl, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: "Bearer " + token } },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser(token);
  if (userError || !userData.user) return json({ error: "Your staff session is invalid or expired." }, 401);

  const { data: profile, error: profileError } = await userClient.from("user_profiles")
    .select("system_role,status").eq("id", userData.user.id).maybeSingle();
  if (profileError || !profile || profile.status !== "Active") {
    return json({ error: "Your application account is not active." }, 403);
  }
  if (profile.system_role === "SUPER_ADMIN") {
    const { data: assurance, error: assuranceError } = await userClient.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assuranceError || assurance?.currentLevel !== "aal2") {
      return json({ error: "Legacy Super Administrators must complete multi-factor authentication before sending staff invitations." }, 403);
    }
  }

  let authorised = ["DEVELOPER", "SUPER_ADMIN"].includes(String(profile.system_role));
  if (!authorised) {
    const { data, error } = await userClient.rpc("has_active_slfa_module_role", {
      p_application_key: APP_KEY, p_roles: [ADMIN_ROLE],
    });
    authorised = !error && data === true;
  }
  if (!authorised) return json({ error: "Only the Platform Owner or an active " + ADMIN_ROLE + " can send staff invitations." }, 403);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "A valid JSON request is required." }, 400); }
  const invitationId = String(body.invitation_id || "");
  if (!/^[0-9a-f-]{36}$/i.test(invitationId)) return json({ error: "Select a valid staff invitation." }, 400);

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: invitation, error: invitationError } = await admin.from("slfa_module_invitations")
    .select("id,email,full_name,role_key,invitation_status,application_key")
    .eq("id", invitationId).eq("application_key", APP_KEY).maybeSingle();
  if (invitationError || !invitation) return json({ error: "The invitation was not found in this application." }, 404);
  if (String(invitation.invitation_status).toUpperCase() !== "PENDING") {
    return json({ error: "This invitation is no longer pending and cannot be resent." }, 409);
  }
  const recipient = String(invitation.email || "").trim().toLowerCase();
  if (!recipient || !recipient.includes("@")) return json({ error: "The invitation has no valid email address." }, 422);

  const { data: latest } = await admin.from("slfa_invitation_delivery_attempts")
    .select("id,delivery_status,attempted_at").eq("invitation_id", invitation.id)
    .order("attempted_at", { ascending: false }).limit(1).maybeSingle();
  if (latest && latest.delivery_status !== "failed" &&
      Date.now() - new Date(latest.attempted_at).getTime() < 60_000) {
    return json({ error: "An invitation email was just attempted. Wait one minute before resending." }, 429);
  }

  const tokenBytes = crypto.getRandomValues(new Uint8Array(32));
  const rawToken = btoa(Array.from(tokenBytes, b => String.fromCharCode(b)).join("")).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");
  const tokenHash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(rawToken))),b=>b.toString(16).padStart(2,"0")).join("");
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const inviteUrl = APP_URL + "?invite=" + encodeURIComponent(rawToken);
  const { error: tokenUpdateError } = await admin.from("slfa_module_invitations").update({
    token_hash: tokenHash, expires_at: expiresAt, last_sent_at: new Date().toISOString(),
  }).eq("id", invitation.id).eq("invitation_status", "PENDING");
  if (tokenUpdateError) return json({ error: "The secure invitation link could not be prepared. No email was sent." }, 500);

  const attemptId = crypto.randomUUID();
  const { error: auditInsertError } = await admin.from("slfa_invitation_delivery_attempts").insert({
    id: attemptId, invitation_id: invitation.id, application_key: APP_KEY,
    provider_key: "resend", delivery_status: "initiated", sent_by: userData.user.id,
  });
  if (auditInsertError) {
    console.error("Invitation delivery audit insert failed", auditInsertError);
    return json({ error: "The delivery audit record could not be created. No email was sent." }, 500);
  }

  const { subject, text, html } = makeMessage(
    String(invitation.full_name || "Colleague"), recipient, String(invitation.role_key || "Staff"), inviteUrl,
  );
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + apiKey,
        "Content-Type": "application/json",
        "Idempotency-Key": "slfa-invitation-" + APP_KEY.toLowerCase() + "-" + attemptId,
      },
      body: JSON.stringify({ from, to: [recipient], subject, text, html }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.id) {
      const code = String(result.name || result.error || response.status).slice(0, 100);
      await admin.from("slfa_invitation_delivery_attempts").update({
        delivery_status: "failed", failure_code: code, delivery_updated_at: new Date().toISOString(),
      }).eq("id", attemptId);
      return json({ error: "Resend could not send this email. Check the Resend API key, sender domain and recipient address.", attempt_id: attemptId }, 502);
    }

    const messageId = String(result.id);
    const { error: auditUpdateError } = await admin.from("slfa_invitation_delivery_attempts").update({
      provider_message_id: messageId, delivery_status: "sent", delivery_updated_at: new Date().toISOString(),
    }).eq("id", attemptId);
    if (auditUpdateError) {
      console.error("Email accepted but audit status update failed", { attemptId, messageId, auditUpdateError });
    }
    return json({
      ok: true, attempt_id: attemptId, status: "sent",
      message: "Resend accepted the invitation email. Final delivery status will update from the signed provider webhook.",
    });
  } catch (error) {
    console.error("Resend invitation request failed", { attemptId, error: String(error) });
    await admin.from("slfa_invitation_delivery_attempts").update({
      delivery_status: "failed", failure_code: "provider_request_failed", delivery_updated_at: new Date().toISOString(),
    }).eq("id", attemptId);
    return json({ error: "The email provider could not be reached. The failed attempt was recorded.", attempt_id: attemptId }, 502);
  }
});
