import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.119.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
if (!supabaseUrl || !serviceKey) throw new Error("Supabase service environment is not configured.");

const admin = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
async function authenticate(req: Request) {
  const header = req.headers.get("Authorization") ?? "";
  if (!header.startsWith("Bearer ")) return null;
  const { data, error } = await admin.auth.getUser(header.slice(7));
  if (error || !data.user) return null;
  const { data: memberships, error: membershipError } = await admin
    .from("user_memberships").select("role").eq("user_id", data.user.id).eq("is_active", true);
  if (membershipError) throw new Error("Could not verify the caller's SLFA role.");
  const roles = (memberships ?? []).map((row: { role: string }) => row.role);
  return { user: data.user, roles, developer: roles.includes("developer"), superAdmin: roles.includes("super_admin") };
}
async function findAuthUser(email: string) {
  for (let page = 1; page <= 50; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error("Could not check existing Auth accounts: " + error.message);
    const users = data.users ?? [];
    const found = users.find((user) => (user.email ?? "").toLowerCase() === email);
    if (found) return found;
    if (users.length < 1000) return null;
  }
  throw new Error("The Auth user directory is too large to search safely. Contact the technical maintainer.");
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "POST is required." }, 405);
  try {
    const caller = await authenticate(req);
    if (!caller) return json({ error: "A valid signed-in SLFA session is required." }, 401);
    const body = await req.json().catch(() => ({}));
    if (body?.action === "health") {
      if (!caller.developer) return json({ error: "Developer access required." }, 403);
      const started = performance.now();
      const { error } = await admin.from("system_controls").select("id").eq("id", 1).single();
      if (error) throw new Error("Provisioning health query failed: " + error.message);
      return json({
        ok: true,
        function: "slfa-admin-provision",
        checked_at: new Date().toISOString(),
        database_latency_ms: Math.round(performance.now() - started),
      });
    }
    if (body?.action !== "invite") return json({ error: "Unknown action." }, 400);
    const email = String(body?.email ?? "").trim().toLowerCase();
    const displayName = String(body?.display_name ?? "").trim();
    const role = String(body?.role ?? "");
    const competitionId = body?.competition_id ? String(body.competition_id) : null;
    const clubId = body?.club_id ? String(body.club_id) : null;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return json({ error: "Enter a valid email address." }, 400);
    if (!displayName || displayName.length > 150) return json({ error: "Enter the user's full name." }, 400);
    if (email === (caller.user.email ?? "").toLowerCase()) return json({ error: "The inviting account cannot invite itself as a separate user." }, 400);
    const allowedRoles = ["super_admin","slfa_admin","competition_admin","club_manager","referee","match_commissioner","read_only_auditor"];
    if (!allowedRoles.includes(role)) return json({ error: "The requested role is not allowed." }, 400);

    if (caller.developer) {
      const { data: activeAdmins, error: lookupError } = await admin.from("user_memberships")
        .select("id").eq("role","super_admin").eq("is_active",true).limit(1);
      if (lookupError) throw new Error("Could not verify whether initial SLFA setup is complete.");
      if (activeAdmins?.length) return json({ error: "The first SLFA Super Admin already exists. Further SLFA accounts must be invited by the Super Admin." }, 403);
      if (role !== "super_admin" || competitionId || clubId) return json({ error: "The developer bootstrap can only provision one global SLFA Super Admin." }, 403);
    } else if (!caller.superAdmin) {
      return json({ error: "Only the developer during first setup or an active SLFA Super Admin can invite users." }, 403);
    }
    if ((role === "super_admin" || role === "slfa_admin") && (competitionId || clubId)) return json({ error: "Global SLFA administrator roles cannot be scoped to a competition or club." }, 400);
    if (role === "competition_admin" && !competitionId) return json({ error: "Select a competition for this Competition Administrator." }, 400);
    if (role === "club_manager" && !clubId) return json({ error: "Select a club for this Club Manager." }, 400);
    if (competitionId) {
      const { data, error } = await admin.from("competitions").select("id").eq("id",competitionId).maybeSingle();
      if (error || !data) return json({ error: "The selected competition does not exist." }, 400);
    }
    if (clubId) {
      const { data, error } = await admin.from("clubs").select("id,competition_id").eq("id",clubId).maybeSingle();
      if (error || !data) return json({ error: "The selected club does not exist." }, 400);
      if (competitionId && data.competition_id !== competitionId) return json({ error: "The selected club does not belong to the selected competition." }, 400);
    }

    let authUser = await findAuthUser(email);
    let invitationSent = false;
    if (!authUser) {
      const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
        redirectTo: "https://koromaalhajiabu.github.io/slfa-match-operations/",
        data: {
          display_name: displayName,
          organisation: "Sierra Leone Football Association",
          slfa_invitation_setup_required: true,
        },
      });
      if (error || !data.user) {
        console.error("SLFA Auth invite failed", error);
        return json({ error: "Supabase Auth could not send the invitation. Check the Auth email/SMTP configuration and invitation template, then retry. " + (error?.message ?? "") }, 502);
      }
      authUser = data.user;
      invitationSent = true;
    }

    const { data: membership, error: membershipError } = await admin.from("user_memberships")
      .upsert({
        user_id: authUser.id, role, display_name: displayName,
        competition_id: competitionId, club_id: clubId, is_active: true,
      }, { onConflict: "user_id,role,competition_id,club_id" })
      .select("id").single();
    if (membershipError) {
      console.error("SLFA membership provision failed", membershipError);
      return json({ error: "The account exists, but its SLFA role could not be provisioned: " + membershipError.message }, 500);
    }
    const requestPayload = {
      user_id: authUser.id, email, display_name: displayName, status: "approved",
      reviewed_by: caller.user.id, reviewed_at: new Date().toISOString(),
      assigned_role: role,
      admin_notes: invitationSent ? "Invited through SLFA administrator onboarding." : "Existing Auth account granted an SLFA role through administrator onboarding.",
    };
    const { error: requestError } = await admin.from("access_requests").upsert(requestPayload, { onConflict: "user_id" });
    if (requestError) {
      console.error("SLFA access tracking failed", requestError);
      return json({ error: "The role was provisioned but the access request could not be recorded. Contact the technical maintainer. " + requestError.message }, 500);
    }
    return json({
      ok: true, email, role, membership_id: membership.id,
      invitation_sent: invitationSent, existing_account: !invitationSent,
      message: invitationSent
        ? "Invitation sent. The recipient must accept it and set a password before signing in."
        : "The existing account now has the requested role and can use its existing credentials.",
    });
  } catch (error) {
    console.error("SLFA admin provisioning error", error);
    return json({ error: (error as Error)?.message ?? "Internal invitation error." }, 500);
  }
});
