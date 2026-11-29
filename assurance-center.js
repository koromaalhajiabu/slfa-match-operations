(function () {
  "use strict";
  var nt = !!window.SLFA_CONFIG;
  var cfg = nt ? window.SLFA_CONFIG : window.SLFA_FINANCE_CONFIG;
  var appKey = nt ? "NATIONAL_TEAMS" : "FINANCE";
  var projectId = nt ? "bixmywzrxunoaukavndh" : "wjgbifrzbepoylsesovg";
  var appName = nt ? "National Teams Operations" : "Finance & Development";
  var client = window.__SLFA_ASSURANCE_CLIENT__;
  var root = document.getElementById("view");
  var nav = document.getElementById("nav");
  var currentUser = null;
  var currentProfile = null;
  var authorised = false;
  var loading = false;
  var cycle = currentCycle();
  var latest = { roster: [], reviews: [], events: [], recovery: [] };
  if (!client || !root || !nav || !cfg) return;

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function currentCycle() {
    var d = new Date();
    return d.getUTCFullYear() + "-Q" + (Math.floor(d.getUTCMonth() / 3) + 1);
  }
  function dateOnly(d) {
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function dateTimeInput() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") +
      "T" + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }
  function fmt(value) {
    if (!value) return "—";
    var d = new Date(value);
    return isNaN(d.getTime()) ? esc(value) : d.toLocaleString();
  }
  function shortId(id) { return id ? String(id).slice(0, 8) + "…" : "—"; }
  function userLabel(id) {
    var row = latest.roster.find(function (r) { return r.user_id === id; });
    return row ? (row.full_name || row.email || shortId(id)) : shortId(id);
  }
  function notice(message, bad) {
    var box = document.getElementById("acNotice");
    if (!box) return;
    box.textContent = message || "";
    box.className = message ? "ac-notice " + (bad ? "bad" : "good") : "ac-notice";
  }
  function addStyles() {
    if (document.getElementById("slfa-assurance-css")) return;
    var style = document.createElement("style");
    style.id = "slfa-assurance-css";
    style.textContent =
      "#slfaAssurance{color:#182538}#slfaAssurance .ac-hero{background:linear-gradient(125deg,#102b4e,#174d67);color:#fff;border-radius:18px;padding:24px;margin-bottom:16px}#slfaAssurance .ac-hero h1{font-size:clamp(22px,4vw,30px);margin:7px 0}#slfaAssurance .ac-hero p{color:#dce8f2;max-width:780px;margin:0}#slfaAssurance .ac-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:14px 0}#slfaAssurance .ac-card{background:#fff;border:1px solid #e1e7ed;border-radius:14px;padding:15px;min-width:0}#slfaAssurance .ac-card small{display:block;color:#64748b;font-size:12px}#slfaAssurance .ac-card strong{display:block;font-size:25px;margin:5px 0}#slfaAssurance .ac-section{background:#fff;border:1px solid #e1e7ed;border-radius:16px;padding:17px;margin:14px 0}#slfaAssurance .ac-section h2{font-size:18px;margin:0 0 5px}#slfaAssurance .ac-sub{color:#637386;font-size:13px;margin:0 0 14px}#slfaAssurance .ac-row{display:flex;gap:12px;align-items:center;justify-content:space-between;padding:12px 0;border-top:1px solid #edf1f4}#slfaAssurance .ac-row:first-child{border-top:0}#slfaAssurance .ac-row-main{min-width:0;flex:1}#slfaAssurance .ac-row-main strong{display:block;font-size:14px;overflow-wrap:anywhere}#slfaAssurance .ac-row-main small{display:block;color:#64748b;font-size:12px;margin-top:3px;overflow-wrap:anywhere}#slfaAssurance .ac-controls{display:flex;flex-wrap:wrap;gap:7px;align-items:center}#slfaAssurance input,#slfaAssurance select,#slfaAssurance textarea{border:1px solid #cbd5df;border-radius:9px;padding:9px 10px;max-width:100%;font:inherit;background:#fff;color:#172334}#slfaAssurance input[type=checkbox]{width:auto}#slfaAssurance textarea{width:100%;min-height:70px}#slfaAssurance .ac-field{display:flex;flex-direction:column;gap:5px;font-size:12px;color:#475569;min-width:0}#slfaAssurance .ac-form{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:11px}#slfaAssurance .ac-wide{grid-column:1/-1}#slfaAssurance .ac-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:12px}#slfaAssurance .ac-btn{border:0;border-radius:9px;padding:9px 12px;background:#123c5a;color:white;font-weight:700;cursor:pointer}#slfaAssurance .ac-btn.secondary{background:#e9eff4;color:#18344c}#slfaAssurance .ac-btn:disabled{opacity:.45;cursor:not-allowed}#slfaAssurance .ac-pill{display:inline-block;border-radius:99px;padding:4px 8px;font-size:11px;font-weight:700;background:#edf2f7;color:#3b4d61}#slfaAssurance .ac-pill.high,#slfaAssurance .ac-pill.critical{background:#fee2e2;color:#991b1b}#slfaAssurance .ac-pill.medium{background:#fef3c7;color:#854d0e}#slfaAssurance .ac-pill.low,#slfaAssurance .ac-pill.info{background:#e0f2fe;color:#075985}#slfaAssurance .ac-notice{margin:10px 0;font-size:13px}#slfaAssurance .ac-notice.bad{color:#b91c1c}#slfaAssurance .ac-notice.good{color:#166534}#slfaAssurance .ac-footnote{font-size:12px;color:#68788b;line-height:1.55;margin-top:10px}#slfaAssurance .ac-link{color:#0f507a;font-weight:700;text-decoration:none}#slfaAssurance .ac-empty{padding:13px;color:#65758a;font-size:13px;border-top:1px solid #edf1f4}#slfaAssurance .ac-divider{height:1px;background:#edf1f4;margin:14px 0}@media(max-width:760px){#slfaAssurance .ac-grid{grid-template-columns:repeat(2,minmax(0,1fr))}#slfaAssurance .ac-form{grid-template-columns:1fr 1fr}#slfaAssurance .ac-row{align-items:flex-start;flex-direction:column}#slfaAssurance .ac-controls{width:100%}}@media(max-width:430px){#slfaAssurance .ac-form{grid-template-columns:1fr}#slfaAssurance .ac-grid{gap:8px}#slfaAssurance .ac-card{padding:12px}#slfaAssurance .ac-card strong{font-size:22px}}";
    document.head.appendChild(style);
  }
  function addNavButton() {
    if (!authorised || !nav || nav.querySelector('[data-page="assurance"]')) return;
    var button = document.createElement("button");
    button.type = "button";
    button.dataset.page = "assurance";
    button.textContent = "Security & Recovery Assurance";
    button.addEventListener("click", openCentre);
    nav.appendChild(button);
  }
  function removeNavButton() {
    var button = nav && nav.querySelector('[data-page="assurance"]');
    if (button) button.remove();
  }
  var observer = new MutationObserver(function () {
    addNavButton();
    var b = nav && nav.querySelector('[data-page="assurance"]');
    if (b && !document.getElementById("slfaAssurance")) b.classList.remove("active");
  });
  observer.observe(nav, { childList: true });

  async function refreshAccess() {
    try {
      var sessionResult = await client.auth.getSession();
      var session = sessionResult && sessionResult.data && sessionResult.data.session;
      if (!session) {
        authorised = false; currentUser = null; currentProfile = null; removeNavButton(); return false;
      }
      currentUser = session.user;
      var profileResult = await client.from("user_profiles")
        .select("id,system_role,status,full_name,email")
        .eq("id", currentUser.id).maybeSingle();
      if (profileResult.error || !profileResult.data) {
        authorised = false; currentProfile = null; removeNavButton(); return false;
      }
      currentProfile = profileResult.data;
      authorised = currentProfile.status === "Active" &&
        ["DEVELOPER", "SUPER_ADMIN"].indexOf(currentProfile.system_role) >= 0;
      if (authorised) addNavButton(); else removeNavButton();
      return authorised;
    } catch (err) {
      authorised = false; removeNavButton(); return false;
    }
  }

  async function loadData() {
    var results = await Promise.all([
      client.rpc("get_slfa_assurance_access_roster"),
      client.from("slfa_access_reviews").select("*").eq("application_key", appKey).order("created_at", { ascending: false }).limit(100),
      client.from("slfa_security_events").select("id,event_code,category,severity,summary,actor_id,target_user_id,resource_table,resource_id,metadata,event_status,acknowledged_by,acknowledged_at,resolution_note,created_at").order("created_at", { ascending: false }).limit(40),
      client.from("slfa_recovery_exercises").select("id,application_key,exercise_type,performed_at,data_scope,backup_reference,restore_performed,outcome,target_rpo_minutes,measured_rpo_minutes,target_rto_minutes,measured_rto_minutes,evidence_reference,findings,follow_up_action,follow_up_due,submitted_by,verification_status,reviewed_by,reviewed_at,verification_note").eq("application_key", appKey).order("performed_at", { ascending: false }).limit(30)
    ]);
    var errs = results.filter(function (r) { return r.error; });
    if (errs.length) throw new Error(errs.map(function (r) { return r.error.message; }).join(" · "));
    latest.roster = results[0].data || [];
    latest.reviews = results[1].data || [];
    latest.events = results[2].data || [];
    latest.recovery = results[3].data || [];
  }

  function render() {
    addStyles();
    var currentReviews = latest.reviews.filter(function (r) { return r.cycle_label === cycle; });
    var reviewMap = {};
    currentReviews.forEach(function (r) { reviewMap[r.access_id] = r; });
    var pendingReviews = currentReviews.filter(function (r) { return r.review_decision === "pending"; }).length;
    var activeAccess = latest.roster.filter(function (r) { return r.access_status === "ACTIVE" && r.profile_status === "Active"; }).length;
    var openEvents = latest.events.filter(function (e) { return e.event_status === "open" && ["high", "critical"].indexOf(e.severity) >= 0; }).length;
    var pendingRecovery = latest.recovery.filter(function (r) { return r.verification_status === "pending"; }).length;
    var accessRows = latest.roster.map(function (r) {
      var item = reviewMap[r.access_id];
      var person = (r.full_name || "Unnamed account") + " · " + (r.email || "No email");
      var state = "Access " + (r.access_status || "unknown") + " · Profile " + (r.profile_status || "unknown");
      var roleText = r.role_key.replace(/_/g, " ");
      if (!item) {
        return '<div class="ac-row"><div class="ac-row-main"><strong>' + esc(person) + '</strong><small>' + esc(roleText) + " · " + esc(state) + '</small></div><span class="ac-pill">Not reviewed this cycle</span></div>';
      }
      if (item.review_decision !== "pending") {
        return '<div class="ac-row"><div class="ac-row-main"><strong>' + esc(person) + '</strong><small>' + esc(roleText) + " · " + esc(state) + " · " + esc(item.review_reason || "No rationale recorded") + '</small></div><div class="ac-controls"><span class="ac-pill">' + esc(item.review_decision.toUpperCase()) + '</span><small>Reviewed ' + esc(fmt(item.reviewed_at)) + '</small></div></div>';
      }
      var self = r.user_id === currentUser.id;
      return '<div class="ac-row"><div class="ac-row-main"><strong>' + esc(person) + '</strong><small>' + esc(roleText) + " · " + esc(state) + (self ? " · Self-review blocked" : "") + '</small></div><div class="ac-controls"><select data-review-decision="' + esc(item.id) + '" aria-label="Access review decision"><option value="">Select decision</option><option value="retain">Retain</option><option value="amend">Amend</option><option value="revoke">Revoke</option></select><input data-review-reason="' + esc(item.id) + '" aria-label="Review rationale" placeholder="Reason / evidence" maxlength="500"><button class="ac-btn" data-ac-action="save-review" data-id="' + esc(item.id) + '"' + (self ? " disabled" : "") + '>Record review</button></div></div>';
    }).join("");

    var eventsHtml = latest.events.map(function (e) {
      var controls = "";
      if (e.event_status === "open") {
        controls = '<button class="ac-btn secondary" data-ac-action="ack-event" data-id="' + esc(e.id) + '">Acknowledge</button>';
      } else if (e.event_status === "acknowledged") {
        controls = '<button class="ac-btn secondary" data-ac-action="resolve-event" data-id="' + esc(e.id) + '">Resolve with note</button>';
      } else {
        controls = '<span class="ac-pill">Resolved</span>';
      }
      return '<div class="ac-row"><div class="ac-row-main"><strong>' + esc(e.summary) + '</strong><small>' + esc(e.event_code) + " · " + esc(fmt(e.created_at)) + " · Actor " + esc(userLabel(e.actor_id)) + '</small><small>Source: ' + esc(e.source || "database_trigger") + '</small></div><div class="ac-controls"><span class="ac-pill ' + esc(e.severity) + '">' + esc(e.severity.toUpperCase()) + '</span><span class="ac-pill">' + esc(e.event_status) + '</span>' + controls + '</div></div>';
    }).join("");

    var recoveryHtml = latest.recovery.map(function (r) {
      var controls = "";
      if (r.verification_status === "pending" && r.submitted_by !== currentUser.id) {
        controls = '<button class="ac-btn secondary" data-ac-action="verify-recovery" data-verdict="verified" data-id="' + esc(r.id) + '">Verify</button><button class="ac-btn secondary" data-ac-action="verify-recovery" data-verdict="rejected" data-id="' + esc(r.id) + '">Reject</button>';
      }
      return '<div class="ac-row"><div class="ac-row-main"><strong>' + esc(r.exercise_type.replace(/_/g, " ")) + ' · ' + esc(r.outcome.toUpperCase()) + '</strong><small>' + esc(fmt(r.performed_at)) + " · Scope: " + esc(r.data_scope) + '</small><small>Target RPO/RTO: ' + esc(r.target_rpo_minutes) + "m / " + esc(r.target_rto_minutes) + "m · Measured: " + esc(r.measured_rpo_minutes == null ? "n/a" : r.measured_rpo_minutes + "m") + " / " + esc(r.measured_rto_minutes == null ? "n/a" : r.measured_rto_minutes + "m") + '</small><small>Submitted by ' + esc(userLabel(r.submitted_by)) + " · Evidence: " + esc(r.evidence_reference || "Not supplied") + '</small></div><div class="ac-controls"><span class="ac-pill ' + (r.verification_status === "verified" ? "low" : r.verification_status === "rejected" ? "high" : "medium") + '">' + esc(r.verification_status) + '</span>' + controls + '</div></div>';
    }).join("");

    root.innerHTML =
      '<div id="slfaAssurance">' +
      '<section class="ac-hero"><small>SLFA GOVERNANCE · ' + esc(appName.toUpperCase()) + '</small><h1>Security, Access & Recovery Assurance</h1><p>One controlled workspace for periodic access recertification, database-recorded security events and independently verified recovery evidence. This is an assurance register, not a substitute for Supabase infrastructure monitoring or a completed external audit.</p></section>' +
      '<div id="acNotice" class="ac-notice"></div>' +
      '<div class="ac-grid"><div class="ac-card"><small>Active access assignments</small><strong>' + activeAccess + '</strong><small>Current assignment and profile state</small></div><div class="ac-card"><small>Reviews awaiting decision</small><strong>' + pendingReviews + '</strong><small>' + esc(cycle) + ' access recertification</small></div><div class="ac-card"><small>Open high / critical events</small><strong>' + openEvents + '</strong><small>Database-generated events only</small></div><div class="ac-card"><small>Recovery records awaiting check</small><strong>' + pendingRecovery + '</strong><small>Independent verification outstanding</small></div></div>' +

      '<section class="ac-section"><h2>1. Access governance</h2><p class="ac-sub">Review each assigned role at least once per cycle. This process records a decision; it does not automatically grant, amend or revoke application permissions.</p><div class="ac-controls"><span class="ac-pill">' + esc(cycle) + ' review cycle</span><button class="ac-btn" id="acStartCycle">Create / refresh current review snapshot</button></div><div class="ac-divider"></div>' +
      (accessRows || '<div class="ac-empty">No application access assignments were returned.</div>') +
      '<p class="ac-footnote">A reviewer cannot approve their own account. “Amend” and “Revoke” are governance decisions only: use the existing Access Management function to carry out the approved change, then preserve the corresponding event and review evidence.</p></section>' +

      '<section class="ac-section"><h2>2. Security event monitoring</h2><p class="ac-sub">Events are written by database triggers when account privilege/status or application access/invitation records change, and when reviews or recovery exercises are recorded.</p>' +
      (eventsHtml || '<div class="ac-empty">No database-generated security events have been recorded yet.</div>') +
      '<p class="ac-footnote">Failed sign-ins, password-risk checks, provider outages and some infrastructure-level events are not mirrored here. Inspect the project’s Supabase logs and Auth monitoring for those signals. <a class="ac-link" href="https://supabase.com/dashboard/project/' + esc(projectId) + '/logs/explorer" target="_blank" rel="noopener">Open Supabase project logs</a>.</p></section>' +

      '<section class="ac-section"><h2>3. Backup and recovery evidence</h2><p class="ac-sub">Record actual backup verification, restore tests and continuity drills. A submitted record is not treated as verified until another authorised administrator checks it.</p>' +
      '<form id="acRecoveryForm" class="ac-form">' +
      '<label class="ac-field">Exercise type<select name="exercise_type" required><option value="backup_verification">Backup verification</option><option value="restore_test">Restore test</option><option value="disaster_recovery_drill">Disaster recovery drill</option><option value="incident_response_drill">Incident response drill</option></select></label>' +
      '<label class="ac-field">Performed at<input name="performed_at" type="datetime-local" value="' + esc(dateTimeInput()) + '" required></label>' +
      '<label class="ac-field">Outcome<select name="outcome" required><option value="passed">Passed</option><option value="partial">Partial</option><option value="failed">Failed</option></select></label>' +
      '<label class="ac-field ac-wide">Systems / data scope<input name="data_scope" maxlength="300" required placeholder="e.g. National Teams production database"></label>' +
      '<label class="ac-field">Target RPO (minutes)<input name="target_rpo_minutes" type="number" min="0" step="1" required></label>' +
      '<label class="ac-field">Measured RPO (minutes)<input name="measured_rpo_minutes" type="number" min="0" step="1"></label>' +
      '<label class="ac-field">Target RTO (minutes)<input name="target_rto_minutes" type="number" min="0" step="1" required></label>' +
      '<label class="ac-field">Measured RTO (minutes)<input name="measured_rto_minutes" type="number" min="0" step="1"></label>' +
      '<label class="ac-field">Backup / provider reference<input name="backup_reference" maxlength="300" placeholder="Provider backup ID or reference"></label>' +
      '<label class="ac-field">Evidence reference<input name="evidence_reference" maxlength="500" placeholder="Ticket, report or controlled evidence link"></label>' +
      '<label class="ac-field">Follow-up due date<input name="follow_up_due" type="date"></label>' +
      '<label class="ac-field">Restore actually performed<label><input name="restore_performed" type="checkbox"> Yes, restore was executed</label></label>' +
      '<label class="ac-field ac-wide">Findings<textarea name="findings" maxlength="3000" placeholder="Observed results, gaps or exceptions"></textarea></label>' +
      '<label class="ac-field ac-wide">Follow-up action<textarea name="follow_up_action" maxlength="2000" placeholder="Action owner and corrective task"></textarea></label>' +
      '<div class="ac-actions ac-wide"><button class="ac-btn" type="submit">Submit recovery evidence for verification</button></div></form>' +
      '<p class="ac-footnote">Do not mark an exercise passed unless its evidence reference is available. This register does not inspect or trigger Supabase backups; backup configuration and restore capability must be verified in the Supabase dashboard.</p><div class="ac-divider"></div>' +
      (recoveryHtml || '<div class="ac-empty">No recovery exercises have been recorded.</div>') +
      '</section>' +
      '<section class="ac-section"><h2>4. Live checks and operational boundaries</h2><div class="ac-row"><div class="ac-row-main"><strong>Application database API</strong><small>Successful authenticated data read for this session</small></div><span class="ac-pill low">Reachable</span></div><div class="ac-row"><div class="ac-row-main"><strong>Supabase provider health and automated backup status</strong><small>Must be checked in the provider dashboard; not represented as verified by this page</small></div><span class="ac-pill medium">External verification required</span></div><div class="ac-row"><div class="ac-row-main"><strong>Leaked-password protection and MFA enforcement</strong><small>Auth configuration must be checked and enabled where the current Supabase plan supports it</small></div><span class="ac-pill medium">Configuration review required</span></div><div class="ac-row"><div class="ac-row-main"><strong>Independent penetration test and role-by-role API testing</strong><small>Not performed by this dashboard</small></div><span class="ac-pill medium">Evidence outstanding</span></div><div class="ac-actions"><a class="ac-link" href="https://supabase.com/dashboard/project/' + esc(projectId) + '" target="_blank" rel="noopener">Open Supabase project control panel</a></div></section>' +
      '<p class="ac-footnote">This centre is restricted to active DEVELOPER and SUPER_ADMIN accounts. Its tables use row-level security. The two applications remain on separate Supabase projects and data stores.</p></div>';

    var start = document.getElementById("acStartCycle");
    if (start) start.addEventListener("click", startCycle);
    var form = document.getElementById("acRecoveryForm");
    if (form) form.addEventListener("submit", submitRecovery);
    root.querySelectorAll('[data-ac-action="save-review"]').forEach(function (button) {
      button.addEventListener("click", function () { saveReview(button.dataset.id); });
    });
    root.querySelectorAll('[data-ac-action="ack-event"]').forEach(function (button) {
      button.addEventListener("click", function () { updateEvent(button.dataset.id, "acknowledged"); });
    });
    root.querySelectorAll('[data-ac-action="resolve-event"]').forEach(function (button) {
      button.addEventListener("click", function () { updateEvent(button.dataset.id, "resolved"); });
    });
    root.querySelectorAll('[data-ac-action="verify-recovery"]').forEach(function (button) {
      button.addEventListener("click", function () { verifyRecovery(button.dataset.id, button.dataset.verdict); });
    });
  }

  async function openCentre() {
    if (loading) return;
    loading = true;
    var ok = await refreshAccess();
    if (!ok) { loading = false; return; }
    addStyles();
    document.getElementById("pageTitle").textContent = "Security, Access & Recovery";
    nav.querySelectorAll("button").forEach(function (b) { b.classList.toggle("active", b.dataset.page === "assurance"); });
    root.innerHTML = '<div id="slfaAssurance"><section class="ac-section"><h2>Loading assurance records</h2><p class="ac-sub">Checking access, security events and recovery evidence.</p></section></div>';
    try {
      await loadData();
      render();
    } catch (err) {
      root.innerHTML = '<div id="slfaAssurance"><section class="ac-section"><h2>Assurance data could not be loaded</h2><p class="ac-sub">' + esc(err.message || err) + '</p><button class="ac-btn" id="acRetry">Retry</button></section></div>';
      document.getElementById("acRetry").addEventListener("click", openCentre);
    }
    loading = false;
  }

  async function startCycle() {
    notice("Creating this cycle’s role snapshot…", false);
    var rosterResult = await client.rpc("get_slfa_assurance_access_roster");
    if (rosterResult.error) { notice(rosterResult.error.message, true); return; }
    var roster = rosterResult.data || [];
    if (!roster.length) { notice("No assigned application roles were found for this project.", true); return; }
    var due = new Date(); due.setDate(due.getDate() + 14);
    var payload = roster.map(function (r) {
      return {
        application_key: appKey,
        access_id: r.access_id,
        subject_user_id: r.user_id,
        role_key_at_review: r.role_key,
        access_status_at_review: r.access_status,
        profile_status_at_review: r.profile_status,
        cycle_label: cycle,
        due_date: dateOnly(due),
        review_decision: "pending",
        created_by: currentUser.id
      };
    });
    var result = await client.from("slfa_access_reviews").upsert(payload, {
      onConflict: "application_key,access_id,cycle_label",
      ignoreDuplicates: true
    });
    if (result.error) { notice(result.error.message, true); return; }
    notice("Current-cycle snapshot created. Existing decisions were preserved.", false);
    await openCentre();
  }

  async function saveReview(id) {
    var select = root.querySelector('[data-review-decision="' + id + '"]');
    var reason = root.querySelector('[data-review-reason="' + id + '"]');
    var decision = select && select.value;
    var rationale = reason ? reason.value.trim() : "";
    if (!decision) { notice("Select a decision for this access assignment.", true); return; }
    if (decision !== "retain" && !rationale) { notice("Provide a reason for an amend or revoke recommendation.", true); return; }
    var record = latest.reviews.find(function (r) { return r.id === id; });
    if (!record || record.subject_user_id === currentUser.id) { notice("Self-review is not permitted.", true); return; }
    var result = await client.from("slfa_access_reviews").update({
      review_decision: decision,
      review_reason: rationale || null,
      reviewer_id: currentUser.id,
      reviewed_at: new Date().toISOString()
    }).eq("id", id).eq("review_decision", "pending");
    if (result.error) { notice(result.error.message, true); return; }
    notice("Access review decision recorded. It has not changed the user’s access automatically.", false);
    await openCentre();
  }

  async function updateEvent(id, status) {
    var note = null;
    if (status === "resolved") {
      note = window.prompt("Enter the resolution and evidence reference. This note is required.");
      if (!note || !note.trim()) { notice("A resolution note is required.", true); return; }
    }
    var result = await client.from("slfa_security_events").update({
      event_status: status,
      acknowledged_by: currentUser.id,
      acknowledged_at: new Date().toISOString(),
      resolution_note: note ? note.trim() : null
    }).eq("id", id);
    if (result.error) { notice(result.error.message, true); return; }
    notice(status === "resolved" ? "Event marked resolved." : "Event acknowledged.", false);
    await openCentre();
  }

  async function submitRecovery(event) {
    event.preventDefault();
    var form = event.currentTarget;
    var data = new FormData(form);
    var performed = new Date(data.get("performed_at"));
    var payload = {
      application_key: appKey,
      exercise_type: data.get("exercise_type"),
      performed_at: performed.toISOString(),
      data_scope: String(data.get("data_scope") || "").trim(),
      backup_reference: String(data.get("backup_reference") || "").trim() || null,
      restore_performed: data.get("restore_performed") === "on",
      outcome: data.get("outcome"),
      target_rpo_minutes: Number(data.get("target_rpo_minutes")),
      measured_rpo_minutes: data.get("measured_rpo_minutes") === "" ? null : Number(data.get("measured_rpo_minutes")),
      target_rto_minutes: Number(data.get("target_rto_minutes")),
      measured_rto_minutes: data.get("measured_rto_minutes") === "" ? null : Number(data.get("measured_rto_minutes")),
      evidence_reference: String(data.get("evidence_reference") || "").trim() || null,
      findings: String(data.get("findings") || "").trim() || null,
      follow_up_action: String(data.get("follow_up_action") || "").trim() || null,
      follow_up_due: data.get("follow_up_due") || null,
      submitted_by: currentUser.id,
      verification_status: "pending"
    };
    if (isNaN(performed.getTime()) || !payload.data_scope || !Number.isInteger(payload.target_rpo_minutes) ||
        !Number.isInteger(payload.target_rto_minutes) ||
        (payload.measured_rpo_minutes !== null && !Number.isInteger(payload.measured_rpo_minutes)) ||
        (payload.measured_rto_minutes !== null && !Number.isInteger(payload.measured_rto_minutes))) {
      notice("Check the performed date, scope and RPO/RTO values.", true); return;
    }
    if (payload.outcome === "passed" && !payload.evidence_reference) {
      notice("A passed exercise requires an evidence reference.", true); return;
    }
    var result = await client.from("slfa_recovery_exercises").insert(payload);
    if (result.error) { notice(result.error.message, true); return; }
    notice("Recovery evidence submitted for independent verification.", false);
    await openCentre();
  }

  async function verifyRecovery(id, verdict) {
    var note = window.prompt(verdict === "verified" ? "Verification note / evidence checked:" : "Reason for rejecting this recovery record:");
    if (!note || !note.trim()) { notice("A verification note is required.", true); return; }
    var result = await client.from("slfa_recovery_exercises").update({
      verification_status: verdict,
      reviewed_by: currentUser.id,
      reviewed_at: new Date().toISOString(),
      verification_note: note.trim()
    }).eq("id", id).eq("verification_status", "pending");
    if (result.error) { notice(result.error.message, true); return; }
    notice("Recovery evidence review recorded.", false);
    await openCentre();
  }

  client.auth.onAuthStateChange(function (event, session) {
    if (event === "SIGNED_OUT" || !session) {
      authorised = false; currentUser = null; currentProfile = null; removeNavButton();
    } else {
      window.setTimeout(refreshAccess, 0);
    }
  });
  refreshAccess();
})();