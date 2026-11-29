import { createClient } from "npm:@supabase/supabase-js@2.119.2";

const APP_ORIGIN = "https://koromaalhajiabu.github.io";
const PORTAL_BASE = "https://koromaalhajiabu.github.io/slfa-match-operations/national-teams/player-response.html";
const corsHeaders = {
  "Access-Control-Allow-Origin": APP_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
  "Cache-Control": "no-store",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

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
function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}
async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return bytesToHex(new Uint8Array(digest));
}
function serviceClient() {
  const url = Deno.env.get("SUPABASE_URL") || "";
  const key = envKey("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEYS");
  if (!url || !key) throw new Error("Server credentials are not configured");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
function userClient(jwt: string) {
  const url = Deno.env.get("SUPABASE_URL") || "";
  const key = envKey("SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEYS");
  if (!url || !key) throw new Error("Public Supabase configuration is unavailable");
  return createClient(url, key, {
    global: { headers: { Authorization: "Bearer " + jwt } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
async function authorizeManager(req: Request) {
  const header = req.headers.get("authorization") || "";
  const jwt = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!jwt) throw new Response("Authentication required", { status: 401 });
  const client = userClient(jwt);
  const { data: authData, error: authError } = await client.auth.getUser(jwt);
  if (authError || !authData.user) throw new Response("Your session is invalid or expired", { status: 401 });
  const { data: profile, error: profileError } = await client.from("user_profiles")
    .select("id,system_role,status").eq("id", authData.user.id).maybeSingle();
  if (profileError || !profile || String(profile.status).toLowerCase() !== "active") {
    throw new Response("Active SLFA staff access is required", { status: 403 });
  }
  if (profile.system_role === "DEVELOPER") {
    throw new Response("The protected developer account cannot issue player links through this staff function", { status: 403 });
  }
  if (profile.system_role !== "SUPER_ADMIN") {
    const { data: access, error: accessError } = await client.from("slfa_module_access")
      .select("role_key,access_status")
      .eq("user_id", authData.user.id)
      .eq("application_key", "NATIONAL_TEAMS")
      .eq("access_status", "ACTIVE")
      .maybeSingle();
    if (accessError || !access || !["NT_SYSTEM_ADMIN", "NT_TEAM_MANAGER"].includes(access.role_key)) {
      throw new Response("Only an active National Teams System Administrator or Team Manager may perform this action", { status: 403 });
    }
  }
  return { user: authData.user, profile };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const origin = req.headers.get("origin");
  if (origin && origin !== APP_ORIGIN) return json({ error: "Origin not permitted" }, 403);
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const raw = await req.text();
    if (raw.length > 12000) return json({ error: "Request is too large" }, 413);
    const body = JSON.parse(raw);
    const action = String(body.action || "");
    const admin = serviceClient();

    if (action === "issue") {
      const { user } = await authorizeManager(req);
      const callupId = String(body.callup_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(callupId)) return json({ error: "A valid call-up reference is required" }, 400);
      const { data: callup, error: callupError } = await admin.from("nt_callups")
        .select("id,player_id,selection_status").eq("id", callupId).maybeSingle();
      if (callupError || !callup) return json({ error: "Call-up record not found" }, 404);
      if (callup.selection_status !== "INVITED") {
        return json({ error: "A response link can only be created for a call-up awaiting the player's response" }, 409);
      }
      const random = new Uint8Array(32);
      crypto.getRandomValues(random);
      const token = bytesToHex(random);
      const tokenHash = await sha256Hex(token);
      const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
      const { data: issued, error: issueError } = await admin.rpc("nt_issue_callup_portal_token", {
        p_callup_id: callup.id,
        p_player_id: callup.player_id,
        p_issued_by: user.id,
        p_token_hash: tokenHash,
        p_expires_at: expiresAt,
      });
      if (issueError) throw issueError;
      return json({
        ok: true,
        portal_url: PORTAL_BASE + "?t=" + token,
        expires_at: issued.expires_at,
        note: "Creating this link revoked any earlier unused response link for this call-up.",
      });
    }

    if (action === "inspect") {
      const token = String(body.token || "");
      if (!/^[0-9a-f]{64}$/.test(token)) return json({ error: "This invitation link is invalid or expired" }, 400);
      const { data, error } = await admin.rpc("nt_get_callup_portal_context", { p_token_hash: await sha256Hex(token) });
      if (error) return json({ error: "This invitation link is invalid, expired, or already used. Contact the SLFA National Teams Department." }, 410);
      return json({ ok: true, invitation: data });
    }

    if (action === "respond") {
      const token = String(body.token || "");
      const response = String(body.response || "").toLowerCase();
      const reason = String(body.reason || "").trim().slice(0, 500);
      if (!/^[0-9a-f]{64}$/.test(token)) return json({ error: "This invitation link is invalid or expired" }, 400);
      if (!["accepted", "declined"].includes(response)) return json({ error: "Choose accept or decline" }, 400);
      const { data, error } = await admin.rpc("nt_submit_callup_portal_response", {
        p_token_hash: await sha256Hex(token),
        p_response: response,
        p_reason: reason || null,
      });
      if (error) return json({ error: "Your response could not be recorded. The link may have expired or already been used. Contact the SLFA National Teams Department." }, 409);
      return json({ ok: true, result: data });
    }

    if (action === "link-provider-message") {
      await authorizeManager(req);
      const communicationId = String(body.communication_id || "");
      const providerKey = String(body.provider_key || "");
      const messageId = String(body.provider_message_id || "").trim();
      if (!/^[0-9a-f-]{36}$/i.test(communicationId) || messageId.length < 4 || messageId.length > 300) {
        return json({ error: "A valid communication record and provider message ID are required" }, 400);
      }
      const { data: comm, error: commError } = await admin.from("nt_callup_communications")
        .select("id,channel").eq("id", communicationId).maybeSingle();
      if (commError || !comm) return json({ error: "Communication record not found" }, 404);
      const correctChannel = (providerKey === "resend" && comm.channel === "email")
        || (providerKey === "meta_whatsapp" && comm.channel === "whatsapp");
      if (!correctChannel) return json({ error: "Select the provider that matches the communication channel" }, 400);
      const { data, error } = await admin.rpc("nt_link_callup_provider_message", {
        p_communication_id: communicationId,
        p_provider_key: providerKey,
        p_provider_message_id: messageId,
      });
      if (error) return json({ error: "The provider reference could not be linked. Check that it is not already assigned." }, 409);
      return json({ ok: true, result: data });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (error) {
    if (error instanceof Response) return json({ error: await error.text() }, error.status);
    console.error("National Teams portal function error", error);
    return json({ error: "The request could not be completed. Contact the system administrator if the problem continues." }, 500);
  }
});
