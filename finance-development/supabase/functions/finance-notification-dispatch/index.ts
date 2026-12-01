import { createClient } from "npm:@supabase/supabase-js@2.119.2";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
function env(name: string) { return Deno.env.get(name) || ""; }
function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]!));
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  const supabaseUrl = env("SUPABASE_URL");
  let serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceKey) {
    try {
      const keys = JSON.parse(env("SUPABASE_SECRET_KEYS") || "{}");
      serviceKey = keys.default || Object.values(keys)[0] as string || "";
    } catch { serviceKey = env("SUPABASE_SECRET_KEYS"); }
  }
  if (!supabaseUrl || !serviceKey) return json({ error: "Supabase server credentials are not configured." }, 503);
  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const suppliedSecret = req.headers.get("x-finance-dispatch-secret") || "";
  const { data: authorised, error: authError } = await admin.rpc("finance_is_notification_dispatch_authorized", {
    p_secret: suppliedSecret,
  });
  if (authError || authorised !== true) return json({ error: "Dispatcher authentication failed." }, 401);

  const apiKey = env("RESEND_API_KEY"), from = env("RESEND_FROM_EMAIL");
  if (!apiKey || !from) return json({ error: "Dispatcher authentication succeeded, but RESEND_API_KEY and RESEND_FROM_EMAIL must be configured before dispatch." }, 503);

  const { data: rows, error: claimError } = await admin.rpc("claim_finance_email_notifications", {
    p_batch_size: 20,
  });
  if (claimError) {
    console.error("Could not claim Finance email notifications", claimError);
    return json({ error: "Email queue could not be claimed." }, 500);
  }

  let sent = 0, failed = 0, skipped = 0;
  for (const row of rows || []) {
    try {
      const { data: authUser, error: userError } = await admin.auth.admin.getUserById(row.recipient_id);
      const recipient = String(authUser?.user?.email || "").trim();
      if (userError || !recipient || !recipient.includes("@")) {
        skipped++;
        await admin.from("finance_email_notification_outbox").update({
          status: "failed", last_error: "Recipient email is unavailable in Supabase Auth.",
          next_attempt_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(), updated_at: new Date().toISOString(),
        }).eq("id", row.id);
        continue;
      }
      const subject = "SLFA Finance & Development: " + String(row.title || "Workflow update");
      const body = String(row.body || "A Finance workflow update is available in your workspace.");
      const html = '<div style="font-family:Arial,sans-serif;max-width:620px;margin:auto;color:#172b3a;line-height:1.6">' +
        '<div style="background:#102b4e;color:#fff;padding:20px 24px;border-radius:10px 10px 0 0">' +
        '<div style="font-size:12px;letter-spacing:1px">SIERRA LEONE FOOTBALL ASSOCIATION</div>' +
        '<h2 style="margin:8px 0 0">Finance &amp; Development alert</h2></div>' +
        '<div style="padding:24px;border:1px solid #dce5e2;border-top:0;border-radius:0 0 10px 10px">' +
        '<h3>' + escapeHtml(subject) + '</h3><p>' + escapeHtml(body) + '</p>' +
        '<p><a href="https://koromaalhajiabu.github.io/slfa-match-operations/finance-development/">Open Finance &amp; Development</a></p>' +
        '<p style="font-size:12px;color:#64748b">This is an automated transactional notice. Sign in to the application to review the authoritative record.</p></div></div>';
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Authorization": "Bearer " + apiKey,
          "Content-Type": "application/json",
          "Idempotency-Key": "slfa-finance-workflow-" + row.id,
        },
        body: JSON.stringify({ from, to: [recipient], subject, text: body, html }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.id) {
        const failure = String(result.message || result.name || response.status).slice(0, 300);
        const retryMinutes = row.attempts === 1 ? 5 : row.attempts === 2 ? 15 : row.attempts === 3 ? 60 : 240;
        await admin.from("finance_email_notification_outbox").update({
          status: "failed", last_error: failure,
          next_attempt_at: new Date(Date.now() + retryMinutes * 60 * 1000).toISOString(),
          updated_at: new Date().toISOString(),
        }).eq("id", row.id);
        failed++;
        continue;
      }
      const { error: updateError } = await admin.from("finance_email_notification_outbox").update({
        status: "sent", provider_message_id: String(result.id), sent_at: new Date().toISOString(),
        last_error: null, updated_at: new Date().toISOString(),
      }).eq("id", row.id);
      if (updateError) {
        console.error("Resend accepted Finance workflow notice but the ledger update failed", { rowId: row.id, updateError });
        failed++;
      } else sent++;
    } catch (error) {
      const retryMinutes = row.attempts === 1 ? 5 : row.attempts === 2 ? 15 : row.attempts === 3 ? 60 : 240;
      await admin.from("finance_email_notification_outbox").update({
        status: "failed", last_error: "Provider request failed.",
        next_attempt_at: new Date(Date.now() + retryMinutes * 60 * 1000).toISOString(),
        updated_at: new Date().toISOString(),
      }).eq("id", row.id);
      console.error("Finance email dispatch error", { rowId: row.id, error: String(error) });
      failed++;
    }
  }
  return json({ ok: true, claimed: (rows || []).length, sent, failed, skipped });
});
