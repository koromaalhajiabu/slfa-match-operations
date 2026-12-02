(() => {
  const $ = (selector, root=document) => root.querySelector(selector);
  const $$ = (selector, root=document) => [...root.querySelectorAll(selector)];
  const config = window.SLFA_CONFIG;
  if (!window.supabase?.createClient || !config?.supabaseUrl || !config?.publishableKey) {
    document.body.innerHTML = '<main style="max-width:650px;margin:10vh auto;padding:24px;font-family:Arial"><h1>Application configuration error</h1><p>Supabase client or public configuration did not load. Refresh the page or contact the system administrator.</p></main>';
    return;
  }
  const db = window.supabase.createClient(config.supabaseUrl, config.publishableKey, {
    auth: { autoRefreshToken:true, persistSession:true, detectSessionInUrl:true }
  });
  const state = { user:null, memberships:[], activeMembership:null, access_requests:[], all_memberships:[], page:"dashboard", tables:{}, matches:[], clubs:[], official_accreditations:[], competitions:[], venues:[], players:[], team_sheets:[], team_sheet_players:[], referee_reports:[], match_commissioner_reports:[], match_incidents:[], match_events:[], report_reviews:[], report_attachments:[], player_suspensions:[], audit_logs:[], match_officials:[], system_control:null, system_releases:[], system_control_events:[], activity_logs:[], notification_outbox:[], notification_preferences:null, provider_status:{email:false,sms:false,push:false,githubDeploy:false}, technical_health:null, technical_health_loading:false, audit_offset:0, activity_offset:0, command_matches:[], command_days:14, command_competition:"all", offline_drafts:[] };
  const labels = { super_admin:"Super Administrator", slfa_admin:"SLFA Administrator", competition_admin:"Competition Administrator", club_manager:"Club Manager", referee:"Referee", match_commissioner:"Match Commissioner", read_only_auditor:"Read-only Auditor", developer:"Koroma Leone Tech Developer" };
  const navItems = [
    ["admin","⚙","SLFA Administration",["super_admin","slfa_admin"]],
    ["dashboard","▦","Overview",["super_admin","slfa_admin","competition_admin","club_manager","referee","match_commissioner","read_only_auditor"]],
    ["command","◈","Command Centre",["super_admin","slfa_admin","competition_admin","read_only_auditor"]],
    ["matches","⚽","Matches",["super_admin","slfa_admin","competition_admin","club_manager","referee","match_commissioner","read_only_auditor"]],
    ["competitions","◫","Competitions",["super_admin","slfa_admin","competition_admin","referee","match_commissioner","read_only_auditor"]],
    ["clubs","♧","Clubs",["super_admin","slfa_admin","competition_admin","club_manager","referee","match_commissioner","read_only_auditor"]],
    ["accreditation","▣","Official accreditation",["super_admin","slfa_admin","competition_admin","referee","match_commissioner","read_only_auditor"]],
    ["players","♙","Player register",["super_admin","slfa_admin","competition_admin","club_manager","referee","match_commissioner","read_only_auditor"]],
    ["teamSheets","▤","Electronic team sheets",["super_admin","slfa_admin","competition_admin","club_manager","referee","match_commissioner","read_only_auditor"]],
    ["referee","◉","Referee reports",["super_admin","slfa_admin","competition_admin","referee","read_only_auditor"]],
    ["commissioner","▣","Commissioner reports",["super_admin","slfa_admin","competition_admin","match_commissioner","read_only_auditor"]],
    ["incidents","⚑","Incidents",["super_admin","slfa_admin","competition_admin","referee","match_commissioner","read_only_auditor"]],
    ["events","◷","Live match events",["super_admin","slfa_admin","competition_admin","referee","match_commissioner","read_only_auditor"]],
    ["review","✓","Review centre",["super_admin","slfa_admin","competition_admin","read_only_auditor"]],
    ["compliance","◈","Matchday compliance",["super_admin","slfa_admin","competition_admin","club_manager","referee","match_commissioner","read_only_auditor"]],
    ["notifications","♧","Notifications",["developer","super_admin","slfa_admin","competition_admin","club_manager","referee","match_commissioner","read_only_auditor"]],
    ["offline","◌","Offline drafts",["developer","super_admin","slfa_admin","competition_admin","club_manager","referee","match_commissioner","read_only_auditor"]],
    ["audit","⌁","Audit trail",["super_admin","slfa_admin","read_only_auditor"]],
    ["access","⚙","Access management",["super_admin"]],
    ["health","◉","Technical health",["developer"]],
    ["developer","◆","Developer console",["developer"]]
  ];
  const adminRoles = ["super_admin","slfa_admin","competition_admin"];
  const globalAdmins = ["super_admin","slfa_admin"];
  const isAdmin = () => state.memberships.some(m => adminRoles.includes(m.role));
  const isGlobalAdmin = () => state.memberships.some(m => globalAdmins.includes(m.role));
  const hasRole = role => state.memberships.some(m => m.role === role);
  const roleNames = () => [...new Set(state.memberships.map(m => labels[m.role] || m.role))];
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const safeDate = value => value ? new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Freetown"}).format(new Date(value)) : "—";
  const dateOnly = value => value ? new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeZone:"Africa/Freetown"}).format(new Date(value)) : "—";
  const today = () => new Intl.DateTimeFormat("en-GB",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"Africa/Freetown"}).format(new Date());
  const byId = (arr,id) => arr.find(x => x.id === id);
  const roleNamesFor = (value) => labels[value] || String(value || "—").replaceAll("_"," ");
  function accreditationRoleForAppointment(role) {
    if(role==="referee")return "referee";
    if(role==="assistant_referee_1"||role==="assistant_referee_2")return "assistant_referee";
    if(role==="fourth_official")return "fourth_official";
    if(role==="match_commissioner")return "match_commissioner";
    return null;
  }
  function validOfficialAccreditation(userId,appointmentRole,competitionId) {
    const required=accreditationRoleForAppointment(appointmentRole);
    if(!required)return true;
    const todayIso=new Date().toISOString().slice(0,10);
    return state.official_accreditations.some(a=>a.official_user_id===userId&&a.official_role===required&&a.status==="verified"&&a.expires_on>=todayIso&&(!a.competition_id||a.competition_id===competitionId));
  }
  function toast(message, type="success") {
    const el = document.createElement("div"); el.className = "toast " + type; el.textContent = message; $("#toast-region").append(el);
    setTimeout(() => el.remove(), 4600);
  }
  function errorMessage(error) {
    const msg = error?.message || String(error || "Unknown error");
    if (/row-level security|permission denied|violates row-level/i.test(msg)) return "The database rejected this action under the current role permissions. Check that the correct role and match assignment have been provisioned.";
    if (/duplicate key/i.test(msg)) return "A record with these details already exists.";
    return msg;
  }
  function showAuth(message="") {
    $("#boot").hidden = true; $("#app-shell").hidden = true; $("#pending-access").hidden = true; $("#workspace").hidden = true; $("#auth-screen").hidden = false;
    if (message) { $("#auth-message").textContent=message; $("#auth-message").hidden=false; }
  }
  function showAppShell() {
    $("#boot").hidden=true; $("#auth-screen").hidden=true; $("#app-shell").hidden=false; $("#pending-access").hidden=true; if($("#maintenance-screen"))$("#maintenance-screen").hidden=true;
    $("#user-label").textContent = state.activeMembership?.display_name || state.user.email || "Account";
    $("#user-avatar").textContent = (state.user.email || "U").slice(0,1).toUpperCase();
    $("#today-label").textContent = today();
    $("#role-label").textContent = roleNames().join(" · ");
    $("#active-role-pill").textContent = roleNames().join(" / ");
    $("#topbar-title").textContent = "Match Operations";
  }
  function accessPending() {
    $("#boot").hidden=true; $("#auth-screen").hidden=true; $("#app-shell").hidden=false; $("#workspace").hidden=true; $("#pending-access").hidden=false;
    $("#user-label").textContent = state.user.email || "Account"; $("#role-label").textContent="No active role";
    $("#user-avatar").textContent = (state.user.email || "U").slice(0,1).toUpperCase();
  }
  async function runQuery(table, columns="*", orderColumn=null) {
    let query = db.from(table).select(columns).limit(600);
    if (orderColumn) query = query.order(orderColumn,{ascending:false});
    const {data,error} = await query;
    if (error) { console.warn("Load "+table, error.message); return []; }
    return data || [];
  }
  async function loadData() {
    const {data:members,error} = await db.from("user_memberships").select("*").eq("user_id",state.user.id).eq("is_active",true);
    if (error) throw error;
    state.memberships = members || [];
    if (!state.memberships.length) { accessPending(); return false; }
    state.activeMembership = state.memberships[0];

    const {data:control,error:controlError}=await db.from("system_controls").select("*").eq("id",1).single();
    if(controlError)throw controlError;
    state.system_control=control;

    if(!hasRole("developer")&&control.operating_state==="suspended"){
      showMaintenanceScreen();
      return true;
    }

    if (hasRole("developer")) {
      const tables=["access_requests","user_memberships","competitions","clubs","venues","matches","players","team_sheets","team_sheet_players","referee_reports","match_commissioner_reports","match_incidents","match_events","report_reviews","report_attachments","player_suspensions","audit_logs","match_officials","official_accreditations","system_releases","system_control_events","system_activity_logs","notification_outbox","user_notification_preferences"];
      const order={access_requests:"requested_at",user_memberships:"created_at",competitions:"created_at",clubs:"created_at",venues:"created_at",matches:"kickoff_at",players:"created_at",team_sheets:"created_at",team_sheet_players:"created_at",referee_reports:"created_at",match_commissioner_reports:"created_at",match_incidents:"created_at",match_events:"recorded_at",report_reviews:"created_at",report_attachments:"created_at",player_suspensions:"created_at",audit_logs:"occurred_at",match_officials:"created_at",official_accreditations:"created_at",system_releases:"created_at",system_control_events:"occurred_at",system_activity_logs:"occurred_at",notification_outbox:"created_at",user_notification_preferences:"updated_at"};
      const loaded=await Promise.all(tables.map(async t=>[t,await runQuery(t,"*",order[t])]));
      loaded.forEach(([t,rows])=>{if(t==="user_memberships")state.all_memberships=rows;else if(t==="user_notification_preferences")state.notification_preferences=rows.find(x=>x.user_id===state.user.id)||null;else state[t]=rows;});
      state.audit_offset=state.audit_logs.length;
      state.activity_offset=state.system_activity_logs.length;
      state.activity_logs=state.system_activity_logs||[];
      state.notification_outbox=state.notification_outbox||[];
      showAppShell();renderNav();renderPage(state.page==="health"?"health":"developer");
      refreshProviderStatus();
      return true;
    }

    if (hasRole("super_admin")) {
      const [requestsResult,membersResult] = await Promise.all([
        db.from("access_requests").select("*").order("requested_at",{ascending:false}).limit(600),
        db.from("user_memberships").select("*").order("created_at",{ascending:false}).limit(600)
      ]);
      if (requestsResult.error) throw requestsResult.error;
      if (membersResult.error) throw membersResult.error;
      state.access_requests = requestsResult.data || [];
      state.all_memberships = membersResult.data || [];
    } else {
      state.access_requests = [];
      state.all_memberships = [];
    }
    const tables = ["competitions","clubs","venues","matches","players","team_sheets","team_sheet_players","referee_reports","match_commissioner_reports","match_incidents","match_events","report_reviews","report_attachments","player_suspensions","audit_logs","match_officials","official_accreditations","notification_outbox","user_notification_preferences"];
    const order = {competitions:"created_at",clubs:"created_at",venues:"created_at",matches:"kickoff_at",players:"created_at",team_sheets:"created_at",team_sheet_players:"created_at",referee_reports:"created_at",match_commissioner_reports:"created_at",match_incidents:"created_at",match_events:"recorded_at",report_reviews:"created_at",report_attachments:"created_at",player_suspensions:"created_at",audit_logs:"occurred_at",match_officials:"created_at",official_accreditations:"created_at",notification_outbox:"created_at",user_notification_preferences:"updated_at"};
    const loaded = await Promise.all(tables.map(async t => [t,await runQuery(t,"*",order[t])]));
    loaded.forEach(([t,rows])=>{if(t==="user_notification_preferences")state.notification_preferences=rows.find(x=>x.user_id===state.user.id)||null;else if(t==="notification_outbox")state.notification_outbox=rows;else state[t]=rows;});
    state.matches.sort((a,b)=>new Date(a.kickoff_at)-new Date(b.kickoff_at));
    state.command_matches=[];
    if(state.memberships.some(m=>["super_admin","slfa_admin","competition_admin","read_only_auditor"].includes(m.role))){
      const {data:commandRows,error:commandError}=await db.rpc("get_slfa_matchday_command_centre",{p_days:90});
      if(commandError)console.warn("Command Centre data",commandError.message);
      else state.command_matches=commandRows||[];
    }
    showAppShell();renderNav();
    const landingPage=state.memberships.some(m=>["super_admin","slfa_admin"].includes(m.role))?"admin":state.page;
    renderPage(landingPage);
    if(isGlobalAdmin())kickNotificationDispatcher();
    return true;
  }
function showMaintenanceScreen() {
    $("#boot").hidden=true;$("#auth-screen").hidden=true;$("#app-shell").hidden=true;
    const screen=$("#maintenance-screen");
    if(screen){screen.hidden=false;screen.querySelector("[data-maintenance-title]").textContent="System temporarily suspended";screen.querySelector("[data-maintenance-message]").textContent=state.system_control?.maintenance_message||"SLFA Match Operations is temporarily unavailable while the technical maintainer performs maintenance.";}
  }
  function applySystemMode() {
    const banner=$("#system-banner");
    if(!banner)return;
    const mode=state.system_control?.operating_state||"active";
    if(mode==="suspended"&&!hasRole("developer")){showMaintenanceScreen();return;}
    if(mode==="frozen"&&!hasRole("developer")){
      banner.hidden=false;banner.textContent="READ-ONLY MODE — "+(state.system_control?.maintenance_message||"The system is frozen. Viewing is available; submissions and changes are temporarily disabled.");
      $("#page-content [data-action]").forEach(button=>{if(!["view-evidence","export-compliance"].includes(button.dataset.action)){button.disabled=true;button.title="System frozen by the technical maintainer."; }});
    } else if(mode==="frozen"&&hasRole("developer")){
      banner.hidden=false;banner.textContent="SYSTEM FROZEN — operational users are read-only. Developer maintenance remains available.";
    } else {
      banner.hidden=true;banner.textContent="";
    }
  }
  function recordActivity(eventType,page,details={}) {
    if(!state.user?.id)return;
    db.from("system_activity_logs").insert({user_id:state.user.id,event_type:eventType,page:page||null,details}).then(({error})=>{if(error)console.warn("Activity log",error.message);});
  }
  async function refreshProviderStatus() {
    if(!hasRole("developer"))return;
    const {data,error}=await db.functions.invoke("slfa-notification-dispatch",{body:{action:"status"}});
    if(!error&&data)state.provider_status=data;
    if(state.page==="developer" || state.page==="health")renderPage(state.page);
  }

  function healthClass(status) {
    return status==="operational"?"healthy":status==="warning"?"warning":status==="degraded"||status==="failed"?"degraded":"unknown";
  }
  function healthLabel(status) {
    return status==="operational"?"Operational":status==="warning"?"Needs attention":status==="degraded"||status==="failed"?"Degraded":"Not verified";
  }
  function formatBytes(value) {
    const bytes=Number(value||0);
    if(!Number.isFinite(bytes)||bytes<=0)return "0 B";
    const units=["B","KB","MB","GB","TB"];let n=bytes,index=0;
    while(n>=1024&&index<units.length-1){n/=1024;index++;}
    return n.toFixed(index===0?0:1)+" "+units[index];
  }
  async function runHealthProbe(fn) {
    const started=performance.now();
    try {
      const data=await fn();
      return {status:"operational",latency_ms:Math.round(performance.now()-started),data,error:null};
    } catch(error) {
      return {status:"degraded",latency_ms:Math.round(performance.now()-started),data:null,error:error?.message||String(error)};
    }
  }
  async function refreshTechnicalHealth() {
    if(!hasRole("developer"))return;
    state.technical_health_loading=true;
    if(state.page==="health")renderPage("health");
    const [database,authentication,notifications,provisioning,github,platform]=await Promise.all([
      runHealthProbe(async()=>{
        const {data,error}=await db.from("system_controls").select("current_version,operating_state,updated_at").eq("id",1).single();
        if(error)throw error;
        return data;
      }),
      runHealthProbe(async()=>{
        const {data,error}=await db.auth.getUser();
        if(error)throw error;
        if(!data?.user)throw new Error("No authenticated user was returned.");
        return {user_id:data.user.id,email_confirmed:Boolean(data.user.email_confirmed_at)};
      }),
      runHealthProbe(async()=>{
        const {data,error}=await db.functions.invoke("slfa-notification-dispatch",{body:{action:"health"}});
        if(error)throw error;
        if(!data?.ok)throw new Error(data?.error||"Notification dispatch health check failed.");
        return data;
      }),
      runHealthProbe(async()=>{
        const {data,error}=await db.functions.invoke("slfa-admin-provision",{body:{action:"health"}});
        if(error)throw error;
        if(!data?.ok)throw new Error(data?.error||"Admin provisioning health check failed.");
        return data;
      }),
      runHealthProbe(async()=>{
        const response=await fetch("https://api.github.com/repos/koromaalhajiabu/slfa-match-operations/actions/runs?per_page=1&branch=main",{headers:{Accept:"application/vnd.github+json"}});
        if(!response.ok)throw new Error("GitHub API returned HTTP "+response.status);
        const payload=await response.json();
        const run=payload.workflow_runs?.[0];
        if(!run)throw new Error("No GitHub Actions run was returned.");
        const status=run.status!=="completed"?"warning":run.conclusion==="success"?"operational":"degraded";
        return {status,workflow:run.name||run.workflow_name||"GitHub Actions",run_number:run.run_number,conclusion:run.conclusion||run.status,created_at:run.created_at,updated_at:run.updated_at,html_url:run.html_url};
      }),
      runHealthProbe(async()=>{
        const response=await fetch("https://status.supabase.com/api/v2/status.json",{headers:{Accept:"application/json"}});
        if(!response.ok)throw new Error("Supabase status page returned HTTP "+response.status);
        const payload=await response.json();
        const indicator=payload.status?.indicator||"unknown";
        return {indicator,description:payload.status?.description||"No status description provided.",status:indicator==="none"?"operational":indicator==="minor"?"warning":indicator==="unknown"?"unknown":"degraded"};
      })
    ]);
    state.technical_health={checked_at:new Date().toISOString(),database,authentication,notifications,provisioning,github,platform};
    state.technical_health_loading=false;
    if(state.page==="health")renderPage("health");
  }
  function renderTechnicalHealth() {
    if(!hasRole("developer"))return empty("Restricted area","This dashboard is reserved for the Koroma Leone Tech developer account.");
    const h=state.technical_health||{};
    const loading=state.technical_health_loading;
    const notifyData=h.notifications?.data||{};
    const storage=notifyData.storage||null;
    const database=h.database||{};
    const auth=h.authentication||{};
    const github=h.github||{};
    const platform=h.platform||{};
    const provision=h.provisioning||{};
    const checkCard=(name,check,detail,icon)=>{
      const status=check?.status||"unknown";
      return '<article class="health-card"><div class="health-card-top"><span>'+esc(name)+'</span><span class="health-icon">'+icon+'</span></div><div class="health-status '+healthClass(status)+'">'+healthLabel(status)+'</div><p>'+esc(detail||check?.error||"Run a health check to collect this measurement.")+'</p><small>'+(check?.latency_ms!=null?esc(check.latency_ms+" ms response"):"No response time recorded")+'</small></article>';
    };
    const dbDetail=database.data?"Version "+(database.data.current_version||"unknown")+" · "+String(database.data.operating_state||"unknown").toUpperCase():"Database query failed";
    const authDetail=auth.data?("Signed in · "+(auth.data.email_confirmed?"email confirmed":"email confirmation not recorded")):"Authentication check failed";
    const notifyDetail=notifyData.database?.latency_ms!=null?"DB probe "+notifyData.database.latency_ms+" ms · dispatch function responding":(h.notifications?.error||"Function not checked");
    const provisionDetail=provision.data?"Invitation endpoint responding · "+(provision.data.function||"SLFA provisioning"):(provision.error||"Function not checked");
    const storageDetail=storage?(storage.bucket_count+" bucket(s) · "+(storage.scan_complete?storage.object_count+" files":storage.object_count_scanned+"+ files scanned")+" · "+formatBytes(storage.bytes_scanned)+(storage.scan_complete?" measured":" partial scan")):"Storage inventory unavailable";
    const githubRun=github.data||null;
    const githubDetail=githubRun?((githubRun.workflow||"GitHub Actions")+" #"+githubRun.run_number+" · "+(githubRun.conclusion||"unknown")+" · "+safeDate(githubRun.updated_at)):(github.error||"Deployment history unavailable");
    const platformDetail=platform.data?("Global Supabase status: "+platform.data.description):"Global platform status could not be checked";
    const notifyStatus=storage?.ok===false?"degraded":h.notifications?.status||"unknown";
    const platformStatus=platform.data?.status||platform.status||"unknown";
    const githubStatus=githubRun?.status||github.status||"unknown";
    const dbCheck={...database,status:database.data?(database.data.operating_state==="active"?"operational":"warning"):database.status};
    const storageCheck={status:storage?.ok===false?"degraded":storage&&!storage.scan_complete?"warning":storage?"operational":"unknown",latency_ms:h.notifications?.latency_ms};
    const notifications=(notifyData.provider_status||state.provider_status||{});
    const pushDevices=notifyData.push_devices||{};
    const failed=(notifyData.recent_errors||[]);
    const errorRows=failed.map(x=>'<tr><td>'+safeDate(x.occurred_at)+'</td><td class="td-strong">'+esc(x.source||"System")+'</td><td>'+esc(x.event||"Failure")+'</td><td>'+esc(x.description||"Recorded error")+'</td></tr>');
    const githubLink=githubRun?.html_url||"https://github.com/koromaalhajiabu/slfa-match-operations/actions";
    return '<div class="health-toolbar"><div><p class="muted">Each refresh performs live, read-only checks. Provider indicators show configuration presence, not a guarantee that a third-party will accept a delivery.</p><p class="fine-print">Last checked: '+(h.checked_at?safeDate(h.checked_at):"Not checked yet")+'</p></div><button class="button primary" data-action="refresh-tech-health" '+(loading?'disabled':"")+'>'+(loading?"Checking services…":"↻ Run health check")+'</button></div>'+
      '<div class="health-grid">'+
      checkCard("Database",dbCheck,dbDetail,"DB")+
      checkCard("Authentication",auth,authDetail,"ID")+
      checkCard("Notification Edge Function",{status:notifyStatus,latency_ms:h.notifications?.latency_ms},notifyDetail,"FX")+
      checkCard("Admin provisioning Edge Function",provision,provisionDetail,"FX")+
      checkCard("Storage inventory",storageCheck,storageDetail,"ST")+
      checkCard("GitHub Pages deployment",{status:githubStatus,latency_ms:github.latency_ms},githubDetail,"GH")+
      '</div>'+
      '<div class="dashboard-grid health-lower">'+
        '<section class="panel"><div class="panel-head"><div><h3>Notification provider readiness</h3><p>Credential and device setup state.</p></div><button class="button light small" data-action="configure-providers">Configure providers</button></div>'+
        '<div class="provider-grid">'+
          '<div><strong>Email alerts · Resend</strong><p>'+statusPill(notifications.email?"connected":"credentials required")+'</p><small>'+(notifications.email?"API key and sender are saved.":"Missing: API key and verified sender address.")+'</small></div>'+
          '<div><strong>SMS alerts · Twilio</strong><p>'+statusPill(notifications.sms?"connected":(notifications.smsSender?"credentials missing":"not configured"))+'</p><small>'+(notifications.sms?"Account SID, Auth Token and sender are saved.":(notifications.smsSender?"Sender number saved; Account SID and Auth Token are missing.":"Account SID, Auth Token and sender number are required."))+'</small></div>'+
          '<div><strong>Browser push · VAPID</strong><p>'+statusPill(notifications.push?"server keys ready":"not configured")+'</p><small>'+(notifications.push?((pushDevices.count??0)+" device(s) registered · "+(pushDevices.enabled_users??0)+" user(s) opted in."):"Generate or save VAPID keys, then register devices.")+'</small></div>'+
          '<div><strong>GitHub Pages deployment</strong><p>'+statusPill(notifications.githubDeploy?"in-app trigger ready":"push deployment active")+'</p><small>'+(notifications.githubDeploy?"Direct workflow trigger token saved.":"No in-app trigger token. Automatic deployment on pushes to main is working; use GitHub Actions for manual runs.")+'</small></div>'+
        '</div><p class="fine-print">The notification scheduler is active and has successful recent runs. Actual email and SMS delivery remain disabled until provider credentials are supplied. Push keys are ready, but each user must enable push on each device.</p>'+
        '<div class="health-links"><a href="https://supabase.com/dashboard/project/ecjserfriprkmzediqtx/auth/smtp" target="_blank" rel="noopener noreferrer">Configure invitation email SMTP ↗</a><a href="https://github.com/koromaalhajiabu/slfa-match-operations/actions" target="_blank" rel="noopener noreferrer">Run GitHub deployment ↗</a></div></section>'+
        '<section class="panel"><div class="panel-head"><div><h3>Storage inventory</h3><p>Measured through the Supabase Storage API.</p></div><a class="link-button" href="https://supabase.com/dashboard/project/ecjserfriprkmzediqtx/storage/buckets" target="_blank" rel="noopener noreferrer">Open Storage ↗</a></div>'+
          (storage?'<div class="health-storage-metrics"><div><strong>'+storage.bucket_count+'</strong><small>Buckets</small></div><div><strong>'+(storage.scan_complete?storage.object_count:storage.object_count_scanned+"+")+'</strong><small>Files found / scanned</small></div><div><strong>'+formatBytes(storage.bytes_scanned)+'</strong><small>'+(storage.scan_complete?"Measured file bytes":"Partial measured bytes")+'</small></div></div>':'<p class="muted">Storage measurements are unavailable. Run a health check or inspect Storage in Supabase.</p>')+
          '<p class="fine-print">File-byte measurement is capped at 2,000 objects per scan. It is an inventory estimate, not the project’s billable quota or egress usage.</p></section>'+
      '</div>'+
      '<section class="table-panel health-errors"><div class="table-head"><div><h3>Recent recorded errors</h3><p class="muted" style="font-size:10px;margin:4px 0 0">Failed notification deliveries and application events explicitly recorded as errors.</p></div><a class="link-button" href="https://supabase.com/dashboard/project/ecjserfriprkmzediqtx/logs/explorer" target="_blank" rel="noopener noreferrer">Open Supabase Logs ↗</a></div>'+
        table(["Time (Freetown)","Source","Event","Diagnostic"],errorRows,"No failed notification deliveries or error-category activity events were found.")+
        '<p class="fine-print">This table is not a complete Supabase infrastructure log feed. Use Supabase Logs and Advisors for platform-side database, Auth, Storage and Edge Function errors.</p>'+
      '</section>'+
      '<div class="health-links"><a href="'+esc(githubLink)+'" target="_blank" rel="noopener noreferrer">Latest GitHub workflow ↗</a><a href="https://github.com/koromaalhajiabu/slfa-match-operations/actions" target="_blank" rel="noopener noreferrer">All deployments ↗</a><a href="https://supabase.com/dashboard/project/ecjserfriprkmzediqtx/advisors" target="_blank" rel="noopener noreferrer">Supabase Advisors ↗</a><a href="https://status.supabase.com" target="_blank" rel="noopener noreferrer">Supabase global status ↗</a></div>'+
      '<p class="fine-print">Supabase platform status is global and may not represent this individual project. The GitHub result is the latest workflow run returned by GitHub’s public API.</p>';
  }

  async function kickNotificationDispatcher() {
    if(!isGlobalAdmin()&&!hasRole("developer"))return;
    const {data,error}=await db.functions.invoke("slfa-notification-dispatch",{body:{action:"dispatch"}});
    if(error)console.warn("Notification dispatcher",error.message);
    return data;
  }

  function renderNav() {
    const roles = state.memberships.map(m=>m.role);
    const visible = navItems.filter(([key,icon,label,allowed])=>allowed.some(r=>roles.includes(r)));
    const links = items => items.map(([key,icon,label]) =>
      '<button class="nav-link '+(state.page===key?'active':'')+'" data-page="'+key+'"><span class="nav-icon">'+icon+'</span><span>'+label+'</span></button>'
    ).join("");
    if (roles.includes("developer")) {
      $("#main-nav").innerHTML = '<div class="nav-group"><div class="nav-group-label">TECHNICAL</div>'+links(visible)+'</div>';
      return;
    }
    if (roles.includes("super_admin") || roles.includes("slfa_admin")) {
      const groups = [["OVERVIEW",["admin","dashboard","command"]],["COMPETITION SETUP",["competitions","clubs","players","matches"]],["MATCHDAY WORKFLOWS",["teamSheets","referee","commissioner","incidents","events","review","compliance","accreditation","offline"]],["GOVERNANCE",["access","audit","notifications"]]];
      $("#main-nav").innerHTML = groups.map(([heading,keys]) => {
        const items = visible.filter(item=>keys.includes(item[0]));
        return items.length ? '<div class="nav-group"><div class="nav-group-label">'+heading+'</div>'+links(items)+'</div>' : "";
      }).join("");
      return;
    }
    $("#main-nav").innerHTML = '<div class="nav-group"><div class="nav-group-label">MY WORKSPACE</div>'+links(visible)+'</div>';
  }
  const pageMeta = {
    admin:["SLFA ADMINISTRATION","Administration","Manage competitions, clubs, fixtures, officials, team sheets, reports and disciplinary workflows."],
    dashboard:["MATCH OPERATIONS","Overview","Operational status based on records visible to your assigned role."],
    command:["MATCHDAY OPERATIONS","Command Centre","Central readiness, reporting deadlines and escalation status across your permitted competitions."],
    matches:["FIXTURES & APPOINTMENTS","Matches","Official match schedule and appointed match officials."],
    competitions:["COMPETITION SETUP","Competitions","Competition records registered in this independent workspace."],
    clubs:["CLUB DIRECTORY","Clubs","Club details, team crests and competition affiliations."],
    accreditation:["OFFICIAL ELIGIBILITY","Official accreditation","Submit, verify and monitor referee and match commissioner accreditation, documents and expiry dates."],
    players:["PLAYER REGISTRATION","Player register","Registered player records and eligibility references."],
    teamSheets:["PRE-MATCH CONTROL","Electronic team sheets","Club submissions for match-day player selection."],
    referee:["OFFICIAL REPORTING","Referee reports","Submit and monitor official referee match reports."],
    commissioner:["OFFICIAL REPORTING","Match commissioner reports","Submit operational, venue, safety and officials' observations."],
    incidents:["DISCIPLINARY RECORDS","Match incidents","Log cards, misconduct, injury and match-day incidents."],
    events:["LIVE MATCH CONTROL","Live match events","Record the official match clock, goals, cards, substitutions, stoppages and final status. Event history is append-only."],
    review:["ADMINISTRATION","Report review centre","Record review decisions, evidence and controlled report outcomes."],
    compliance:["MATCHDAY CONTROL","Matchday compliance","Monitor deadlines, missing submissions, outstanding incidents and supporting evidence."],
    notifications:["COMMUNICATIONS","Notifications","Delivery history, email, SMS and browser notification preferences."],
    offline:["MATCHDAY CONTINUITY","Offline drafts","Locally saved team sheets and official reports. Reopen and submit when the connection returns."],
    audit:["GOVERNANCE","Audit trail","Chronological record of changes made to tracked match operations data."],
    access:["SYSTEM GOVERNANCE","Access management","Review registrations and assign or disable operational roles. Developer ownership and platform maintenance remain outside this workspace."],
    developer:["FIRST-TIME SETUP","SLFA onboarding","Invite the Association’s first Super Admin. Technical tools are kept separate below."],
    health:["TECHNICAL MONITORING","Technical health","Live checks for database access, authentication, Edge Functions, Storage, GitHub deployments and recorded failures."]
  };
  function renderPage(page) {
    if (hasRole("developer") && page!=="health" && page!=="offline") page="developer";
    else if (!hasRole("developer") && (page === "developer" || page === "health")) page="dashboard";
    if (!pageMeta[page]) page="dashboard";
    if (page === "access" && !hasRole("super_admin")) page = "admin";
    if (page === "admin" && !state.memberships.some(m=>["super_admin","slfa_admin"].includes(m.role))) page = "dashboard";
    if (page === "command" && !state.memberships.some(m=>["super_admin","slfa_admin","competition_admin","read_only_auditor"].includes(m.role))) page = "dashboard";
    state.page=page; renderNav();
    const meta=pageMeta[page]; $("#page-eyebrow").textContent=meta[0]; $("#page-title").textContent=meta[1]; $("#page-description").textContent=meta[2];
    const renderers = {admin:renderSLFAAdministration,dashboard:renderDashboard,command:renderCommandCentre,matches:renderMatches,competitions:renderCompetitions,clubs:renderClubs,accreditation:renderOfficialAccreditation,players:renderPlayers,teamSheets:renderTeamSheets,referee:renderReferee,commissioner:renderCommissioner,incidents:renderIncidents,events:renderMatchEvents,review:renderReview,compliance:renderCompliance,notifications:renderNotifications,offline:renderOfflineDrafts,audit:renderAudit,access:renderAccess,developer:renderDeveloper,health:renderTechnicalHealth};
    $("#page-content").innerHTML = (renderers[page] || renderDashboard)();
    $("#workspace").hidden=false;
    applySystemMode();
    recordActivity("page_view",page,{role:roleNames().join(",")});
    if(page==="offline") refreshOfflineDrafts().catch(error=>toast(errorMessage(error),"error"));
  }
  function card(title,value,foot,icon) {
    return '<div class="stat-card"><div class="stat-top"><span>'+title+'</span><span class="stat-icon">'+icon+'</span></div><div class="stat-value">'+value+'</div><div class="stat-foot">'+foot+'</div></div>';
  }
  function matchNames(m) {
    return {home:byId(state.clubs,m.home_club_id)?.name || "Home club",away:byId(state.clubs,m.away_club_id)?.name || "Away club",competition:byId(state.competitions,m.competition_id)?.name || "Competition"};
  }
  function matchRow(m,showStatus=true) {
    const n=matchNames(m);
    const home=byId(state.clubs,m.home_club_id),away=byId(state.clubs,m.away_club_id);
    return '<div class="match-row"><div class="match-time"><strong>'+dateOnly(m.kickoff_at)+'</strong>'+new Intl.DateTimeFormat("en-GB",{hour:"2-digit",minute:"2-digit",timeZone:"Africa/Freetown"}).format(new Date(m.kickoff_at))+'</div><div class="match-teams"><span class="match-team-crest">'+clubCrestMarkup(home,25)+esc(n.home)+'</span> <span style="color:#8995a5;font-weight:400">vs</span> <span class="match-team-crest">'+clubCrestMarkup(away,25)+esc(n.away)+'</span><small>'+esc(n.competition)+(m.match_number?' · '+esc(m.match_number):"")+'</small></div><div class="score">'+(m.home_score ?? "—")+' : '+(m.away_score ?? "—")+'</div></div>';
  }
  function statusPill(status) { return '<span class="status '+esc(status)+'">'+esc(String(status||"pending").replaceAll("_"," "))+'</span>'; }
  function empty(title,detail) { return '<div class="empty-state"><strong>'+esc(title)+'</strong>'+esc(detail)+'</div>'; }
  function table(headers,rows,emptyText="No records found.") {
    return '<div class="table-wrap"><table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join("")+'</tr></thead><tbody>'+(rows.length?rows.join(""):'<tr><td colspan="'+headers.length+'" class="empty-cell">'+esc(emptyText)+'</td></tr>')+'</tbody></table></div>';
  }

  function buildCommandCentreModel() {
    const now=Date.now(),day=86400000;
    const end=now+Number(state.command_days||14)*day;
    const competition=state.command_competition||"all";
    const rows=(state.command_matches||[]).filter(x=>{
      const kickoff=new Date(x.kickoff_at).getTime();
      return kickoff>=now-7*day&&kickoff<=end&&(competition==="all"||x.competition_id===competition);
    }).map(x=>{
      const kickoff=new Date(x.kickoff_at).getTime(),future=kickoff>=now;
      const sheetOk=s=>["submitted","under_review","approved","locked"].includes(String(s||"").toLowerCase());
      const refReportOk=s=>["submitted","under_review","reviewed"].includes(String(s||"").toLowerCase());
      const commReportOk=s=>["submitted","reviewed"].includes(String(s||"").toLowerCase());
      const homeSheetOk=sheetOk(x.home_team_sheet_status),awaySheetOk=sheetOk(x.away_team_sheet_status);
      const hasVenue=Boolean(x.venue_name),hasReferee=Boolean(x.referee_assigned),hasCommissioner=Boolean(x.commissioner_assigned);
      const matchRecord=state.matches.find(match=>match.id===x.match_id);
      const assignedReferee=matchRecord?.referee_user_id||state.match_officials.find(official=>official.match_id===x.match_id&&["referee","main_referee","match_referee"].includes(String(official.official_role||"").toLowerCase())&&["appointed","accepted"].includes(official.appointment_status))?.official_user_id;
      const assignedCommissioner=matchRecord?.commissioner_user_id||state.match_officials.find(official=>official.match_id===x.match_id&&["match_commissioner","commissioner"].includes(String(official.official_role||"").toLowerCase())&&["appointed","accepted"].includes(official.appointment_status))?.official_user_id;
      const refereeAccreditationValid=hasReferee&&Boolean(assignedReferee)&&validOfficialAccreditation(assignedReferee,"referee",x.competition_id);
      const commissionerAccreditationValid=hasCommissioner&&Boolean(assignedCommissioner)&&validOfficialAccreditation(assignedCommissioner,"match_commissioner",x.competition_id);
      const preMatchReady=hasVenue&&hasReferee&&hasCommissioner&&refereeAccreditationValid&&commissionerAccreditationValid&&homeSheetOk&&awaySheetOk;
      const issues=[],actions=[];
      if(!hasVenue)issues.push("Venue not assigned");
      if(!hasReferee)issues.push("Referee not appointed");
      if(!hasCommissioner)issues.push("Match Commissioner not appointed");
      else if(!commissionerAccreditationValid)issues.push("Match Commissioner accreditation missing, unverified or expired");
      if(hasReferee&&!refereeAccreditationValid)issues.push("Referee accreditation missing, unverified or expired");
      const addDeadlineAction=(type,deadline,reason)=>{
        const at=new Date(deadline).getTime(),overdue=Number.isFinite(at)&&at<now,dueSoon=Number.isFinite(at)&&at<=now+day;
        actions.push({type,deadline,reason,overdue,dueSoon});
      };
      if(!homeSheetOk){
        const reason="Home team sheet · "+(x.home_club_name||"Home club");
        issues.push((new Date(x.team_sheet_deadline_at).getTime()<now?"Overdue: ":"Pending: ")+reason);
        addDeadlineAction("Team sheet",x.team_sheet_deadline_at,reason);
      }
      if(!awaySheetOk){
        const reason="Away team sheet · "+(x.away_club_name||"Away club");
        issues.push((new Date(x.team_sheet_deadline_at).getTime()<now?"Overdue: ":"Pending: ")+reason);
        addDeadlineAction("Team sheet",x.team_sheet_deadline_at,reason);
      }
      if(!future&&x.referee_assigned&&!refReportOk(x.referee_report_status)){
        const reason=x.referee_report_status==="returned"?"Referee report returned for correction":"Referee report outstanding";
        issues.push(reason);
        addDeadlineAction("Referee report",x.referee_report_deadline_at,reason);
      }
      if(!future&&x.commissioner_assigned&&!commReportOk(x.commissioner_report_status)){
        const reason=x.commissioner_report_status==="returned"?"Commissioner report returned for correction":"Commissioner report outstanding";
        issues.push(reason);
        addDeadlineAction("Commissioner report",x.commissioner_report_deadline_at,reason);
      }
      const openIncidents=Number(x.open_incidents||0);
      if(openIncidents)issues.push(openIncidents+" incident(s) require follow-up");
      const overdueActions=actions.filter(a=>a.overdue).length;
      const dueSoonActions=actions.filter(a=>!a.overdue&&a.dueSoon).length;
      let status="ready";
      if(future){
        status=preMatchReady?"ready":(overdueActions||!hasVenue||!hasReferee||!hasCommissioner||(hasReferee&&!refereeAccreditationValid)||(hasCommissioner&&!commissionerAccreditationValid)?"attention":"preparation");
      }else{
        status=overdueActions?"overdue":(issues.length?"follow_up":"complete");
      }
      return {...x,future,homeSheetOk,awaySheetOk,refereeAccreditationValid,commissionerAccreditationValid,preMatchReady,issues,actions,openIncidents,overdueActions,dueSoonActions,status};
    });
    const actionItems=rows.flatMap(r=>r.actions.map(a=>({...a,match:r}))).sort((a,b)=>new Date(a.deadline)-new Date(b.deadline));
    const summary={matches:rows.length,upcoming:rows.filter(r=>r.future).length,ready:rows.filter(r=>r.future&&r.preMatchReady).length,
      attention:rows.filter(r=>r.status==="attention"||r.status==="overdue"||r.status==="follow_up").length,
      overdue:actionItems.filter(a=>a.overdue).length,dueSoon:actionItems.filter(a=>!a.overdue&&a.dueSoon).length,
      incidents:rows.reduce((n,r)=>n+r.openIncidents,0),reviews:rows.reduce((n,r)=>n+Number(r.pending_reviews||0),0)};
    const groups=new Map();
    rows.forEach(r=>{
      const key=r.competition_id||"unknown";
      if(!groups.has(key))groups.set(key,{id:key,name:r.competition_name||"Competition",matches:0,ready:0,overdue:0,incidents:0});
      const g=groups.get(key);g.matches++;if(r.future&&r.preMatchReady)g.ready++;g.overdue+=r.overdueActions;g.incidents+=r.openIncidents;
    });
    return {rows,actionItems,summary,groups:[...groups.values()].sort((a,b)=>a.name.localeCompare(b.name))};
  }
  function commandStatusLabel(status) {
    return ({ready:"Ready",attention:"Needs attention",preparation:"In preparation",overdue:"Overdue",follow_up:"Post-match follow-up",complete:"Complete"})[status]||status;
  }
  function renderCommandCentre() {
    const model=buildCommandCentreModel(),s=model.summary;
    const competitions=state.competitions.filter(c=>model.rows.some(r=>r.competition_id===c.id));
    const compOptions=state.competitions.map(c=>'<option value="'+esc(c.id)+'" '+(state.command_competition===c.id?'selected':"")+'>'+esc(c.name)+'</option>').join("");
    const matchRows=model.rows.map(r=>{
      const n=matchNames({home_club_id:r.home_club_id,away_club_id:r.away_club_id,competition_id:r.competition_id});
      const issueText=r.issues.length?r.issues.slice(0,3).map(esc).join("<br>")+(r.issues.length>3?"<br>+"+(r.issues.length-3)+" more":""):"No outstanding checks";
      const sheetText='<strong>Home:</strong> '+statusPill(r.home_team_sheet_status||"missing")+'<br><strong>Away:</strong> '+statusPill(r.away_team_sheet_status||"missing");
      const reportText='Ref: '+esc(r.referee_report_status||"pending")+'<br>Commissioner: '+esc(r.commissioner_report_status||"pending");
      return '<tr><td class="td-strong">'+esc(r.match_number||"—")+'<small class="command-subline">'+esc(r.competition_name||n.competition)+'</small></td>'+
        '<td class="td-strong">'+esc(r.home_club_name||n.home)+' vs '+esc(r.away_club_name||n.away)+'</td><td>'+safeDate(r.kickoff_at)+'</td>'+
        '<td>'+esc(r.venue_name||"Not assigned")+'</td><td><span class="command-state '+esc(r.status)+'">'+esc(commandStatusLabel(r.status))+'</span></td>'+
        '<td>'+sheetText+'</td><td>Referee: '+(r.referee_assigned?"Appointed":"Missing")+' · '+(r.refereeAccreditationValid?"Accreditation valid":"Accreditation issue")+'<br>Commissioner: '+(r.commissioner_assigned?"Appointed":"Missing")+' · '+(r.commissionerAccreditationValid?"Accreditation valid":"Accreditation issue")+'</td>'+
        '<td>'+reportText+'</td><td>'+r.openIncidents+'</td><td>'+issueText+'</td></tr>';
    });
    const compRows=model.groups.map(g=>'<tr><td class="td-strong">'+esc(g.name)+'</td><td>'+g.matches+'</td><td>'+g.ready+'</td><td>'+(g.overdue?'<span class="command-number danger">'+g.overdue+'</span>':"0")+'</td><td>'+g.incidents+'</td></tr>');
    const alertRows=model.actionItems.filter(a=>a.dueSoon||a.overdue).slice(0,30).map(a=>{
      const m=a.match,n=matchNames({home_club_id:m.home_club_id,away_club_id:m.away_club_id,competition_id:m.competition_id});
      return '<tr><td>'+statusPill(a.overdue?"overdue":"due soon")+'</td><td class="td-strong">'+esc(m.home_club_name||n.home)+' vs '+esc(m.away_club_name||n.away)+'</td><td>'+esc(a.type)+'</td><td>'+esc(a.reason)+'</td><td>'+safeDate(a.deadline)+'</td></tr>';
    });
    return '<div class="command-toolbar"><div><strong>Operational window</strong><p class="muted">Last 7 days and the selected upcoming period · times shown in Freetown time.</p></div><div class="command-filters">'+
      '<label>Upcoming horizon<select data-command-filter="days"><option value="7" '+(state.command_days===7?'selected':"")+'>7 days</option><option value="14" '+(state.command_days===14?'selected':"")+'>14 days</option><option value="30" '+(state.command_days===30?'selected':"")+'>30 days</option><option value="90" '+(state.command_days===90?'selected':"")+'>90 days</option></select></label>'+
      '<label>Competition<select data-command-filter="competition"><option value="all" '+(state.command_competition==="all"?'selected':"")+'>All permitted competitions</option>'+compOptions+'</select></label>'+
      '<button class="button light small" data-action="export-command-centre">Export CSV</button></div></div>'+
      '<div class="stats-grid">'+card("Matches in window",s.matches,"Visible match records","⚽")+card("Upcoming fixtures",s.upcoming,"Within selected horizon","◷")+card("Matchday ready",s.ready,"Upcoming matches with all pre-match checks","✓")+card("Needs attention",s.attention,"Matches with incomplete or unresolved actions","!")+card("Overdue actions",s.overdue,"Past configured submission deadlines","⌛")+card("Due within 24 hours",s.dueSoon,"Outstanding submissions nearing deadline","◴")+card("Open incidents",s.incidents,"Disciplinary / operational follow-up","⚑")+card("Pending reviews",s.reviews,"Submitted records awaiting review","▤")+'</div>'+
      '<section class="panel command-panel"><div class="panel-head"><div><h3>Competition performance</h3><p>Readiness, overdue submissions and open incidents by competition.</p></div></div>'+
      table(["Competition","Matches","Ready","Overdue actions","Open incidents"],compRows,"No competition matches fall within this reporting window.")+'</section>'+
      '<section class="table-panel command-panel"><div class="toolbar"><div class="table-head"><div><h3>Match readiness register</h3><p class="muted" style="font-size:10px;margin:4px 0 0">Venue, referee, commissioner, both club team sheets and post-match reports.</p></div></div><div class="table-actions"><button class="button light small" data-page="compliance">Open compliance register</button><button class="button light small" data-page="review">Open review centre</button></div></div>'+
      table(["Match no. / competition","Fixture","Kick-off","Venue","Readiness","Team sheets","Appointments","Reports","Open cases","Outstanding checks"],matchRows,"No matches found for the selected period and competition.")+'</section>'+
      '<section class="table-panel command-panel"><div class="panel-head"><div><h3>Deadline escalation watch</h3><p>Outstanding team sheets and post-match reports that are overdue or due in the next 24 hours. Automated queue checks run independently of this screen.</p></div></div>'+
      table(["Priority","Fixture","Item","Outstanding action","Deadline (Freetown)"],alertRows,"No overdue or next-24-hour submission alerts are currently recorded.")+'</section>'+
      '<p class="command-footnote">This dashboard uses competition and record permissions already assigned to your account. The date window excludes cancelled and abandoned matches; the last 7 days remain visible to track late post-match obligations.</p>';
  }
  function exportCommandCentreCsv() {
    const model=buildCommandCentreModel();
    const data=[["Competition","Match number","Home club","Away club","Kick-off (Freetown)","Venue","Readiness","Home team sheet","Away team sheet","Referee appointed","Commissioner appointed","Referee report","Commissioner report","Open incidents","Pending reviews","Outstanding checks"]];
    model.rows.forEach(r=>data.push([r.competition_name,r.match_number,r.home_club_name,r.away_club_name,new Date(r.kickoff_at).toISOString(),r.venue_name,commandStatusLabel(r.status),r.home_team_sheet_status,r.away_team_sheet_status,r.referee_assigned?"Yes":"No",r.commissioner_assigned?"Yes":"No",r.referee_report_status,r.commissioner_report_status,r.openIncidents,r.pending_reviews,r.issues.join("; ")]));
    const csv=data.map(row=>row.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\r\n");
    const url=URL.createObjectURL(new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8"})),a=document.createElement("a");
    a.href=url;a.download="slfa-matchday-command-centre.csv";a.click();URL.revokeObjectURL(url);toast("Command Centre CSV exported.");
  }


  function renderSLFAAdministration() {
    if(!state.memberships.some(m=>["super_admin","slfa_admin"].includes(m.role)))return empty("Restricted area","This workspace is reserved for SLFA administrators.");
    const superAdmin=hasRole("super_admin");
    const activeMatches=state.matches.filter(m=>!["cancelled","abandoned"].includes(m.status)).length;
    const pendingAccess=state.access_requests.filter(r=>r.status==="pending").length;
    const items=[
      {icon:"◫",title:"Competitions & seasons",desc:"Create competitions and configure playing regulations.",page:"competitions"},
      {icon:"♧",title:"Clubs & venues",desc:"Register clubs, grounds and competition locations.",page:"clubs"},
      {icon:"⚽",title:"Fixtures & officials",desc:"Schedule matches and appoint referees and commissioners.",page:"matches"},
      {icon:"♙",title:"Players & eligibility",desc:"Maintain player registers and disciplinary eligibility.",page:"players"},
      {icon:"▤",title:"Electronic team sheets",desc:"Monitor club line-ups, submissions and corrections.",page:"teamSheets"},
      {icon:"◉",title:"Referee reports",desc:"Monitor official match outcomes and report status.",page:"referee"},
      {icon:"▣",title:"Commissioner reports",desc:"Monitor venue, safety and matchday operations reports.",page:"commissioner"},
      {icon:"⚑",title:"Incidents & discipline",desc:"Track incidents and disciplinary follow-up.",page:"incidents"},
      {icon:"✓",title:"Report review centre",desc:"Approve, return or refer official submissions.",page:"review"},
      {icon:"◈",title:"Matchday command centre",desc:"See readiness, missing submissions and deadlines.",page:"command"}
    ];
    const cards=items.map(x=>'<button class="admin-module" data-page="'+x.page+'"><span class="admin-module-icon">'+x.icon+'</span><span class="admin-module-copy"><strong>'+esc(x.title)+'</strong><small>'+esc(x.desc)+'</small></span><span class="admin-module-arrow">→</span></button>').join("");
    const setupNotice=state.competitions.length===0
      ?'<div class="admin-setup-alert"><strong>Start here — complete the initial SLFA setup</strong><p>Follow this order to prepare the workspace for matchday operations.</p><div class="admin-setup-steps"><button class="button primary small" data-page="competitions">1. Register competitions</button><button class="button light small" data-page="clubs">2. Add clubs and venues</button><button class="button light small" data-page="matches">3. Schedule fixtures</button>'+(superAdmin?'<button class="button light small" data-page="access">4. Invite officials and staff</button>':'<span class="fine-print">Ask the SLFA Super Admin to invite staff and officials.</span>')+'</div></div>'
      :"";
    const accessPanel=superAdmin
      ?'<section class="panel"><div class="panel-head"><div><h3>User and role administration</h3><p>Invite SLFA administrators, competition administrators, club managers, referees and Match Commissioners.</p></div><button class="button primary small" data-page="access">Manage accounts →</button></div><p class="muted">Only the SLFA Super Admin can grant, change or disable operational roles. Koroma Leone Tech developer access remains separate.</p></section>'
      :'<section class="panel"><div class="panel-head"><div><h3>Administrator permissions</h3><p>Your SLFA Administrator account can manage operational records across competitions. User-role administration is reserved for the SLFA Super Admin.</p></div></div><p class="muted">For new user accounts or role changes, contact the designated SLFA Super Admin.</p></section>';
    return '<div class="admin-welcome"><div><p class="eyebrow">SIERRA LEONE FOOTBALL ASSOCIATION</p><h2>SLFA Administration Workspace</h2><p>Manage the football operations recorded in this system from one place.</p></div><span class="admin-role-badge">'+esc(roleNames().join(" · "))+'</span></div>'+
      setupNotice+
      '<div class="stats-grid">'+card("Competitions",state.competitions.length,"Registered competition records","◫")+card("Clubs",state.clubs.length,"Registered clubs","♧")+card("Fixtures",activeMatches,"Active match records","⚽")+card("Access requests",superAdmin?pendingAccess:"Managed by Super Admin",superAdmin?"Awaiting account review":"Role-controlled access","♙")+'</div>'+
      '<section class="panel admin-modules-panel"><div class="panel-head"><div><h3>Competition and match administration</h3><p>Open a specific operational workspace.</p></div></div><div class="admin-module-grid">'+cards+'</div></section>'+
      accessPanel+
      '<div class="admin-secondary-links"><button class="button light small" data-page="compliance">Open compliance register</button><button class="button light small" data-page="audit">Open audit trail</button><button class="button light small" data-page="notifications">Notification centre</button><button class="button light small" data-action="admin-refresh">Refresh records</button></div>';
  }

  function renderDashboard() {
    const upcoming=state.matches.filter(m=>new Date(m.kickoff_at)>=new Date()&&!["cancelled","completed"].includes(m.status));
    const pending=[...state.referee_reports,...state.match_commissioner_reports].filter(r=>r.status==="submitted").length;
    const submittedSheets=state.team_sheets.filter(s=>["submitted","locked"].includes(s.status)).length;
    const recent=state.matches.filter(m=>new Date(m.kickoff_at)>=new Date()&&!["cancelled","completed"].includes(m.status)).slice(0,6);
    const links=[["⚽","Matches","View fixtures and appointments","matches"],["▤","Electronic team sheets","Prepare club team selections","teamSheets"],["◉","Referee reports","Submit official match reports","referee"],["▣","Commissioner reports","Record match operations","commissioner"],["⚑","Match incidents","Record disciplinary or safety matters","incidents"],["✓","Review centre","Review reports and decisions","review"]];
    const roleLabel=roleNames().join(" · ")||"Member";
    const attention=typeof getComplianceAlerts==="function"?getComplianceAlerts().length:0;
    const roleHint=hasRole("referee")?"Your workspace focuses on fixtures assigned to you, match events and referee reports.":hasRole("match_commissioner")?"Your workspace focuses on appointed fixtures, matchday checks and commissioner reports.":hasRole("club_manager")?"Your workspace focuses on your club, registered players and electronic team-sheet submissions.":hasRole("super_admin")?"Manage SLFA operations, staff access, match readiness and report reviews.":hasRole("slfa_admin")?"Monitor competitions, fixtures, submissions and matchday compliance.":hasRole("competition_admin")?"Monitor your assigned competition, fixture readiness and outstanding submissions.":"Review authorised match records and operational status.";
    const visibleLinks=links.filter(x=>navItems.find(n=>n[0]===x[3])?.[3].some(r=>state.memberships.some(m=>m.role===r))).slice(0,6);
    return '<section class="dashboard-welcome"><div><p class="eyebrow">YOUR MATCH OPERATIONS WORKSPACE</p><h2>Operational overview</h2><p>'+esc(roleHint)+'</p><div class="dashboard-role-line"><span class="dashboard-role-dot"></span>'+esc(roleLabel)+' <span>·</span> All times shown in Freetown time</div></div><div class="dashboard-welcome-mark">SLFA<span>OFFICIAL</span></div></section>'+
      '<div class="stats-grid">'+card("Visible matches",state.matches.length,"Records accessible to your role","⚽")+card("Active competitions",state.competitions.filter(c=>c.is_active).length,"Registered competitions","◫")+card("Upcoming fixtures",upcoming.length,"Not cancelled or completed","◷")+card("Submitted reports",pending,"Awaiting administrative review","▤")+card("Items needing attention",attention,"Outstanding matchday deadlines","!")+'</div>'+
      '<div class="dashboard-grid"><section class="panel"><div class="panel-head"><div><h3>Upcoming fixtures</h3><p>Schedule visible to your role</p></div><button class="link-button" data-page="matches">View all →</button></div>'+(recent.length?'<div class="match-list">'+recent.map(m=>matchRow(m)).join("")+'</div>':empty("No fixtures have been entered","Verified match records will appear here after an administrator creates them."))+'</section>'+
      '<section class="panel"><div class="panel-head"><div><h3>Quick actions</h3><p>Open the workflows available to your account</p></div></div><div class="quick-grid">'+visibleLinks.map(x=>'<button class="quick-card" data-page="'+x[3]+'"><span>'+x[0]+'</span><strong>'+x[1]+'</strong><small>'+x[2]+'</small></button>').join("")+'</div></section></div>'+
      '<div class="grid-two dashboard-lower"><section class="panel"><div class="panel-head"><div><h3>Team sheet status</h3><p>Latest submissions</p></div><strong>'+submittedSheets+'</strong></div>'+statusSummary(state.team_sheets)+'</section><section class="panel"><div class="panel-head"><div><h3>Your access</h3><p>Active operational permissions</p></div></div><div class="dashboard-access-roles">'+state.memberships.map(m=>'<span class="status accepted">'+esc(roleNamesFor(m.role))+'</span>').join(" ")+'</div><p class="muted dashboard-access-note">Your access is restricted by role and assigned competition or club scope. Contact the SLFA Super Admin for operational access changes.</p></section></div>';
  }
  function statusSummary(rows) {
    if (!rows.length) return empty("No submissions yet","Team sheets will appear after clubs submit official selections.");
    const counts={}; rows.forEach(r=>counts[r.status]=(counts[r.status]||0)+1);
    return '<div style="display:flex;gap:8px;flex-wrap:wrap">'+Object.entries(counts).map(([k,v])=>'<div style="background:#f4f7f9;border-radius:9px;padding:10px 12px"><strong>'+v+'</strong><div style="font-size:9px;color:#8190a0;margin-top:4px">'+esc(k.replaceAll("_"," "))+'</div></div>').join("")+'</div>';
  }
  function renderMatches() {
    const rows=state.matches.map(m=>{
      const n=matchNames(m);
      const officials=state.match_officials.filter(o=>o.match_id===m.id).map(o=>{const required=accreditationRoleForAppointment(o.official_role);const ok=!required||validOfficialAccreditation(o.official_user_id,o.official_role,m.competition_id);return esc(o.full_name)+" · "+esc(roleNamesFor(o.official_role))+(required?' <small class="accreditation-inline '+(ok?'valid':'invalid')+'">'+(ok?'Accreditation valid':'Accreditation missing / expired')+'</small>':"");}).join("<br>")||"—";
      const home=byId(state.clubs,m.home_club_id),away=byId(state.clubs,m.away_club_id);
      return '<tr><td class="td-strong">'+esc(m.match_number||"—")+'</td><td>'+esc(n.competition)+'</td><td><div class="fixture-clubs">'+clubCrestMarkup(home,30)+'<strong>'+esc(n.home)+'</strong><span>vs</span>'+clubCrestMarkup(away,30)+'<strong>'+esc(n.away)+'</strong></div></td><td>'+safeDate(m.kickoff_at)+'</td><td>'+statusPill(m.status)+'</td><td>'+(m.home_score??"—")+' : '+(m.away_score??"—")+'</td><td>'+officials+'</td></tr>';
    });
    return '<section class="table-panel"><div class="toolbar"><div class="table-head"><div><h3>Match schedule</h3><p class="muted" style="font-size:10px;margin:4px 0 0">'+state.matches.length+' accessible matches</p></div></div>'+(isAdmin()?'<div class="table-actions"><button class="button light small" data-action="new-venue">＋ Venue</button><button class="button light small" data-action="new-appointment">＋ Appoint official</button><button class="button primary small" data-action="new-match">＋ Add match</button></div>':"")+'</div>'+table(["Match no.","Competition","Fixture","Kick-off","Status","Score","Appointed officials"],rows,"No match records are available to this account.")+'</section>';
  }
  function renderCompetitions() {
    const rows=state.competitions.map(c=>'<tr><td class="td-strong">'+esc(c.name)+'</td><td>'+esc(c.competition_type)+'</td><td>'+esc(c.season_label||"—")+'</td><td>'+Number(c.max_named_substitutes??12)+' named</td><td>'+Number(c.max_substitutions??5)+' used · '+Number(c.substitution_opportunities??3)+' opportunities</td><td>'+statusPill(c.is_active?"active":"inactive")+'</td><td>'+(hasRole("super_admin")?'<button class="button light small" data-action="edit-competition" data-id="'+esc(c.id)+'">Edit rules</button>':"")+'</td></tr>');
    return '<section class="table-panel"><div class="toolbar"><div class="table-head"><div><h3>Competitions & match regulations</h3><p class="muted" style="font-size:10px;margin:4px 0 0">Competition-specific squad and substitution settings</p></div></div>'+(hasRole("super_admin")||hasRole("slfa_admin")?'<button class="button primary small" data-action="new-competition">＋ Add competition</button>':"")+'</div>'+table(["Competition","Type","Season","Named substitutes","Substitutions","Status","Settings"],rows,"No competitions have been registered.")+'</section>';
  }
  function clubCrestUrl(club) {
    if(!club?.crest_path)return "";
    return db.storage.from("slfa-club-crests").getPublicUrl(club.crest_path).data?.publicUrl||"";
  }
  function clubCrestMarkup(club,size=34) {
    const url=clubCrestUrl(club);
    return url?'<img class="club-crest" style="width:'+size+'px;height:'+size+'px" src="'+esc(url)+'" alt="'+esc(club?.name||"Club")+' crest" loading="lazy">':'<span class="club-crest-placeholder" style="width:'+size+'px;height:'+size+'px">'+esc((club?.short_name||club?.name||"CL").slice(0,2).toUpperCase())+'</span>';
  }
  function canManageClubCrest(club) {
    return isAdmin() || state.memberships.some(m=>m.role==="club_manager"&&m.club_id===club.id);
  }
  function renderClubs() {
    const rows=state.clubs.map(c=>'<tr><td><div class="club-cell">'+clubCrestMarkup(c,38)+'<strong>'+esc(c.name)+'</strong></div></td><td>'+esc(byId(state.competitions,c.competition_id)?.name||"—")+'</td><td>'+esc(c.short_name||"—")+'</td><td>'+esc(c.contact_email||"—")+'</td><td>'+statusPill(c.is_active?"active":"inactive")+'</td><td>'+(canManageClubCrest(c)?'<button class="button light small" data-action="upload-club-crest" data-id="'+c.id+'">'+(c.crest_path?"Replace crest":"Upload crest")+'</button>':(c.crest_path?"Crest registered":"Crest missing"))+'</td></tr>');
    return '<section class="table-panel"><div class="toolbar"><div class="table-head"><div><h3>Club directory</h3><p class="muted" style="font-size:10px;margin:4px 0 0">Every registered team should have an official club crest. Upload PNG, JPG or WebP (maximum 2 MB).</p></div></div>'+(isAdmin()?'<button class="button primary small" data-action="new-club">＋ Add club</button>':"")+'</div>'+table(["Club & crest","Competition","Short name","Contact","Status","Crest"],rows,"No clubs are visible for this account.")+'</section>';
  }
  function renderOfficialAccreditation() {
    const todayIso=new Date().toISOString().slice(0,10);
    const rows=state.official_accreditations.map(a=>{
      const expired=a.expires_on<todayIso;
      const status=expired?"expired":a.status;
      const evidence=a.document_path?'<button class="button light small" data-action="view-accreditation-document" data-id="'+a.id+'">View document</button>':"Not attached";
      const review=isAdmin()?'<button class="button light small" data-action="review-accreditation" data-id="'+a.id+'">Review</button>':"—";
      return '<tr><td class="td-strong">'+esc(a.official_name)+'</td><td>'+esc(roleNamesFor(a.official_role))+'</td><td>'+esc(a.accreditation_number)+'</td><td>'+esc(a.issuing_authority)+'</td><td>'+dateOnly(a.expires_on)+'</td><td>'+statusPill(status)+'</td><td>'+evidence+'</td><td>'+review+'</td></tr>';
    });
    const canSubmit=hasRole("referee")||hasRole("match_commissioner");
    const verified=state.official_accreditations.filter(a=>a.status==="verified"&&a.expires_on>=todayIso).length;
    const expired=state.official_accreditations.filter(a=>a.expires_on<todayIso).length;
    return '<div class="stats-grid">'+card("Accreditation records",state.official_accreditations.length,"Visible to your account","▣")+card("Currently verified",verified,"Approved and not expired","✓")+card("Expired",expired,"Requires renewal or review","!")+'</div><section class="table-panel"><div class="toolbar"><div class="table-head"><div><h3>Official accreditation register</h3><p class="muted" style="font-size:10px;margin:4px 0 0">Accreditation status is not considered valid after its expiry date, even if previously verified.</p></div></div>'+(canSubmit?'<button class="button primary small" data-action="new-accreditation">＋ Submit accreditation</button>':"")+'</div>'+table(["Official","Role","Accreditation no.","Issuing authority","Expires","Status","Evidence","Action"],rows,"No accreditation records are available. Officials must submit their credentials for verification.")+'</section>';
  }
  function newAccreditation() {
    const roles=[];
    if(hasRole("referee"))roles.push(["referee","Referee"],["assistant_referee","Assistant Referee"],["fourth_official","Fourth Official"]);
    if(hasRole("match_commissioner"))roles.push(["match_commissioner","Match Commissioner"]);
    const roleOptions=roles.map(([v,l])=>'<option value="'+v+'">'+l+'</option>').join("");
    const membership=state.memberships.find(m=>["referee","match_commissioner"].includes(m.role));
    const body='<div class="form-grid">'+
      field("Official full name","official_name","text",'required maxlength="150" value="'+esc(membership?.display_name||state.user.email||"")+'"')+
      '<div class="field"><label>Official role<select name="official_role" required>'+roleOptions+'</select></label></div>'+
      '<div class="field full"><label>Competition<select name="competition_id" '+(state.memberships.some(m=>["referee","match_commissioner"].includes(m.role)&&!m.competition_id)?"":"required")+'><option value="">'+(state.memberships.some(m=>["referee","match_commissioner"].includes(m.role)&&!m.competition_id)?"Association-wide":"Select your assigned competition")+'</option>'+options((()=>{const memberships=state.memberships.filter(m=>["referee","match_commissioner"].includes(m.role));const global=memberships.some(m=>!m.competition_id);const ids=memberships.map(m=>m.competition_id).filter(Boolean);return global?state.competitions:state.competitions.filter(c=>ids.includes(c.id));})())+'</select></label></div>'+
      field("Accreditation number","accreditation_number","text",'required maxlength="80"')+
      field("Issuing authority","issuing_authority","text",'required maxlength="150" placeholder="e.g. SLFA / CAF / FIFA"')+
      field("Date issued","issued_on","date","")+
      field("Expiry date","expires_on","date","required")+
      '<div class="field full"><label>Accreditation document (PDF, JPG or PNG)<input type="file" name="accreditation_file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" required></label><small>Required evidence · maximum 10 MB. The file is stored privately and only the official and authorised administrators can access it.</small></div></div>';
    openModal("Submit official accreditation","Submit your current referee or match commissioner credentials for SLFA verification.",modalForm("official-accreditation-form",body,"Submit for verification"));
  }
  function reviewAccreditation(id) {
    const a=byId(state.official_accreditations,id);if(!a||!isAdmin())return;
    const body='<input type="hidden" name="accreditation_id" value="'+a.id+'"><div class="form-grid"><div class="field"><label>Decision<select name="status" required><option value="verified">Verify accreditation</option><option value="rejected">Reject / request correction</option></select></label></div><div class="field full"><label>Review notes<textarea name="review_notes" maxlength="1000" required placeholder="Record verification reference or reason for rejection"></textarea></label></div></div>';
    openModal("Review official accreditation",a.official_name+" · "+a.accreditation_number,modalForm("accreditation-review-form",body,"Save decision"));
  }
  async function viewAccreditationDocument(id) {
    const a=byId(state.official_accreditations,id);if(!a?.document_path)return;
    const {data,error}=await db.storage.from("slfa-official-documents").createSignedUrl(a.document_path,600);
    if(error)throw error;
    window.open(data.signedUrl||data.signedURL,"_blank","noopener");
  }
  async function storeClubCrest(clubId,file) {
    if(!file?.size)return;
    if(!["image/png","image/jpeg","image/webp"].includes(file.type))throw new Error("Use a PNG, JPG or WebP image for the club crest.");
    if(file.size>2*1024*1024)throw new Error("Club crest must be 2 MB or smaller.");
    const ext=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg";
    const path=clubId+"/crest-"+Date.now()+"."+ext;
    const {error:uploadError}=await db.storage.from("slfa-club-crests").upload(path,file,{upsert:true,contentType:file.type});
    if(uploadError)throw uploadError;
    const {error:updateError}=await db.from("clubs").update({crest_path:path}).eq("id",clubId);
    if(updateError)throw updateError;
  }
  function uploadClubCrest(clubId) {
    const club=byId(state.clubs,clubId);if(!club||!canManageClubCrest(club))throw new Error("You are not authorised to manage this club crest.");
    const body='<input type="hidden" name="club_id" value="'+club.id+'"><div class="form-grid"><div class="field full"><label>Club crest image<input type="file" name="crest_file" accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp" required></label><small>Square or near-square image recommended. PNG, JPG or WebP; maximum 2 MB.</small></div></div>';
    openModal("Upload club crest",club.name,modalForm("club-crest-form",body,"Save club crest"));
  }
  function renderPlayers() {
    const rows=state.players.map(p=>{
      const suspensions=state.player_suspensions.filter(x=>x.player_id===p.id&&x.status==="active");
      return '<tr><td class="td-strong">'+esc(p.full_name)+'</td><td>'+esc(byId(state.clubs,p.club_id)?.name||"—")+'</td><td>'+esc(p.registration_number||"—")+'</td><td>'+esc(p.shirt_number??"—")+'</td><td>'+esc(p.position||"—")+'</td><td>'+(suspensions.length?statusPill("suspended"):statusPill(p.is_active?"active":"inactive"))+'</td><td>'+(isAdmin()?'<button class="button light small" data-action="new-suspension" data-player="'+p.id+'">Discipline</button>':"—")+(isAdmin()?suspensions.map(x=>' <button class="button light small" data-action="lift-suspension" data-suspension="'+x.id+'">Lift</button>').join(""):"")+'</td></tr>';
    });
    return '<section class="table-panel"><div class="toolbar"><div class="table-head"><div><h3>Player register</h3><p class="muted" style="font-size:10px;margin:4px 0 0">Player eligibility and active disciplinary restrictions</p></div></div>'+(isAdmin()?'<button class="button primary small" data-action="new-player">＋ Add player</button>':"")+'</div>'+table(["Player","Club","Registration no.","Shirt","Position","Eligibility","Actions"],rows,"No player records have been added.")+'</section>';
  }
  function renderTeamSheets() {
    const canAdmin=isAdmin();
    const rows=state.team_sheets.map(sheet=>{
      const match=byId(state.matches,sheet.match_id),names=match?matchNames(match):{};
      const club=byId(state.clubs,sheet.club_id)?.name||"—";
      const deadline=match?new Date(match.kickoff_at).getTime()-Number(byId(state.competitions,match.competition_id)?.team_sheet_deadline_minutes??60)*60000:0;
      const late=sheet.is_late|| (deadline&&new Date(sheet.submitted_at||sheet.created_at).getTime()>deadline);
      const assignedRef=!!match&&(match.referee_user_id===state.user.id||state.match_officials.some(o=>o.match_id===match.id&&o.official_user_id===state.user.id&&["appointed","accepted"].includes(o.appointment_status)&&["referee","main_referee","match_referee"].includes(String(o.official_role||"").toLowerCase())));
      const assignedComm=!!match&&(match.commissioner_user_id===state.user.id||state.match_officials.some(o=>o.match_id===match.id&&o.official_user_id===state.user.id&&["appointed","accepted"].includes(o.appointment_status)&&["match_commissioner","commissioner"].includes(String(o.official_role||"").toLowerCase())));
      const refereeCan=(canAdmin||(hasRole("referee")&&assignedRef))&&["submitted","under_review"].includes(sheet.status);
      const commCan=(canAdmin||(hasRole("match_commissioner")&&assignedComm))&&["submitted","under_review","approved","locked"].includes(sheet.status);
      const refereeState=sheet.referee_verified_at?'<small class="verification-stamp">Referee: '+safeDate(sheet.referee_verified_at)+'</small>':'<small class="muted">Referee verification pending</small>';
      const commState=sheet.commissioner_checked_at?'<small class="verification-stamp">Commissioner: '+safeDate(sheet.commissioner_checked_at)+'</small>':'<small class="muted">Commissioner check pending</small>';
      const actions=['<button class="button light small" data-action="print-team-sheet" data-id="'+sheet.id+'">Print / PDF</button>'];
      if(refereeCan){actions.push('<button class="button primary small" data-action="verify-team-sheet" data-stage="referee" data-decision="verified" data-id="'+sheet.id+'">Verify sheet</button>');actions.push('<button class="button light small" data-action="verify-team-sheet" data-stage="referee" data-decision="return" data-id="'+sheet.id+'">Return</button>');}
      if(commCan){actions.push('<button class="button light small" data-action="verify-team-sheet" data-stage="commissioner" data-decision="verified" data-id="'+sheet.id+'">Confirm compliance</button>');actions.push('<button class="button light small" data-action="verify-team-sheet" data-stage="commissioner" data-decision="return" data-id="'+sheet.id+'">Raise exception</button>');}
      if(sheet.status==="returned_for_correction"&&(canAdmin||sheet.submitted_by===state.user.id))actions.push('<button class="button light small" data-action="edit-returned-sheet" data-id="'+sheet.id+'">Correct / resubmit</button>');
      if(hasRole("super_admin")&&["approved","locked"].includes(sheet.status))actions.push('<button class="button light small" data-action="reopen-team-sheet" data-id="'+sheet.id+'">Reopen</button>');
      const evidence=state.report_attachments.filter(a=>a.match_id===sheet.match_id&&a.report_type==="team_sheet").length;
      return '<tr><td class="td-strong">'+esc(names.home||"Fixture")+' vs '+esc(names.away||"")+'<small class="muted" style="display:block">'+esc(names.competition||"")+'</small></td><td><div class="club-cell">'+clubCrestMarkup(byId(state.clubs,sheet.club_id),28)+'<span>'+esc(club)+(late?' <span class="compliance-late">Late</span>':"")+'</span></div></td><td>'+safeDate(match?.kickoff_at)+'</td><td>'+statusPill(sheet.status)+'</td><td>'+safeDate(sheet.submitted_at||sheet.created_at)+'</td><td>'+refereeState+'<br>'+commState+'</td><td>'+(evidence?'<button class="button light small" data-action="view-evidence" data-match="'+sheet.match_id+'">Evidence ('+evidence+')</button>':"—")+'</td><td><div class="access-actions">'+(actions.join("")||"—")+'</div></td></tr>';
    });
    const canCreate=hasRole("club_manager")||canAdmin;
    const pending=state.team_sheets.filter(x=>["submitted","under_review"].includes(x.status)).length;
    const awaitingCommissioner=state.team_sheets.filter(x=>["approved","locked"].includes(x.status)&&!x.commissioner_checked_at).length;
    const summary='<div class="stats-grid">'+card("Team sheets",state.team_sheets.length,"All visible fixture submissions","▤")+card("Awaiting referee",pending,"Submitted and awaiting verification","◉")+card("Awaiting commissioner",awaitingCommissioner,"Referee-approved sheets awaiting compliance check","✓")+'</div>';
    return summary+'<section class="table-panel"><div class="toolbar"><div class="table-head"><div><h3>Electronic team sheets</h3><p class="muted" style="font-size:10px;margin:4px 0 0">Club submission → referee verification → match commissioner compliance confirmation. All decisions are timestamped and audited.</p></div></div>'+(canCreate?'<button class="button primary small" data-action="new-team-sheet">＋ Prepare team sheet</button>':"")+'</div>'+table(["Fixture","Club","Kick-off","Status","Submitted","Verification record","Evidence","Actions"],rows,"No team sheets have been submitted.")+'</section>'+(canCreate&&!state.players.length?'<div style="margin-top:12px">'+empty("Player register is empty","An administrator must add official player records before team sheets can be completed.")+'</div>':"");
  }
  function printTeamSheet(sheetId) {
    const sheet=byId(state.team_sheets,sheetId);
    if(!sheet)throw new Error("Team sheet not found.");
    const match=byId(state.matches,sheet.match_id),club=byId(state.clubs,sheet.club_id),names=match?matchNames(match):{};
    const lines=state.team_sheet_players.filter(x=>x.team_sheet_id===sheetId);
    const starters=lines.filter(x=>x.selection_type==="starting_xi");
    const substitutes=lines.filter(x=>x.selection_type==="substitute");
    const playerRows=list=>list.map(line=>{const p=byId(state.players,line.player_id);return '<tr><td>'+esc(line.shirt_number??p?.shirt_number??"—")+'</td><td>'+esc(p?.full_name||"Player record unavailable")+'</td><td>'+esc(p?.registration_number||"—")+'</td><td>'+esc(p?.position||"—")+'</td></tr>';}).join("");
    const html='<!doctype html><html><head><meta charset="utf-8"><title>Official Electronic Team Sheet</title><style>body{font:13px Arial,sans-serif;color:#172538;margin:28px}header{border-bottom:5px solid transparent;border-image:linear-gradient(90deg,#1b8a48 33%,#fff 33%,#fff 66%,#1475b8 66%) 1;padding-bottom:14px}h1{font-size:22px;margin:0 0 6px}h2{font-size:15px;margin:22px 0 8px}p{margin:5px 0}.meta{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:16px 0}.meta div{padding:9px;border:1px solid #d8e0e8}.meta strong{display:block;font-size:10px;color:#66768a;text-transform:uppercase;margin-bottom:4px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #cbd5df;padding:8px;text-align:left}th{background:#edf2f6;font-size:10px;text-transform:uppercase}.signatures{display:grid;grid-template-columns:1fr 1fr;gap:32px;margin-top:40px}.signatures div{border-top:1px solid #69798a;padding-top:8px;font-size:11px}.status{padding:8px;background:#eef4f8;margin-top:14px;font-weight:bold}@media print{body{margin:12mm}.no-print{display:none}}</style></head><body><header><h1>SIERRA LEONE FOOTBALL ASSOCIATION</h1><p>OFFICIAL ELECTRONIC TEAM SHEET</p></header><div class="meta"><div><strong>Fixture</strong>'+esc(names.home||"")+" vs "+esc(names.away||"")+'</div><div><strong>Competition</strong>'+esc(names.competition||"—")+'</div><div><strong>Club</strong>'+esc(club?.name||"—")+'</div><div><strong>Kick-off</strong>'+safeDate(match?.kickoff_at)+'</div><div><strong>Captain</strong>'+esc(byId(state.players,sheet.captain_player_id)?.full_name||"—")+'</div><div><strong>Goalkeeper</strong>'+esc(byId(state.players,sheet.goalkeeper_player_id)?.full_name||"—")+'</div></div><h2>Starting XI</h2><table><thead><tr><th>Shirt</th><th>Player</th><th>Registration</th><th>Position</th></tr></thead><tbody>'+playerRows(starters)+'</tbody></table><h2>Substitutes</h2><table><thead><tr><th>Shirt</th><th>Player</th><th>Registration</th><th>Position</th></tr></thead><tbody>'+playerRows(substitutes)+'</tbody></table><h2>Bench staff and team officials</h2><table><thead><tr><th>Official role</th><th>Name</th></tr></thead><tbody><tr><td>Head Coach</td><td>'+esc(sheet.head_coach_name||"—")+'</td></tr><tr><td>Team Manager</td><td>'+esc(sheet.team_manager_name||"—")+'</td></tr><tr><td>Assistant Coach</td><td>'+esc(sheet.assistant_coach_name||"—")+'</td></tr><tr><td>Team Doctor</td><td>'+esc(sheet.team_doctor_name||"—")+'</td></tr><tr><td>Physiotherapist</td><td>'+esc(sheet.physiotherapist_name||"—")+'</td></tr></tbody></table><div class="status">Team sheet status: '+esc(sheet.status.replaceAll("_"," ").toUpperCase())+' · Submitted: '+safeDate(sheet.submitted_at)+'</div><p>Referee verification: '+(sheet.referee_verified_at?safeDate(sheet.referee_verified_at):"Pending")+'</p><p>Match commissioner check: '+(sheet.commissioner_checked_at?safeDate(sheet.commissioner_checked_at):"Pending")+'</p><div class="signatures"><div>Club manager signature / name</div><div>Referee signature / name</div><div>Match commissioner signature / name</div><div>Date and time</div></div><p class="no-print" style="margin-top:28px"><button onclick="window.print()">Print / Save as PDF</button></p></body></html>';
    const popup=window.open("","_blank","width=900,height=700");
    if(!popup)throw new Error("Allow pop-ups for this site to print the team sheet.");
    popup.document.open();popup.document.write(html);popup.document.close();
  }
  async function verifyTeamSheet(sheetId,stage,decision) {
    const sheet=byId(state.team_sheets,sheetId);
    if(!sheet)throw new Error("Team sheet not found. Refresh and try again.");
    const stageName=stage==="referee"?"Referee verification":"Match commissioner compliance";
    const promptText=decision==="return"?"Enter the reason this team sheet is being returned / flagged:":"Optional verification note:";
    const notes=window.prompt(stageName+" — "+promptText,"");
    if(notes===null)return;
    if(decision==="return"&&!notes.trim())throw new Error("A reason is required for a return or compliance exception.");
    if(!window.confirm((decision==="verified"?"Confirm ":"Submit ")+stageName.toLowerCase()+" for this fixture?"))return;
    const {data,error}=await db.rpc("record_team_sheet_verification",{p_team_sheet_id:sheetId,p_stage:stage,p_decision:decision,p_notes:notes.trim()||null});
    if(error)throw error;
    await loadData();
    renderPage("teamSheets");
    toast(stageName+(decision==="verified"?" recorded.":" exception recorded."));
  }

  function assignedMatches(role) {
    return state.matches.filter(m=>role==="referee"?m.referee_user_id===state.user.id:m.commissioner_user_id===state.user.id);
  }
  function renderReferee() {
    const rows=state.referee_reports.map(r=>{
      const m=byId(state.matches,r.match_id),n=m?matchNames(m):{},edit=r.status==="returned"&&(isGlobalAdmin()||r.submitted_by===state.user.id);
      return '<tr><td class="td-strong">'+esc(n.home||"Fixture")+' vs '+esc(n.away||"")+'</td><td>'+safeDate(m?.kickoff_at)+'</td><td>'+(r.full_time_home_score??"—")+' : '+(r.full_time_away_score??"—")+'</td><td>'+statusPill(r.status)+(r.is_late?' <span class="compliance-late">Late</span>':"")+'</td><td>'+safeDate(r.submitted_at||r.created_at)+'</td><td>'+(edit?'<button class="button light small" data-action="edit-referee-report" data-id="'+r.id+'">Correct / resubmit</button>':"—")+'</td></tr>';
    });
    return '<section class="table-panel"><div class="toolbar"><div class="table-head"><div><h3>Referee match reports</h3><p class="muted" style="font-size:10px;margin:4px 0 0">Assigned referee submission, returned corrections and evidence records</p></div></div>'+(hasRole("referee")||isGlobalAdmin()?'<button class="button primary small" data-action="new-referee-report">＋ Submit report</button>':"")+'</div>'+table(["Fixture","Kick-off","Full-time score","Status","Submitted","Action"],rows,"No referee reports are available.")+'</section>';
  }
  function renderCommissioner() {
    const rows=state.match_commissioner_reports.map(r=>{
      const m=byId(state.matches,r.match_id),n=m?matchNames(m):{},edit=r.status==="returned"&&(isGlobalAdmin()||r.submitted_by===state.user.id);
      return '<tr><td class="td-strong">'+esc(n.home||"Fixture")+' vs '+esc(n.away||"")+'</td><td>'+safeDate(m?.kickoff_at)+'</td><td>'+statusPill(r.status)+(r.is_late?' <span class="compliance-late">Late</span>':"")+'</td><td>'+safeDate(r.submitted_at||r.created_at)+'</td><td>'+(edit?'<button class="button light small" data-action="edit-commissioner-report" data-id="'+r.id+'">Correct / resubmit</button>':"—")+'</td></tr>';
    });
    return '<section class="table-panel"><div class="toolbar"><div class="table-head"><div><h3>Match commissioner reports</h3><p class="muted" style="font-size:10px;margin:4px 0 0">Venue, safety, administration and official observations</p></div></div>'+(hasRole("match_commissioner")||isGlobalAdmin()?'<button class="button primary small" data-action="new-commissioner-report">＋ Submit report</button>':"")+'</div>'+table(["Fixture","Kick-off","Status","Submitted","Action"],rows,"No commissioner reports are available.")+'</section>';
  }
  const eventLabels={kickoff:"Kick-off",half_time:"Half-time",second_half:"Second-half",full_time:"Full-time",goal:"Goal",own_goal:"Own goal",penalty_scored:"Penalty scored",penalty_missed:"Penalty missed",yellow_card:"Yellow card",second_yellow:"Second yellow",red_card:"Red card",substitution:"Substitution",injury:"Injury",stoppage:"Stoppage",added_time:"Added time",abandoned:"Match abandoned",postponed:"Match postponed",correction:"Correction"};
  function eventCanRecord(){return isAdmin()||(hasRole("referee")&&state.matches.some(m=>m.referee_user_id===state.user.id||state.match_officials.some(o=>o.match_id===m.id&&o.official_user_id===state.user.id&&["appointed","accepted"].includes(o.appointment_status)&&["referee","main_referee","match_referee"].includes(String(o.official_role||"").toLowerCase()))));}
  function renderMatchEvents(){
    const rows=[...state.match_events].sort((a,b)=>new Date(b.recorded_at)-new Date(a.recorded_at)).map(e=>{
      const m=byId(state.matches,e.match_id),n=m?matchNames(m):{},club=byId(state.clubs,e.club_id)?.name||"—",p=byId(state.players,e.player_id)?.full_name||"",related=byId(state.players,e.related_player_id)?.full_name||"",clock=e.minute==null?"—":String(e.minute)+(e.added_minute?("+"+e.added_minute):"")+"'";
      return '<tr><td>'+safeDate(e.recorded_at)+'</td><td class="td-strong">'+esc(n.home||"Fixture")+' vs '+esc(n.away||"")+'</td><td>'+esc(eventLabels[e.event_type]||e.event_type)+'</td><td>'+esc((e.period||"").replaceAll("_"," "))+' · '+clock+'</td><td>'+esc(club)+'</td><td>'+esc(p)+(related?' → '+esc(related):"")+'</td><td>'+esc(e.description||e.correction_reason||"—")+'</td></tr>';
    });
    return '<section class="table-panel"><div class="toolbar"><div class="table-head"><div><h3>Official match timeline</h3><p class="muted" style="font-size:10px;margin:4px 0 0">Immutable chronological event register · '+state.match_events.length+' records</p></div></div>'+(eventCanRecord()?'<button class="button primary small" data-action="new-match-event">＋ Record event</button>':"")+'</div>'+table(["Recorded","Fixture","Event","Match clock","Club","Player(s)","Details"],rows,"No live match events have been recorded.")+'</section>';
  }
  function newMatchEvent(){
    if(!eventCanRecord())throw new Error("Only match administrators and referees can record live events.");
    const eligibleMatches=isAdmin()?state.matches:state.matches.filter(m=>m.referee_user_id===state.user.id||state.match_officials.some(o=>o.match_id===m.id&&o.official_user_id===state.user.id&&["appointed","accepted"].includes(o.appointment_status)&&["referee","main_referee","match_referee"].includes(String(o.official_role||"").toLowerCase())));
    if(!eligibleMatches.length)throw new Error("No referee-assigned fixtures are available to your account.");
    const matchOpts=eligibleMatches.map(m=>{const n=matchNames(m);return '<option value="'+esc(m.id)+'">'+esc((m.match_number?m.match_number+" · ":"")+n.home+" vs "+n.away)+'</option>';}).join("");
    const clubs=state.clubs.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join("");
    const players=state.players.map(p=>'<option value="'+esc(p.id)+'" data-club="'+esc(p.club_id)+'">'+esc(p.full_name)+(p.shirt_number?' · #'+p.shirt_number:"")+'</option>').join("");
    const types=Object.entries(eventLabels).map(([v,l])=>'<option value="'+v+'">'+l+'</option>').join("");
    const periods=["first_half","half_time","second_half","extra_time_first","extra_time_half_time","extra_time_second","penalties"].map(v=>'<option value="'+v+'">'+v.replaceAll("_"," ")+'</option>').join("");
    const body='<div class="form-grid"><div class="field full"><label>Fixture<select name="match_id" required>'+matchOpts+'</select></label></div><div class="field"><label>Event type<select name="event_type" required>'+types+'</select></label></div><div class="field"><label>Period<select name="period">'+periods+'</select></label></div>'+field("Match minute","minute","number",'min="0" max="150"')+field("Added minute","added_minute","number",'min="0" max="30"')+'<div class="field"><label>Club<select name="club_id"><option value="">Not applicable</option>'+clubs+'</select></label></div><div class="field"><label>Player<select name="player_id"><option value="">Not applicable</option>'+players+'</select></label></div><div class="field"><label>Related player / substitute<select name="related_player_id"><option value="">Not applicable</option>'+players+'</select></label></div><div class="field full"><label>Correction target<select name="corrects_event_id"><option value="">Not applicable</option>'+state.match_events.map(e=>'<option value="'+esc(e.id)+'">'+esc(eventLabels[e.event_type]||e.event_type)+' · '+esc(e.id.slice(0,8))+'</option>').join("")+'</select></label></div>'+field("Correction reason","correction_reason","text",'maxlength="500"')+'<div class="field full"><label>Event details<textarea name="description" rows="3" maxlength="1000"></textarea></label></div></div><p class="muted">Corrections create a new audit entry; existing events cannot be edited or deleted. Database permissions and substitution rules are enforced on save.</p>';
    openModal("Record live match event","Enter the event as confirmed by the match referee.",modalForm("match-event-form",body,"Record event"));
  }
  function renderIncidents() {
    const rows=state.match_incidents.map(r=>{const m=byId(state.matches,r.match_id),n=m?matchNames(m):{};return '<tr><td class="td-strong">'+esc(n.home||"Fixture")+' vs '+esc(n.away||"")+'</td><td>'+esc(r.incident_type.replaceAll("_"," "))+'</td><td>'+esc(r.minute??"—")+'</td><td>'+esc(r.severity)+'</td><td>'+statusPill(r.disciplinary_status)+'</td><td>'+esc(r.description)+'</td></tr>';});
    const allowed=hasRole("referee")||hasRole("match_commissioner")||isAdmin();
    return '<section class="table-panel"><div class="toolbar"><div class="table-head"><div><h3>Incident register</h3><p class="muted" style="font-size:10px;margin:4px 0 0">Incidents are tied to a match and submitting official</p></div></div>'+(allowed?'<button class="button primary small" data-action="new-incident">＋ Log incident</button>':"")+'</div>'+table(["Fixture","Type","Minute","Severity","Status","Description"],rows,"No incidents have been logged.")+'</section>';
  }

  const offlineDraftFormIds=["team-sheet-form","referee-form","commissioner-form"];
  const offlineDraftLabels={"team-sheet-form":"Electronic team sheet","referee-form":"Referee match report","commissioner-form":"Match Commissioner report"};
  function openOfflineDraftDb(){
    return new Promise((resolve,reject)=>{
      if(!("indexedDB" in window)){reject(new Error("This browser does not support local offline drafts."));return;}
      const request=indexedDB.open("slfa-match-operations-drafts",1);
      request.onupgradeneeded=()=>{
        const database=request.result;
        if(!database.objectStoreNames.contains("drafts"))database.createObjectStore("drafts",{keyPath:"id"});
      };
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error||new Error("Could not open local draft storage."));
    });
  }
  function offlineDraftId(){
    return window.crypto?.randomUUID?window.crypto.randomUUID():"draft-"+Date.now()+"-"+Math.random().toString(36).slice(2);
  }
  async function putOfflineDraft(draft){
    const database=await openOfflineDraftDb();
    return new Promise((resolve,reject)=>{
      const transaction=database.transaction("drafts","readwrite");
      transaction.objectStore("drafts").put(draft);
      transaction.oncomplete=()=>{database.close();resolve(draft);};
      transaction.onerror=()=>{const error=transaction.error;database.close();reject(error||new Error("Draft could not be stored on this device."));};
      transaction.onabort=()=>{const error=transaction.error;database.close();reject(error||new Error("Draft storage was cancelled."));};
    });
  }
  async function getOfflineDrafts(){
    const database=await openOfflineDraftDb();
    return new Promise((resolve,reject)=>{
      const transaction=database.transaction("drafts","readonly");
      const request=transaction.objectStore("drafts").getAll();
      request.onsuccess=()=>{
        const rows=(request.result||[]).filter(row=>row.userId===state.user?.id).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
        database.close();resolve(rows);
      };
      request.onerror=()=>{const error=request.error;database.close();reject(error||new Error("Could not read local drafts."));};
    });
  }
  async function getOfflineDraft(id){
    const database=await openOfflineDraftDb();
    return new Promise((resolve,reject)=>{
      const transaction=database.transaction("drafts","readonly");
      const request=transaction.objectStore("drafts").get(id);
      request.onsuccess=()=>{const row=request.result;database.close();resolve(row&&row.userId===state.user?.id?row:null);};
      request.onerror=()=>{const error=request.error;database.close();reject(error||new Error("Could not open this local draft."));};
    });
  }
  async function deleteOfflineDraftRecord(id){
    const database=await openOfflineDraftDb();
    return new Promise((resolve,reject)=>{
      const transaction=database.transaction("drafts","readwrite");
      transaction.objectStore("drafts").delete(id);
      transaction.oncomplete=()=>{database.close();resolve(true);};
      transaction.onerror=()=>{const error=transaction.error;database.close();reject(error||new Error("Could not remove the local draft."));};
    });
  }
  function ensureOfflineDraftIdField(form,id){
    let input=form.querySelector('[name="offline_draft_id"]');
    if(!input){input=document.createElement("input");input.type="hidden";input.name="offline_draft_id";form.appendChild(input);}
    input.value=id;
  }
  async function saveOfflineDraft(form){
    if(!state.user?.id)throw new Error("Sign in before saving a local draft.");
    if(!offlineDraftFormIds.includes(form.id))throw new Error("This form is not supported by offline drafts.");
    const fields={},multiValues={};
    for(const element of Array.from(form.elements)){
      if(!element.name||element.name==="offline_draft_id"||element.type==="file"||element.type==="submit"||element.type==="button")continue;
      if(element.multiple)multiValues[element.name]=Array.from(element.selectedOptions||[]).map(option=>option.value);
      else if(element.type==="checkbox")fields[element.name]=Boolean(element.checked);
      else if(element.type==="radio"){if(element.checked)fields[element.name]=element.value;}
      else fields[element.name]=element.value;
    }
    const existingId=form.querySelector('[name="offline_draft_id"]')?.value;
    const id=existingId||offlineDraftId();
    const existing=existingId?await getOfflineDraft(existingId):null;
    const fileInput=form.querySelector('input[type="file"][name="attachment"]');
    const draft={id,userId:state.user.id,formId:form.id,label:offlineDraftLabels[form.id],fields,multiValues,
      attachmentNotSaved:Boolean(fileInput?.files?.length),createdAt:existing?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()};
    await putOfflineDraft(draft);
    ensureOfflineDraftIdField(form,id);
    state.offline_drafts=await getOfflineDrafts();
    return draft;
  }
  async function refreshOfflineDrafts(){
    state.offline_drafts=await getOfflineDrafts();
    if(state.page==="offline")$("#page-content").innerHTML=renderOfflineDrafts();
  }
  function renderOfflineDrafts(){
    const rows=(state.offline_drafts||[]).map(draft=>{
      const matchId=draft.fields?.match_id,match=matchId?byId(state.matches,matchId):null;
      const fixture=match?matchNames(match).home+" vs "+matchNames(match).away:"Fixture not currently loaded";
      const actions='<button class="button primary small" data-action="resume-offline-draft" data-id="'+esc(draft.id)+'">Resume</button> <button class="button light small" data-action="delete-offline-draft" data-id="'+esc(draft.id)+'">Delete</button>';
      return '<tr><td class="td-strong">'+esc(draft.label)+'</td><td>'+esc(fixture)+'</td><td>'+safeDate(draft.updatedAt)+'</td><td>'+(draft.attachmentNotSaved?'Reattach file when online':'No file saved')+'</td><td>'+actions+'</td></tr>';
    });
    return '<section class="panel"><div class="panel-head"><div><h3>Drafts saved on this device</h3><p>These records are private to this browser profile and your signed-in account. They are not submitted to SLFA, and attachments are not stored locally.</p></div></div><p class="muted">Reconnect to the internet, resume a draft and use the normal submit button. The server will re-check your current role, fixture assignment, competition rules and deadlines.</p><p class="muted"><strong>Device privacy:</strong> local drafts are not encrypted by this application. Use only a personal, screen-locked device. Do not save personal data on a shared or public device.</p></section>'+
      '<section class="table-panel"><div class="table-head"><div><h3>Offline draft queue · '+rows.length+'</h3></div></div>'+table(["Form","Fixture","Last saved","Attachment","Actions"],rows,"No local drafts have been saved for this account.")+'</section>';
  }
  function applyOfflineDraftToForm(form,draft,excluded=[]){
    const skip=new Set(excluded);
    for(const [name,value] of Object.entries(draft.fields||{})){
      if(skip.has(name)||name==="offline_draft_id")continue;
      const element=form.elements.namedItem(name);
      if(!element||typeof element.length==="number"&&element.tagName===undefined)continue;
      if(element.type==="checkbox")element.checked=Boolean(value);
      else element.value=value??"";
    }
    for(const [name,values] of Object.entries(draft.multiValues||{})){
      const element=form.elements.namedItem(name);
      if(element?.multiple){
        const chosen=new Set(values||[]);
        Array.from(element.options).forEach(option=>option.selected=chosen.has(option.value));
      }
    }
    ensureOfflineDraftIdField(form,draft.id);
    if(draft.attachmentNotSaved)toast("This draft did not retain its attachment. Reattach the supporting file before submitting.","error");
  }
  async function resumeOfflineDraft(id){
    const draft=await getOfflineDraft(id);
    if(!draft)throw new Error("This local draft is unavailable or belongs to another account.");
    if(!navigator.onLine){toast("Reconnect before resuming and submitting this draft.","error");return;}
    if(draft.formId==="team-sheet-form")newTeamSheet(null,draft);
    else if(draft.formId==="referee-form")newRefereeReport(null,draft);
    else if(draft.formId==="commissioner-form")newCommissionerReport(null,draft);
    else throw new Error("This draft type is no longer supported.");
  }
  async function deleteOfflineDraft(id){
    const draft=await getOfflineDraft(id);
    if(!draft)return;
    if(!window.confirm("Delete this local draft from this device?"))return;
    await deleteOfflineDraftRecord(id);
    await refreshOfflineDrafts();
    toast("Local draft deleted.");
  }

  function renderReview() {
    const items=[
      ...state.referee_reports.map(r=>({type:"referee",record:r,match:byId(state.matches,r.match_id)})),
      ...state.match_commissioner_reports.map(r=>({type:"commissioner",record:r,match:byId(state.matches,r.match_id)})),
      ...state.team_sheets.map(r=>({type:"team_sheet",record:r,match:byId(state.matches,r.match_id)})),
      ...state.match_incidents.map(r=>({type:"incident",record:r,match:byId(state.matches,r.match_id)}))
    ].sort((a,b)=>new Date(b.record.created_at)-new Date(a.record.created_at));
    const rows=items.map(x=>{
      const n=x.match?matchNames(x.match):{},label=x.type==="team_sheet"?"Team sheet":x.type==="referee"?"Referee report":x.type==="commissioner"?"Commissioner report":"Incident";
      const current=x.type==="incident"?x.record.disciplinary_status:x.record.status;
      const count=state.report_attachments.filter(a=>a.match_id===x.record.match_id).length;
      const canReview=isAdmin()&&((x.type==="incident"&&["open","under_review","referred"].includes(current))||(x.type!=="incident"&&["submitted","under_review"].includes(current)));
      return '<tr><td class="td-strong">'+label+(x.record.is_late?' <span class="compliance-late">Late</span>':"")+'</td><td>'+esc(n.home||"Fixture")+' vs '+esc(n.away||"")+'</td><td>'+safeDate(x.record.created_at)+'</td><td>'+statusPill(current)+'</td><td>'+(count?'<button class="button light small" data-action="view-evidence" data-match="'+x.record.match_id+'">Evidence ('+count+')</button>':"—")+(canReview?' <button class="button light small" data-action="review-record" data-type="'+x.type+'" data-id="'+x.record.id+'" data-match="'+x.record.match_id+'">Review</button>':"")+'</td></tr>';
    });
    return '<section class="table-panel"><div class="table-head"><div><h3>Submission review</h3><p class="muted" style="font-size:10px;margin:4px 0 0">Decision history is recorded separately for traceability.</p></div></div>'+table(["Record type","Fixture","Created","Current status","Evidence / action"],rows,"No reports, team sheets or incidents are awaiting review.")+'</section>';
  }

  function getComplianceAlerts() {
    const now=Date.now(),horizon=24*60*60*1000,alerts=[];
    const submittedSheets=new Set(state.team_sheets.filter(s=>["submitted","under_review","approved","locked"].includes(s.status)).map(s=>s.match_id+"|"+s.club_id));
    for(const m of state.matches.filter(x=>!["cancelled","abandoned"].includes(x.status))) {
      const c=byId(state.competitions,m.competition_id);
      for(const clubId of [m.home_club_id,m.away_club_id]) if(!submittedSheets.has(m.id+"|"+clubId)) {
        const deadline=new Date(new Date(m.kickoff_at).getTime()-Number(c?.team_sheet_deadline_minutes??60)*60000);
        if(deadline.getTime()<=now+horizon) alerts.push({type:"Team sheet",match:m,deadline,reason:"Missing team sheet · "+(byId(state.clubs,clubId)?.name||"club"),overdue:deadline.getTime()<now});
      }
      if(m.referee_user_id&&!state.referee_reports.some(r=>r.match_id===m.id&&["submitted","under_review","reviewed"].includes(r.status))) {
        const deadline=new Date(new Date(m.kickoff_at).getTime()+Number(c?.referee_report_deadline_hours??24)*3600000);
        if(deadline.getTime()<=now+horizon) alerts.push({type:"Referee report",match:m,deadline,reason:"Missing referee report",overdue:deadline.getTime()<now});
      }
      if(m.commissioner_user_id&&!state.match_commissioner_reports.some(r=>r.match_id===m.id&&["submitted","reviewed"].includes(r.status))) {
        const deadline=new Date(new Date(m.kickoff_at).getTime()+Number(c?.commissioner_report_deadline_hours??24)*3600000);
        if(deadline.getTime()<=now+horizon) alerts.push({type:"Commissioner report",match:m,deadline,reason:"Missing commissioner report",overdue:deadline.getTime()<now});
      }
    }
    state.team_sheets.filter(x=>x.is_late).forEach(x=>{const m=byId(state.matches,x.match_id);if(m)alerts.push({type:"Late submission",match:m,deadline:new Date(x.submitted_at||x.created_at),reason:"Team sheet · "+(byId(state.clubs,x.club_id)?.name||"club"),overdue:true});});
    state.referee_reports.filter(x=>x.is_late).forEach(x=>{const m=byId(state.matches,x.match_id);if(m)alerts.push({type:"Late submission",match:m,deadline:new Date(x.submitted_at||x.created_at),reason:"Referee report",overdue:true});});
    state.match_commissioner_reports.filter(x=>x.is_late).forEach(x=>{const m=byId(state.matches,x.match_id);if(m)alerts.push({type:"Late submission",match:m,deadline:new Date(x.submitted_at||x.created_at),reason:"Commissioner report",overdue:true});});
    return alerts.sort((a,b)=>a.deadline-b.deadline);
  }
  function renderCompliance() {
    const alerts=getComplianceAlerts(),overdue=alerts.filter(x=>x.overdue).length;
    const openIncidents=state.match_incidents.filter(x=>["open","under_review","referred"].includes(x.disciplinary_status)).length;
    const pending=[...state.referee_reports,...state.match_commissioner_reports,...state.team_sheets].filter(x=>["submitted","under_review"].includes(x.status)).length;
    const rows=alerts.map(x=>{const n=matchNames(x.match);return '<tr><td>'+statusPill(x.overdue?"overdue":"due soon")+'</td><td class="td-strong">'+esc(n.home||"Fixture")+' vs '+esc(n.away||"")+'</td><td>'+esc(x.type)+'</td><td>'+esc(x.reason)+'</td><td>'+safeDate(x.deadline.toISOString())+'</td></tr>';});
    return '<div class="stats-grid">'+card("Overdue items",overdue,"Submissions beyond configured deadlines","!")+card("Due in next 24 hours",alerts.filter(x=>!x.overdue).length,"Missing submissions approaching deadline","◷")+card("Open incidents",openIncidents,"Disciplinary / operational follow-up required","⚑")+card("Awaiting review",pending,"Submitted match records","✓")+'</div>'+
      '<section class="table-panel"><div class="toolbar"><div class="table-head"><div><h3>Compliance alert register</h3><p class="muted" style="font-size:10px;margin:4px 0 0">Calculated from competition deadlines and records visible to your role.</p></div></div><button class="button primary small" data-action="export-compliance">Export CSV</button></div>'+
      table(["Priority","Fixture","Submission","Missing item","Deadline (Freetown)"],rows,"No missing submissions are due in the next 24 hours.")+'</section>'+
      '<div class="compliance-note">Alerts are displayed in-app. Email, SMS and push notifications are not configured in this release.</div>';
  }
  function exportComplianceCsv() {
    const rows=[["Priority","Fixture","Submission","Missing item","Deadline"]];
    getComplianceAlerts().forEach(x=>{const n=matchNames(x.match);rows.push([x.overdue?"OVERDUE":"DUE SOON",n.home+" vs "+n.away,x.type,x.reason,x.deadline.toISOString()]);});
    const csv=rows.map(row=>row.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\r\n");
    const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"})),a=document.createElement("a");
    a.href=url;a.download="slfa-matchday-compliance.csv";a.click();URL.revokeObjectURL(url);toast("Compliance CSV exported.");
  }
  async function viewEvidence(matchId) {
    const items=state.report_attachments.filter(a=>a.match_id===matchId);
    if(!items.length){toast("No evidence files are attached to this match.");return;}
    const links=[];
    for(const item of items) {
      const {data,error}=await db.storage.from("slfa-match-reports").createSignedUrl(item.storage_path,600);
      if(error){links.push('<li>'+esc(item.file_name)+' · Access unavailable</li>');continue;}
      const href=data?.signedUrl||data?.signedURL||"#";
      links.push('<li><strong>'+esc(item.file_name)+'</strong> · '+esc(item.report_type)+' · '+safeDate(item.created_at)+' · <a href="'+esc(href)+'" target="_blank" rel="noopener noreferrer">Open (10 min link)</a></li>');
    }
    openModal("Match evidence","Private evidence links expire after ten minutes.",'<ul class="evidence-list">'+links.join("")+'</ul><div class="form-actions"><button class="button light" type="button" data-action="close-modal">Close</button></div>');
  }
  function newSuspension(playerId) {
    if(!isAdmin()){toast("Only SLFA or competition administrators can manage suspensions.","error");return;}
    const player=byId(state.players,playerId),club=player?byId(state.clubs,player.club_id):null;if(!player||!club)return;
    openModal("Register player suspension","The player will be blocked from match team sheets for the date range.",modalForm("suspension-form",
      '<input type="hidden" name="player_id" value="'+player.id+'"><input type="hidden" name="competition_id" value="'+club.competition_id+'"><div class="form-grid"><div class="field full"><label>Player<input value="'+esc(player.full_name)+'" disabled></label></div>'+
      field("Starts on","starts_on","date",'required value="'+new Date().toISOString().slice(0,10)+'"')+field("Ends on (optional)","ends_on","date","")+
      '<div class="field full"><label>Decision / reason<textarea name="reason" maxlength="2000" minlength="3" required></textarea></label></div></div>'));
  }
  async function setSuspensionStatus(id,status) {
    if(!isAdmin())throw new Error("Only administrators may change a suspension.");
    const {error}=await db.from("player_suspensions").update({status}).eq("id",id);if(error)throw error;
    await loadData();renderPage(state.page);toast("Suspension status updated.");
  }

  function reopenTeamSheet(sheetId) {
    if(!hasRole("super_admin")){toast("Only the SLFA Super Admin can reopen an approved team sheet.","error");return;}
    const sheet=byId(state.team_sheets,sheetId);
    if(!sheet||!["approved","locked"].includes(sheet.status)){toast("Only approved or locked team sheets can be reopened.","error");return;}
    openModal("Reopen approved team sheet","This action is audited. Provide the reason for the correction before the sheet is unlocked.",modalForm("reopen-sheet-form",
      '<input type="hidden" name="team_sheet_id" value="'+sheet.id+'"><div class="field full"><label>Amendment reason<textarea name="amendment_reason" maxlength="1000" minlength="5" required placeholder="State the reason and supporting reference for reopening this official record."></textarea></label></div>'));
  }
  
  function renderAudit() {
    const rows=state.audit_logs.map(a=>'<tr><td>'+safeDate(a.occurred_at)+'</td><td class="td-strong">'+esc(a.action)+'</td><td>'+esc(a.entity_table)+'</td><td>'+esc(a.entity_id||"—")+'</td><td>'+esc(a.actor_user_id||"System")+'</td></tr>');
    return '<section class="table-panel"><div class="table-head"><div><h3>Audit events</h3><p class="muted" style="font-size:10px;margin:4px 0 0">Records are produced by database audit triggers on tracked entities</p></div></div>'+table(["Time (Freetown)","Action","Entity","Record ID","Actor UID"],rows,"No audit events are visible yet.")+'</section>';
  }

  function openSystemControl(nextState) {
    if(!hasRole("developer")){toast("Developer access is required.","error");return;}
    const label=nextState==="active"?"Reactivate the system":nextState==="frozen"?"Freeze the system":"Suspend the system";
    const detail=nextState==="active"?"Restore normal access and submissions.":nextState==="frozen"?"Keep the application available in read-only mode. All operational writes will be rejected by the database.":"Place all operational users into maintenance mode. Only the Developer Console remains available.";
    openModal(label,detail,modalForm("system-control-form",
      '<input type="hidden" name="operating_state" value="'+nextState+'"><div class="field full"><label>Reason / maintenance notice<textarea name="maintenance_message" maxlength="1000" minlength="5" required placeholder="Explain why this system state is being changed and what users should expect."></textarea></label></div>'+
      '<div class="form-actions"><button class="button light" type="button" data-action="close-modal">Cancel</button><button class="button primary" type="submit">'+label+'</button></div>'));
  }
  function openReleaseForm() {
    if(!hasRole("developer"))return;
    openModal("Prepare system upgrade","Record the release version and scope. Deploy the latest code through GitHub Actions, then mark the release deployed after the workflow succeeds.",modalForm("system-release-form",
      '<div class="form-grid">'+field("Version (semantic, e.g. 1.1.0)","version","text",'required pattern="[0-9]+\\.[0-9]+\\.[0-9]+" placeholder="1.1.0"')+
      field("Release title","title","text",'required maxlength="160" placeholder="Developer control plane and notifications"')+
      '<div class="field full"><label>Release notes<textarea name="release_notes" maxlength="5000" required placeholder="List the modules, controls, security changes and database migration included."></textarea></label></div>'+
      field("Git commit SHA (optional)","commit_sha","text",'maxlength="64" placeholder="GitHub commit SHA"')+'</div>'));
  }
  function openProviderSettings() {
    if(!hasRole("developer"))return;
    openModal("Notification and deployment providers","Enter provider credentials. Values are sent over HTTPS and stored in Supabase Vault. Existing values are never displayed; leave a field blank to keep its saved value.",modalForm("provider-secrets-form",
      '<div class="form-grid">'+
      '<div class="field full"><strong>Email alerts · Resend</strong><small>Use a Resend API key and sender address on a verified domain. Account invitations/password resets use separate Supabase Auth SMTP settings: <a href="https://supabase.com/dashboard/project/ecjserfriprkmzediqtx/auth/smtp" target="_blank" rel="noopener noreferrer">open Auth SMTP</a>.</small></div>'+
      field("Resend API key","RESEND_API_KEY","password",'autocomplete="new-password" placeholder="re_..."')+
      field("Verified sender address","RESEND_FROM_EMAIL","text",'placeholder="SLFA Match Operations <alerts@yourdomain.com>"')+
      '<div class="field full"><strong>SMS alerts · Twilio</strong><small>Enter your Twilio Account SID and Auth Token. A sender number is already saved in Vault; leave that field blank to keep it.</small></div>'+
      field("Account SID","TWILIO_ACCOUNT_SID","text",'placeholder="AC..."')+
      field("Auth token","TWILIO_AUTH_TOKEN","password",'autocomplete="new-password" placeholder="Twilio auth token"')+
      field("Twilio sender number","TWILIO_FROM_NUMBER","text",'placeholder="+1..."')+
      '<div class="field full"><strong>Browser push · VAPID</strong><small>Generate a VAPID public/private key pair. The private key is stored encrypted and never returned to the browser.</small></div>'+
      field("VAPID public key","VAPID_PUBLIC_KEY","text",'placeholder="B..."')+
      field("VAPID private key","VAPID_PRIVATE_KEY","password",'autocomplete="new-password" placeholder="VAPID private key"')+
      field("VAPID subject","VAPID_SUBJECT","text",'placeholder="mailto:admin@yourdomain.com"')+
      '<div class="field full"><strong>GitHub in-app deployment trigger · optional</strong><small>Only required to trigger a workflow from inside this console. GitHub Pages already deploys automatically after pushes to main. Without this token, use GitHub Actions below.</small></div>'+
      '<div class="field full"><label>Optional GitHub fine-grained token<input name="GITHUB_DEPLOY_TOKEN" type="password" autocomplete="new-password" placeholder="github_pat_..."></label></div>'+
      '</div>'));
  }
  async function generateBrowserPushKeys() {
    if(!hasRole("developer"))throw new Error("Developer access required.");
    const {data,error}=await db.functions.invoke("slfa-notification-dispatch",{body:{action:"generate-vapid",subject:"mailto:koromaalhajiabu0@gmail.com"}});
    if(error)throw error;
    if(!data?.ok)throw new Error(data?.error||"VAPID keys could not be generated.");
    await refreshProviderStatus();
    toast("Browser push keys generated and stored securely. Users can now enable push on their devices.");
  }
  async function retryFailedNotifications() {
    if(!hasRole("developer"))throw new Error("Developer access required.");
    const {data,error}=await db.functions.invoke("slfa-notification-dispatch",{body:{action:"retry-failed"}});
    if(error)throw error;
    if(!data?.ok)throw new Error(data?.error||"Failed notifications could not be retried.");
    toast("Retry completed for "+Number(data.reset||0)+" failed notification(s).");
    await loadData();renderPage("developer");
  }

  function openSLFAInvitation() {
    const developer=hasRole("developer"),superAdmin=hasRole("super_admin");
    if(!developer&&!superAdmin){toast("Only the developer can invite the first Super Admin. After setup, the Super Admin manages user invitations.","error");return;}
    const activeSuperAdmins=(state.all_memberships||[]).filter(m=>m.is_active&&m.role==="super_admin");
    if(developer&&activeSuperAdmins.length){toast("The first Super Admin has already been created. Further invitations are managed by the SLFA Super Admin.","error");return;}
    const roleField=developer
      ?'<input type="hidden" name="role" value="super_admin"><div class="invite-role-summary"><span>Access role</span><strong>SLFA Super Admin</strong><small>Global administration across the SLFA workspace</small></div>'
      :'<div class="field full"><label>Access role<select name="role" required><option value="slfa_admin">SLFA Administrator</option><option value="super_admin">SLFA Super Admin</option><option value="competition_admin">Competition Administrator</option><option value="club_manager">Club Manager</option><option value="referee">Referee</option><option value="match_commissioner">Match Commissioner</option><option value="read_only_auditor">Read-only Auditor</option></select></label></div>';
    const scopeFields=developer?"":
      '<div class="field"><label>Competition scope<select name="competition_id"><option value="">Global / not applicable</option>'+options(state.competitions)+'</select></label></div>'+
      '<div class="field"><label>Club scope<select name="club_id"><option value="">Not applicable</option>'+options(state.clubs)+'</select></label></div>';
    const body='<div class="form-grid">'+
      field("Full name","display_name","text",'required maxlength="150" autocomplete="name" placeholder="Administrator full name"')+
      field("Official email address","email","email",'required maxlength="254" autocomplete="email" placeholder="Official email address"')+
      roleField+scopeFields+
      '<div class="field full"><p class="invite-security-note">'+(developer?"The recipient receives a secure invitation to this SLFA application. They create their own password; you never set or see it. After setup, the Super Admin opens the SLFA Administration workspace.":"The recipient receives a secure invitation and creates their own password. Assign only the role and scope required for their duties.")+'</p></div>'+
      '</div>';
    openModal(developer?"Invite the first SLFA Super Admin":"Invite SLFA user",developer?"Enter the first administrator’s name and official email. This creates the SLFA’s initial management account.":"Invite a staff member and assign the correct SLFA role.",modalForm("admin-invite-form",body,developer?"Send Super Admin invitation":"Send invitation"));
  }

  function openInvitePasswordSetup() {
    const body='<div class="form-grid">'+field("Create password","password","password",'required minlength="12" maxlength="128" autocomplete="new-password" placeholder="At least 12 characters"')+field("Confirm password","confirm_password","password",'required minlength="12" maxlength="128" autocomplete="new-password" placeholder="Enter the same password again"')+'<div class="field full"><p class="invite-security-note">Your invitation has been verified. Create a private password for future sign-ins. Do not share it with the SLFA or Koroma Leone Tech.</p></div></div>';
    openModal("Complete your SLFA account","Set your password before continuing to the SLFA administration workspace.",modalForm("invite-password-form",body,"Save password"));
  }

  function newNotificationPreferences() {
    const p=state.notification_preferences||{email_enabled:true,sms_enabled:false,push_enabled:false,phone_e164:""};
    openModal("Notification preferences","Email is enabled by default. SMS requires an international-format phone number. Browser push must be enabled separately on each device.",modalForm("notification-preferences-form",
      '<div class="form-grid">'+
      '<div class="field full"><label><input type="checkbox" name="email_enabled" '+(p.email_enabled?'checked':"")+'> Email alerts</label></div>'+
      '<div class="field full"><label><input type="checkbox" name="sms_enabled" '+(p.sms_enabled?'checked':"")+'> SMS alerts</label></div>'+
      '<div class="field full"><label>Mobile number in E.164 format<input name="phone_e164" type="tel" value="'+esc(p.phone_e164||"")+'" placeholder="+232XXXXXXXX"></label><small>Include the country code, for example +232.</small></div>'+
      '<div class="field full"><label><input type="checkbox" name="push_enabled" '+(p.push_enabled?'checked':"")+'> Browser push alerts (enable a device below)</label></div>'+
      '</div>'));
  }
  async function enableBrowserPush() {
    if(!("serviceWorker" in navigator)||!("PushManager" in window)||!("Notification" in window)){toast("This browser does not support web push notifications.","error");return;}
    const permission=await Notification.requestPermission();
    if(permission!=="granted"){toast("Browser notification permission was not granted.","error");return;}
    const {data,error}=await db.functions.invoke("slfa-notification-dispatch",{body:{action:"public-key"}});
    if(error||!data?.publicKey){toast(errorMessage(error||data?.error||"Push provider is not configured."),"error");return;}
    const registration=await navigator.serviceWorker.register("./sw.js");
    const existing=await registration.pushManager.getSubscription();
    const subscription=existing||await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:urlBase64ToUint8Array(data.publicKey)});
    const json=subscription.toJSON(),keys=json.keys||{};
    const {error:saveError}=await db.from("notification_push_subscriptions").upsert({user_id:state.user.id,endpoint:json.endpoint,p256dh:keys.p256dh,auth_key:keys.auth},{onConflict:"endpoint"});
    if(saveError)throw saveError;
    const p=state.notification_preferences||{email_enabled:true,sms_enabled:false,phone_e164:null};
    const {error:prefError}=await db.from("user_notification_preferences").upsert({user_id:state.user.id,email_enabled:p.email_enabled,sms_enabled:p.sms_enabled,phone_e164:p.phone_e164||null,push_enabled:true,updated_at:new Date().toISOString()},{onConflict:"user_id"});
    if(prefError)throw prefError;
    state.notification_preferences={...p,push_enabled:true};
    toast("Browser push notifications are enabled on this device.");
    await loadData();renderPage("notifications");
  }
  function urlBase64ToUint8Array(base64String) {
    const padding="=".repeat((4-base64String.length%4)%4);
    const base64=(base64String+padding).replace(/-/g,"+").replace(/_/g,"/");
    const raw=atob(base64);
    return Uint8Array.from([...raw].map(c=>c.charCodeAt(0)));
  }
  async function launchDeployment() {
    if(!hasRole("developer"))throw new Error("Developer access required.");
    const {data,error}=await db.functions.invoke("slfa-notification-dispatch",{body:{action:"deploy"}});
    if(error)throw error;
    if(!data?.ok)throw new Error(data?.error||"GitHub deployment could not be started.");
    recordActivity("deployment_requested","developer",{workflow:"pages.yml"});
    toast("GitHub Pages deployment has been queued. Check the deployment workflow for its result.");
    window.open("https://github.com/koromaalhajiabu/slfa-match-operations/actions","_blank","noopener,noreferrer");
  }
  async function testNotificationProviders() {
    const {data,error}=await db.functions.invoke("slfa-notification-dispatch",{body:{action:"test"}});
    if(error)throw error;
    if(!data?.ok)throw new Error(data?.error||"Test notification failed.");
    toast("Test notification processed. Check each channel's delivery status in Notifications.");
    await loadData();renderPage("developer");
  }
  async function dispatchNotifications() {
    const result=await kickNotificationDispatcher();
    toast("Notification dispatch checked. "+Number(result?.processed||0)+" queued item(s) processed.");
    await loadData();renderPage("developer");
  }
  async function loadMoreDeveloperEvents() {
    const [audit,activity]=await Promise.all([
      db.from("audit_logs").select("*").order("occurred_at",{ascending:false}).range(state.audit_offset,state.audit_offset+249),
      db.from("system_activity_logs").select("*").order("occurred_at",{ascending:false}).range(state.activity_offset,state.activity_offset+249)
    ]);
    if(audit.error)throw audit.error;if(activity.error)throw activity.error;
    state.audit_logs=[...state.audit_logs,...(audit.data||[])];
    state.activity_logs=[...state.activity_logs,...(activity.data||[])];
    state.audit_offset+=audit.data?.length||0;state.activity_offset+=activity.data?.length||0;
    renderPage("developer");
  }
  async function inspectDeveloperTable(tableName,offset=0) {
    if(!hasRole("developer"))return;
    const allowed=["access_requests","user_memberships","competitions","clubs","venues","matches","players","team_sheets","team_sheet_players","referee_reports","match_commissioner_reports","match_incidents","report_reviews","report_attachments","player_suspensions","match_officials","audit_logs","system_activity_logs","notification_outbox","system_controls","system_releases","system_control_events","user_notification_preferences","notification_push_subscriptions"];
    if(!allowed.includes(tableName))throw new Error("That table is not available in the developer data explorer.");
    const {data,error,count}=await db.from(tableName).select("*",{count:"exact"}).range(offset,offset+99);
    if(error)throw error;
    const rows=data||[];
    const json=esc(JSON.stringify(rows,null,2));
    openModal("Inspect "+tableName,(count??rows.length)+" total record(s) · showing "+(rows.length?offset+1:0)+"–"+(offset+rows.length)+".",'<pre class="developer-json">'+json+'</pre><div class="form-actions">'+(offset?'<button class="button light" type="button" data-action="inspect-data-page" data-table="'+tableName+'" data-offset="'+Math.max(0,offset-100)+'">Previous 100</button>':"")+(rows.length===100?'<button class="button primary" type="button" data-action="inspect-data-page" data-table="'+tableName+'" data-offset="'+(offset+100)+'">Next 100</button>':"")+'<button class="button light" type="button" data-action="close-modal">Close</button></div>');
  }
  function developerActorName(id) {
    if(!id)return"System";
    const m=state.all_memberships.find(x=>x.user_id===id);
    return m?.display_name||id.slice(0,8)+"…";
  }

  function inspectOperation(index) {
    if(!hasRole("developer"))return;
    const rows=[
      ...(state.audit_logs||[]).map(x=>({kind:"Database change",at:x.occurred_at,actor:x.actor_user_id,action:x.action,entity:x.entity_table,id:x.entity_id,details:{before:x.old_data,after:x.new_data}})),
      ...(state.activity_logs||[]).map(x=>({kind:"Application activity",at:x.occurred_at,actor:x.user_id,action:x.event_type,entity:x.page||"Application",id:x.id,details:x.details}))
    ].sort((a,b)=>new Date(b.at)-new Date(a.at));
    const item=rows[Number(index)];if(!item)return;
    openModal("Operation details",item.kind+" · "+safeDate(item.at),
      '<pre class="developer-json">'+esc(JSON.stringify({...item,actor_name:developerActorName(item.actor)},null,2))+'</pre>'+
      '<div class="form-actions"><button class="button light" type="button" data-action="close-modal">Close</button></div>');
  }
  async function markReleaseDeployed(id) {
    if(!hasRole("developer"))throw new Error("Developer access required.");
    const release=byId(state.system_releases,id);if(!release)throw new Error("Release record not found.");
    const {error:clearError}=await db.from("system_releases").update({is_current:false}).eq("is_current",true);if(clearError)throw clearError;
    const {error:releaseError}=await db.from("system_releases").update({is_current:true,release_status:"deployed",deployed_by:state.user.id}).eq("id",id);if(releaseError)throw releaseError;
    const {error:controlError}=await db.from("system_controls").update({current_version:release.version,updated_by:state.user.id,updated_at:new Date().toISOString()}).eq("id",1);if(controlError)throw controlError;
    recordActivity("release_marked_deployed","developer",{version:release.version,release_id:id});
    await loadData();renderPage("developer");toast("Current system version updated to "+release.version+".");
  }

  function renderNotifications() {
    const p=state.notification_preferences||{email_enabled:true,sms_enabled:false,push_enabled:false,phone_e164:""};
    const rows=(state.notification_outbox||[]).map(n=>'<tr><td>'+safeDate(n.created_at)+'</td><td class="td-strong">'+esc(n.title)+'</td><td>'+esc(n.message)+'</td><td>'+statusPill(n.overall_status)+'</td><td>Email: '+esc(n.email_status)+'<br>SMS: '+esc(n.sms_status)+'<br>Push: '+esc(n.push_status)+'</td></tr>');
    return '<div class="stats-grid">'+card("Email",p.email_enabled?"Enabled":"Off","Account email destination","✉")+card("SMS",p.sms_enabled?"Enabled":"Off",esc(p.phone_e164||"No mobile number saved"),"▣")+card("Browser push",p.push_enabled?"Enabled":"Off","Device-specific browser subscription","◉")+card("Inbox",state.notification_outbox?.length||0,"Recent alerts visible to your account","♧")+'</div>'+
      '<section class="panel"><div class="panel-head"><div><h3>Delivery preferences</h3><p>Choose which channels receive matchday notices and system alerts.</p></div><div class="table-actions"><button class="button light small" data-action="edit-notification-preferences">Preferences</button><button class="button primary small" data-action="enable-browser-push">Enable push on this device</button></div></div><p class="muted">SMS requires an enabled phone number. Browser push requires permission and VAPID configuration by the technical maintainer.</p></section>'+
      '<section class="table-panel" style="margin-top:16px"><div class="table-head"><div><h3>Notification inbox and delivery history</h3><p class="muted" style="font-size:10px;margin:4px 0 0">Email, SMS and push delivery state for your account</p></div></div>'+table(["Created","Notification","Message","Overall","Channels"],rows,"No notifications have been generated for this account yet.")+'</section>';
  }

  function renderDeveloper() {
    if(!hasRole("developer"))return empty("Restricted area","This console is reserved for the Koroma Leone Tech developer account.");
    const control=state.system_control||{operating_state:"active",current_version:"1.0.0"};
    const mode=control.operating_state||"active";
    const operationEvents=[
      ...(state.audit_logs||[]).map(x=>({kind:"Database change",at:x.occurred_at,actor:x.actor_user_id,action:x.action,entity:x.entity_table,id:x.entity_id,details:{before:x.old_data,after:x.new_data}})),
      ...(state.activity_logs||[]).map(x=>({kind:"Application activity",at:x.occurred_at,actor:x.user_id,action:x.event_type,entity:x.page||"Application",id:x.id,details:x.details}))
    ].sort((a,b)=>new Date(b.at)-new Date(a.at));
    const eventRows=operationEvents.slice(0,120).map((x,i)=>'<tr><td>'+safeDate(x.at)+'</td><td>'+statusPill(x.kind)+'</td><td class="td-strong">'+esc(x.action)+'</td><td>'+esc(x.entity||"—")+'</td><td>'+esc(x.id||"—")+'</td><td>'+esc(developerActorName(x.actor))+'</td><td><button class="button light small" data-action="inspect-operation" data-index="'+i+'">Details</button></td></tr>');
    const tableNames=["access_requests","user_memberships","competitions","clubs","venues","matches","players","team_sheets","team_sheet_players","referee_reports","match_commissioner_reports","match_incidents","report_reviews","report_attachments","player_suspensions","match_officials","audit_logs","system_controls","system_releases","system_control_events","system_activity_logs","user_notification_preferences","notification_push_subscriptions","notification_outbox"];
    const inventoryRows=tableNames.map(t=>'<tr><td class="td-strong">'+esc(t)+'</td><td>'+((state[t]||[]).length)+'</td><td><button class="button light small" data-action="inspect-data" data-table="'+t+'">Inspect records</button></td></tr>');
    const memberRows=(state.all_memberships||[]).map(m=>'<tr><td class="td-strong">'+esc(m.display_name||"—")+'</td><td>'+esc(developerActorName(m.user_id))+'</td><td>'+esc(roleNamesFor(m.role))+'</td><td>'+esc(m.competition_id||"Global")+'</td><td>'+esc(m.club_id||"—")+'</td><td>'+statusPill(m.is_active?"active":"disabled")+'</td></tr>');
    const releases=(state.system_releases||[]).map(r=>'<tr><td>'+esc(r.version)+'</td><td class="td-strong">'+esc(r.title)+'</td><td>'+statusPill(r.release_status)+(r.is_current?' <strong>Current</strong>':"")+'</td><td>'+safeDate(r.created_at)+'</td><td>'+(r.release_status!=="deployed"?'<button class="button light small" data-action="mark-release-deployed" data-id="'+r.id+'">Mark deployed</button>':"—")+'</td></tr>');
    const controlEvents=(state.system_control_events||[]).slice(0,20).map(x=>'<tr><td>'+safeDate(x.occurred_at)+'</td><td>'+statusPill(x.previous_state)+'</td><td>'+statusPill(x.new_state)+'</td><td>'+esc(x.reason||"—")+'</td><td>'+esc(developerActorName(x.changed_by))+'</td></tr>');
    const p=state.provider_status||{};
    const activeSuperAdmins=(state.all_memberships||[]).filter(m=>m.is_active&&m.role==="super_admin").length;
    const adminAccounts=(state.all_memberships||[]).filter(m=>m.is_active&&["super_admin","slfa_admin","competition_admin"].includes(m.role)).length;
    return '<section class="panel admin-bootstrap-panel first-admin-card">'+
      '<div class="first-admin-heading"><div><p class="eyebrow">SLFA FIRST-TIME SETUP</p><h2>'+(activeSuperAdmins?"SLFA administration is active":"Invite the first Super Admin")+'</h2><p>'+(activeSuperAdmins?"The Association has an active Super Admin. All operational user accounts are managed inside SLFA Access Management.":"One secure invitation starts the Association’s administration workspace.")+'</p></div>'+statusPill(activeSuperAdmins?"admin provisioned":"setup required")+'</div>'+
      (activeSuperAdmins
        ?'<p class="invite-security-note">The first Super Admin account is active. The Super Admin can invite SLFA administrators, competition administrators, club managers, referees, Match Commissioners and auditors from Access Management.</p>'
        :'<ol class="first-admin-steps"><li><span>1</span><div><strong>Enter the administrator’s details</strong><small>Use their official name and email address.</small></div></li><li><span>2</span><div><strong>They accept the email invitation</strong><small>They create their own private password.</small></div></li><li><span>3</span><div><strong>They sign in to SLFA Match Operations</strong><small>The SLFA Administration workspace opens automatically.</small></div></li></ol><button class="button primary first-admin-cta" data-action="provision-slfa-admin">Invite first SLFA Super Admin</button><p class="fine-print">Your Koroma Leone Tech developer account remains separate. Do not share your developer password.</p>')+
      '</section>'+
      '<details class="developer-tools"><summary>Developer-only maintenance and technical tools</summary>'+
      '<div class="stats-grid">'+
      card("System state",esc(mode.toUpperCase()),esc(control.maintenance_message||"Global operational access state"),mode==="active"?"●":"!")+
      card("Current release",esc(control.current_version||"1.0.0"),"Version recorded in system controls","↻")+
      card("Database operations",state.audit_logs.length,"Audit records currently loaded","⌁")+
      card("Application activity",state.activity_logs.length,"Sign-ins and page-access records loaded","◉")+
      '</div>'+
      '<div class="dashboard-grid">'+
        '<section class="panel"><div class="panel-head"><div><h3>Global system controls</h3><p>Controls apply to every competition, club, official and administrator.</p></div>'+statusPill(mode)+'</div>'+
          '<p class="muted">'+esc(control.maintenance_message||"No maintenance notice is active.")+'</p>'+
          '<div class="table-actions">'+
            '<button class="button light small" data-action="freeze-system" '+(mode==="frozen"?'disabled':"")+' >Freeze · read-only</button>'+
            '<button class="button light small" data-action="suspend-system" '+(mode==="suspended"?'disabled':"")+' >Suspend all operations</button>'+
            '<button class="button primary small" data-action="activate-system" '+(mode==="active"?'disabled':"")+' >Unfreeze / reactivate</button>'+
          '</div><p class="fine-print">Frozen mode permits viewing but blocks all operational writes in PostgreSQL. Suspended mode displays a maintenance screen to non-developer accounts. The Developer Console remains available.</p>'+
        '</section>'+
        '<section class="panel"><div class="panel-head"><div><h3>Upgrade and release centre</h3><p>Prepare a version, deploy the repository, and record the deployed release.</p></div></div>'+
          '<div class="quick-grid"><button class="quick-card" data-action="prepare-release"><span>＋</span><strong>Record upgrade</strong><small>Version, release notes and commit reference</small></button>'+
          '<button class="quick-card" data-action="deploy-system"><span>↻</span><strong>Deploy latest main</strong><small>Trigger GitHub Pages validation and deployment</small></button>'+
          '<a class="quick-card" href="https://github.com/koromaalhajiabu/slfa-match-operations/actions" target="_blank" rel="noopener noreferrer"><span>✓</span><strong>Deployment history</strong><small>Inspect workflow results and deployment logs</small></a></div>'+
          '<p class="fine-print">Code changes are committed to GitHub. This console can trigger deployment; database schema upgrades still require versioned migrations and post-deployment verification.</p>'+
        '</section>'+
      '</div>'+
      '<section class="panel" style="margin-top:16px"><div class="panel-head"><div><h3>Notification provider connections</h3><p>Credentials are stored in encrypted Supabase Vault and are not displayed back in this console.</p></div><div class="table-actions"><button class="button light small" data-action="configure-providers">Configure providers</button><button class="button light small" data-action="generate-vapid" '+(p.push?'disabled title="VAPID keys are already configured"':'')+'>'+(p.push?'Push keys ready':'Generate push keys')+'</button><button class="button light small" data-action="test-notifications">Send test</button><button class="button light small" data-action="retry-failed-notifications">Retry failed</button><button class="button primary small" data-action="dispatch-notifications">Dispatch queue</button></div></div>'+
        '<div class="provider-grid">'+
          '<div><strong>Email · Resend</strong><p>'+statusPill(p.email?"connected":"not configured")+'</p></div>'+
          '<div><strong>SMS · Twilio</strong><p>'+statusPill(p.sms?"connected":"not configured")+'</p></div>'+
          '<div><strong>Browser push · VAPID</strong><p>'+statusPill(p.push?"connected":"not configured")+'</p></div>'+
          '<div><strong>GitHub deployment</strong><p>'+statusPill(p.githubDeploy?"connected":"token required")+'</p></div>'+
        '</div><p class="fine-print">Email and SMS dispatch run on the Supabase scheduler. Users enable their own SMS number and browser push device in Notifications.</p>'+
      '</section>'+
      '<section class="table-panel" style="margin-top:16px"><div class="toolbar"><div class="table-head"><div><h3>Complete operations register</h3><p class="muted" style="font-size:10px;margin:4px 0 0">Database changes and application activity, sorted by timestamp. Latest '+Math.min(operationEvents.length,120)+' of '+operationEvents.length+' loaded event(s).</p></div></div><button class="button light small" data-action="load-more-operations">Load older events</button></div>'+
        table(["Time (Freetown)","Source","Operation","Entity / page","Record","Actor","Details"],eventRows,"No operations have been recorded yet.")+
      '</section>'+
      '<div class="dashboard-grid" style="margin-top:16px">'+
        '<section class="table-panel"><div class="table-head"><div><h3>Operational data explorer</h3><p class="muted" style="font-size:10px;margin:4px 0 0">Inspect records visible to the technical maintainer.</p></div></div>'+table(["Database table","Loaded rows","Action"],inventoryRows,"No tables loaded.")+'</section>'+
        '<section class="table-panel"><div class="table-head"><div><h3>All application memberships</h3><p class="muted" style="font-size:10px;margin:4px 0 0">'+memberRows.length+' memberships loaded across the system.</p></div></div>'+table(["Display name","User ID","Role","Competition scope","Club scope","Status"],memberRows,"No memberships found.")+'</section>'+
      '</div>'+
      '<div class="dashboard-grid" style="margin-top:16px">'+
        '<section class="table-panel"><div class="table-head"><div><h3>Release history</h3><p class="muted" style="font-size:10px;margin:4px 0 0">Registered and deployed software versions.</p></div></div>'+table(["Version","Release","Status","Recorded","Action"],releases,"No release records.")+'</section>'+
        '<section class="table-panel"><div class="table-head"><div><h3>Global control history</h3><p class="muted" style="font-size:10px;margin:4px 0 0">Every freeze, suspension and reactivation.</p></div></div>'+table(["Time","Previous","New","Reason","Changed by"],controlEvents,"No global control changes.")+'</section>'+
      '</div></details>';
  }
  function renderAccess() {
    if (!hasRole("super_admin")) return empty("Restricted area","Only the SLFA Super Admin can manage account access.");
    const rows=state.access_requests.map(r=>{
      const memberships=state.all_memberships.filter(m=>m.user_id===r.user_id);
      const active=memberships.filter(m=>m.is_active);
      const roleText=active.length?active.map(m=>esc(roleNamesFor(m.role))+(m.competition_id?" · "+esc(byId(state.competitions,m.competition_id)?.name||"competition"):"")+(m.club_id?" · "+esc(byId(state.clubs,m.club_id)?.name||"club"):"")).join("<br>"):"No active role";
      const actions='<button class="button primary small" data-action="assign-role" data-user="'+esc(r.user_id)+'">Assign / change role</button>'+
        active.map(m=>'<button class="button danger small" data-action="disable-membership" data-membership="'+esc(m.id)+'">Disable '+esc(roleNamesFor(m.role))+'</button>').join(" ")+
        (r.status==="pending"&&!active.length?'<button class="button danger small" data-action="reject-access" data-user="'+esc(r.user_id)+'">Reject request</button>':"");
      return '<tr><td class="td-strong">'+esc(r.display_name||r.email)+'</td><td>'+esc(r.email)+'</td><td><code class="account-id">'+esc(r.user_id)+'</code></td><td>'+statusPill(r.status)+'</td><td>'+roleText+'</td><td><div class="access-actions">'+actions+'</div></td></tr>';
    });
    return '<section class="section-stack"><div class="panel"><div class="panel-head"><div><h3>Operational access control</h3><p>Invite staff, approve registered accounts, assign competition or club scopes, and disable access when duties end.</p></div><button class="button primary small" data-action="provision-slfa-admin">＋ Invite SLFA user</button></div><p class="muted">The developer role is never assigned through this workspace. Invited users receive an email link and set their own password. User-role changes are audited.</p></div><section class="table-panel"><div class="table-head"><div><h3>Registered accounts</h3><p class="muted" style="font-size:10px;margin:4px 0 0">'+state.access_requests.length+' account requests</p></div></div>'+table(["Name","Email","Account UID","Request","Active role(s)","Actions"],rows,"No registered user accounts are awaiting or have received access.")+'</section><section class="panel"><div class="panel-head"><div><h3>Role boundaries</h3><p>Grant the least privilege required for each person’s work.</p></div></div><div class="role-guide"><p><strong>SLFA Administrator:</strong> broader operational administration; cannot manage membership roles or developer ownership.</p><p><strong>Competition Administrator:</strong> scoped to assigned competition records and reports.</p><p><strong>Club Manager:</strong> scoped to their registered club, players and electronic team sheets.</p><p><strong>Referee / Match Commissioner:</strong> only assigned match reporting workflows.</p><p><strong>Read-only Auditor:</strong> inspection access, without operational write permissions.</p></div></section></section>';
  }
  function newMembership(userId) {
    if (!hasRole("super_admin")) { toast("Only the Super Admin can assign roles.","error"); return; }
    const request=state.access_requests.find(r=>r.user_id===userId);
    if (!request) { toast("Registered account not found. Refresh the workspace.","error"); return; }
    const body='<input type="hidden" name="user_id" value="'+esc(userId)+'"><div class="form-grid">'+
      field("Account email","email","email",'value="'+esc(request.email)+'" readonly')+
      field("Display name","display_name","text",'maxlength="150" value="'+esc(request.display_name||"")+'" placeholder="Full name of account holder"')+
      '<div class="field full"><label>Operational role<select name="role" required><option value="">Choose role</option><option value="super_admin">Super Admin</option><option value="slfa_admin">SLFA Administrator</option><option value="competition_admin">Competition Administrator</option><option value="club_manager">Club Manager</option><option value="referee">Referee</option><option value="match_commissioner">Match Commissioner</option><option value="read_only_auditor">Read-only Auditor</option></select></label></div>'+
      '<div class="field"><label>Competition scope<select name="competition_id"><option value="">All / not applicable</option>'+options(state.competitions)+'</select></label></div>'+
      '<div class="field"><label>Club scope<select name="club_id"><option value="">Not applicable</option>'+options(state.clubs)+'</select></label></div>'+
      '<div class="field full"><small>Competition Administrators must have a competition. Club Managers must have a club. Global Super Admin and SLFA Administrator roles cannot be scoped. Assigning a role approves the account request.</small></div></div>';
    openModal("Assign operational access","Select the minimum role and scope that this registered account requires.",modalForm("membership-form",body,"Save access"));
  }
  async function rejectAccessRequest(userId) {
    if (!hasRole("super_admin")) { toast("Only the Super Admin can reject access requests.","error"); return; }
    const request=state.access_requests.find(r=>r.user_id===userId);
    if (!request) { toast("Access request not found. Refresh and try again.","error"); return; }
    if (!window.confirm("Reject the pending access request for "+request.email+"? This will not delete the account.")) return;
    const {error}=await db.rpc("reject_slfa_access_request",{p_user_id:userId,p_admin_notes:"Rejected by the SLFA Super Admin."});
    if (error) throw error;
    await loadData(); renderPage("access"); toast("Access request rejected.");
  }
  async function disableMembership(membershipId) {
    if (!hasRole("super_admin")) { toast("Only the Super Admin can disable roles.","error"); return; }
    const membership=state.all_memberships.find(m=>m.id===membershipId);
    if (!membership) { toast("Membership not found. Refresh the workspace.","error"); return; }
    if (!window.confirm("Disable "+roleNamesFor(membership.role)+" for this account? The action will be recorded in the audit trail.")) return;
    const {error}=await db.rpc("disable_slfa_membership",{p_membership_id:membershipId});
    if (error) throw error;
    await loadData(); renderPage("access"); toast("Role disabled and access updated.");
  }
  function options(items, valueKey="id", labelFn=x=>x.name) {
    return items.map(x=>'<option value="'+esc(x[valueKey])+'">'+esc(labelFn(x))+'</option>').join("");
  }
  function field(label,name,type="text",attrs="",extra="") {
    return '<div class="field"><label>'+label+'<input type="'+type+'" name="'+name+'" '+attrs+'>'+extra+'</label></div>';
  }
  function openModal(title,description,body) {
    $("#modal-content").innerHTML='<div class="modal-head"><div><h2>'+esc(title)+'</h2><p>'+esc(description)+'</p></div><button type="button" class="modal-close" data-action="close-modal">×</button></div>'+body;
    $("#app-modal").showModal();
  }
  function closeModal(){ $("#app-modal").close(); $("#modal-content").innerHTML=""; }
  function modalForm(form,body,submitText="Save record") {
    const offlineButton=offlineDraftFormIds.includes(form)?'<button class="button light" type="button" data-action="save-offline-draft">Save offline draft</button>':"";
    return '<form id="'+form+'" class="modal-form">'+body+'<div class="form-actions"><button class="button light" type="button" data-action="close-modal">Cancel</button>'+offlineButton+'<button class="button primary" type="submit">'+submitText+'</button></div></form>';
  }
  function newCompetition(competitionId=null) {
    const c=competitionId?byId(state.competitions,competitionId):null;
    const attrs=(value,min,max)=>'type="number" min="'+min+'" max="'+max+'" value="'+Number(value)+'" required';
    const checkbox=(name,label,checked)=>'<div class="field"><label class="checkbox-field"><input type="checkbox" name="'+name+'" '+(checked?'checked':'')+'> '+label+'</label></div>';
    const typeOptions=["league","cup","tournament","friendly","other"].map(v=>'<option value="'+v+'" '+((c?.competition_type||"league")===v?'selected':'')+'>'+v.charAt(0).toUpperCase()+v.slice(1)+'</option>').join("");
    const body='<input type="hidden" name="competition_id" value="'+esc(c?.id||"")+'"><div class="form-grid">'+
      field("Competition name","name","text",'required maxlength="150" value="'+esc(c?.name||"")+'"')+
      '<div class="field"><label>Competition type<select name="competition_type" required>'+typeOptions+'</select></label></div>'+
      field("Season label","season_label","text",'maxlength="40" placeholder="e.g. 2026/27" value="'+esc(c?.season_label||"")+'"')+
      field("Governing body","governing_body","text",'value="'+esc(c?.governing_body||"Sierra Leone Football Association")+'" required')+
      '<div class="field"><label>Maximum named substitutes<input name="max_named_substitutes" '+attrs(c?.max_named_substitutes??12,3,15)+'></label><small>Competition regulations: 3–15.</small></div>'+
      '<div class="field"><label>Maximum substitutions per team<input name="max_substitutions" '+attrs(c?.max_substitutions??5,0,11)+'></label><small>Official competitions normally allow up to five. Some friendlies have higher limits by agreement.</small></div>'+
      '<div class="field"><label>Substitution opportunities per team<input name="substitution_opportunities" '+attrs(c?.substitution_opportunities??3,0,5)+'></label></div>'+
      checkbox("allow_extra_time_substitute","Allow an additional substitute in extra time",!!c?.allow_extra_time_substitute)+
      checkbox("allow_return_substitutions","Allow return substitutions (where competition rules permit)",!!c?.allow_return_substitutions)+
      '<div class="field"><label>Team-sheet deadline before kick-off (minutes)<input name="team_sheet_deadline_minutes" type="number" min="0" max="10080" value="'+Number(c?.team_sheet_deadline_minutes??60)+'" required></label></div>'+
      '<div class="field"><label>Referee report deadline after kick-off (hours)<input name="referee_report_deadline_hours" type="number" min="1" max="720" value="'+Number(c?.referee_report_deadline_hours??24)+'" required></label></div>'+
      '<div class="field"><label>Commissioner report deadline after kick-off (hours)<input name="commissioner_report_deadline_hours" type="number" min="1" max="720" value="'+Number(c?.commissioner_report_deadline_hours??24)+'" required></label></div>'+
      '</div>';
    openModal(c?"Update competition regulations":"Register competition",c?"Update the competition's squad and substitution rules.":"Create a competition and set its match regulations.",modalForm("competition-form",body,c?"Save regulations":"Create competition"));
  }
  function newClub() {
    openModal("Register club","Add a club under an existing competition.",modalForm("club-form",
      '<div class="form-grid"><div class="field full"><label>Competition<select name="competition_id" required><option value="">Select competition</option>'+options(state.competitions)+'</select></label></div>'+
      field("Club name","name","text",'required maxlength="150"')+field("Short name","short_name","text",'maxlength="25" placeholder="Optional"')+
      field("Contact email","contact_email","email",'placeholder="Optional"')+'<div class="field full"><label>Official club crest<input type="file" name="crest_file" accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp" required></label><small>Required for every new club. PNG, JPG or WebP · maximum 2 MB.</small></div></div>'));
  }
  function newMatch() {
    openModal("Schedule match","Create the fixture and assign match officials using their Supabase Auth user IDs.",modalForm("match-form",
      '<div class="form-grid"><div class="field full"><label>Competition<select name="competition_id" required><option value="">Select competition</option>'+options(state.competitions)+'</select></label></div>'+
      '<div class="field"><label>Home club<select name="home_club_id" required><option value="">Select home club</option>'+options(state.clubs)+'</select></label></div>'+
      '<div class="field"><label>Away club<select name="away_club_id" required><option value="">Select away club</option>'+options(state.clubs)+'</select></label></div>'+
      '<div class="field"><label>Venue<select name="venue_id"><option value="">Not specified</option>'+options(state.venues)+'</select></label></div>'+
      field("Match number","match_number","text",'placeholder="Optional official match number"')+
      field("Kick-off date and time","kickoff_at","datetime-local","required")+
      field("Assigned referee User UID","referee_user_id","text",'placeholder="Auth UUID — optional"')+
      field("Assigned commissioner User UID","commissioner_user_id","text",'placeholder="Auth UUID — optional"')+'</div><p class="muted" style="font-size:10px;margin:12px 0 0">Create the official user memberships separately before assigning their IDs. RLS checks the official assignment when a report is submitted.</p>'));
  }
  function newVenue() {
    openModal("Register venue","Add a venue under the correct competition.",modalForm("venue-form",
      '<div class="form-grid"><div class="field full"><label>Competition<select name="competition_id" required><option value="">Select competition</option>'+options(state.competitions)+'</select></label></div>'+
      field("Venue name","name","text",'required maxlength="150"')+field("Location","location","text",'placeholder="Town, district or address"')+'</div>'));
  }
  function newAppointment() {
    if(!state.matches.length){toast("Create a match before appointing officials.","error");return;}
    openModal("Appoint match official","Only officials with current SLFA-verified accreditation for the selected role and competition can be appointed. Enter the official's Auth UID.",modalForm("appointment-form",
      '<div class="form-grid"><div class="field full"><label>Match<select name="match_id" required><option value="">Select match</option>'+options(state.matches,"id",m=>{const n=matchNames(m);return n.home+" vs "+n.away+" · "+dateOnly(m.kickoff_at);})+'</select></label></div>'+
      field("Official full name","full_name","text",'required maxlength="150"')+
      field("Official Auth User UID","official_user_id","text",'required placeholder="UUID from Supabase Authentication"')+
      '<div class="field full"><label>Appointment role<select name="official_role" required><option value="referee">Referee</option><option value="assistant_referee_1">Assistant referee 1</option><option value="assistant_referee_2">Assistant referee 2</option><option value="fourth_official">Fourth official</option><option value="match_commissioner">Match commissioner</option><option value="other">Other</option></select></label></div></div>'));
  }
  function newPlayer() {
    openModal("Add player","Register a verified player under a club.",modalForm("player-form",
      '<div class="form-grid"><div class="field full"><label>Club<select name="club_id" required><option value="">Select club</option>'+options(state.clubs)+'</select></label></div>'+
      field("Player full name","full_name","text",'required maxlength="150"')+field("Registration number","registration_number","text",'placeholder="Optional official number"')+
      field("Date of birth","date_of_birth","date","")+field("Shirt number","shirt_number","number",'min="1" max="99"')+
      field("Position","position","text",'placeholder="Goalkeeper, Defender, Midfielder, Forward…"')+'</div>'));
  }
  function newTeamSheet(sheetId=null,offlineDraft=null) {
    const editing=sheetId?byId(state.team_sheets,sheetId):null;
    if(editing&&editing.status!=="returned_for_correction"){toast("Only returned team sheets can be edited here.","error");return;}
    if(editing&&!isAdmin()&&editing.submitted_by!==state.user.id){toast("Only the submitting club manager can correct this team sheet.","error");return;}
    const clubIds=editing?[editing.club_id]:(isAdmin()?state.clubs.map(c=>c.id):state.memberships.filter(m=>m.role==="club_manager"&&m.club_id).map(m=>m.club_id));
    const clubs=state.clubs.filter(c=>clubIds.includes(c.id));
    const relevantMatches=state.matches.filter(m=>editing?m.id===editing.match_id:(clubs.some(c=>c.id===m.home_club_id||c.id===m.away_club_id)&&!["cancelled","completed","abandoned"].includes(m.status)));
    if(!relevantMatches.length){toast("No eligible scheduled matches are visible for this club or role.","error");return;}
    const allPlayers=state.players.filter(p=>clubIds.includes(p.club_id)&&p.is_active);
    if(!allPlayers.length){toast("No active players are registered for this club yet.","error");return;}
    const formHtml=(editing?'<input type="hidden" name="team_sheet_id" value="'+editing.id+'">':"")+
      '<div class="form-grid"><div class="field full"><label>Match<select name="match_id" id="sheet-match" required><option value="">Select match</option>'+options(relevantMatches,"id",m=>{const n=matchNames(m);return n.home+" vs "+n.away+" · "+dateOnly(m.kickoff_at);})+'</select></label></div>'+
      '<div class="field full"><label>Representing club<select name="club_id" id="sheet-club" required><option value="">Select club</option>'+options(clubs)+'</select></label></div>'+
      '<div class="field full"><label>Starting team <small>Select 7–11 players. At least seven are required. Each player must belong to this club.</small><select name="starting_players" id="sheet-starting" multiple size="8" required></select></label></div>'+
      '<div class="field full"><label>Reason for fewer than 11 starters <small>Required when fewer than 11 players are listed.</small><textarea name="short_lineup_reason" maxlength="1000" placeholder="Explain why the team is starting with fewer than 11 players.">'+esc(editing?.short_lineup_reason||"")+'</textarea></label></div>'+
      '<div class="field"><label>Team captain<select name="captain_player_id" id="sheet-captain" required><option value="">Select from starting XI</option></select></label></div>'+
      '<div class="field"><label>Goalkeeper<select name="goalkeeper_player_id" id="sheet-goalkeeper" required><option value="">Select from starting XI</option></select></label></div>'+
      '<div class="field full"><label>Substitutes <small id="subs-limit-hint">Select a match to load the competition limit.</small><select name="sub_players" id="sheet-subs" multiple size="6"></select></label></div>'+
      '<div class="field full"><h4 style="margin:12px 0 2px">Bench staff and team officials</h4><small class="muted">Enter the names of the officials who will occupy the technical area. These are staff entries, not player selections.</small></div>'+
      '<div class="field"><label>Head Coach<input name="head_coach_name" type="text" maxlength="150" value="'+esc(editing?.head_coach_name||"")+'" placeholder="Full name"></label></div>'+
      '<div class="field"><label>Team Manager<input name="team_manager_name" type="text" maxlength="150" value="'+esc(editing?.team_manager_name||"")+'" placeholder="Full name"></label></div>'+
      '<div class="field"><label>Assistant Coach (optional)<input name="assistant_coach_name" type="text" maxlength="150" value="'+esc(editing?.assistant_coach_name||"")+'" placeholder="Full name"></label></div>'+
      '<div class="field"><label>Team Doctor (optional)<input name="team_doctor_name" type="text" maxlength="150" value="'+esc(editing?.team_doctor_name||"")+'" placeholder="Full name"></label></div>'+
      '<div class="field"><label>Physiotherapist (optional)<input name="physiotherapist_name" type="text" maxlength="150" value="'+esc(editing?.physiotherapist_name||"")+'" placeholder="Full name"></label></div>'+
      '<div class="field full"><label>Late submission explanation <small>Required when the configured deadline has passed.</small><textarea name="late_reason" maxlength="1000" placeholder="Explain the reason for a late team-sheet submission.">'+esc(editing?.late_reason||"")+'</textarea></label></div>'+
      '<div class="field full"><label>Supporting evidence <small>Optional · PDF, JPG, PNG or DOCX · maximum 15 MB.</small><input type="file" name="attachment" accept=".pdf,.jpg,.jpeg,.png,.docx,application/pdf,image/jpeg,image/png,application/vnd.openxmlformats-officedocument.wordprocessingml.document"></label></div>'+
      '<div class="field full"><label>Submission note<textarea name="notes" maxlength="1500" placeholder="Optional note for the match officials">'+esc(editing?.notes||"")+'</textarea></label></div></div>';
    openModal(editing?"Correct returned team sheet":"Prepare electronic team sheet",editing?"Update the player selection and resubmit the same official record.":"Select 7–11 starters, provide a reason for a short-handed line-up, and choose a captain and goalkeeper.",modalForm("team-sheet-form",formHtml));
    const matchSel=$("#sheet-match"),clubSel=$("#sheet-club"),startSel=$("#sheet-starting"),subSel=$("#sheet-subs");
    const captainSel=$("#sheet-captain"),goalkeeperSel=$("#sheet-goalkeeper");
    function currentMaxSubstitutes(){
      const match=byId(state.matches,matchSel.value),competition=match?byId(state.competitions,match.competition_id):null;
      return Number(competition?.max_named_substitutes??12);
    }
    function refreshLineupChoices(){
      const picked=allPlayers.filter(p=>[...startSel.selectedOptions].some(o=>o.value===p.id));
      const previousCaptain=captainSel.value,previousGoalkeeper=goalkeeperSel.value;
      const markup='<option value="">Select player</option>'+options(picked,"id",p=>(p.shirt_number?"#"+p.shirt_number+" · ":"")+p.full_name);
      captainSel.innerHTML=markup;goalkeeperSel.innerHTML=markup;
      if(picked.some(p=>p.id===previousCaptain))captainSel.value=previousCaptain;
      if(picked.some(p=>p.id===previousGoalkeeper))goalkeeperSel.value=previousGoalkeeper;
    }
    function refreshPlayerOptions(){
      const selectedStart=[...startSel.selectedOptions].map(o=>o.value),selectedSubs=[...subSel.selectedOptions].map(o=>o.value);
      const clubPlayers=allPlayers.filter(p=>p.club_id===clubSel.value),markup=options(clubPlayers,"id",p=>(p.shirt_number?"#"+p.shirt_number+" · ":"")+p.full_name);
      startSel.innerHTML=markup;subSel.innerHTML=markup;
      [...startSel.options].forEach(o=>o.selected=selectedStart.includes(o.value));
      [...subSel.options].forEach(o=>o.selected=selectedSubs.includes(o.value));
      refreshLineupChoices();
    }
    function refreshSubstituteHint(){$("#subs-limit-hint").textContent="This competition permits up to "+currentMaxSubstitutes()+" named substitutes.";}
    clubSel.addEventListener("change",refreshPlayerOptions);
    startSel.addEventListener("change",refreshLineupChoices);
    matchSel.addEventListener("change",()=>{
      const m=byId(state.matches,matchSel.value);
      if(m){
        [...clubSel.options].forEach(o=>{if(o.value)o.disabled=!(o.value===m.home_club_id||o.value===m.away_club_id);});
        if(clubSel.selectedOptions[0]?.disabled){clubSel.value="";refreshPlayerOptions();}
      } else [...clubSel.options].forEach(o=>o.disabled=false);
      refreshSubstituteHint();
    });
    if(editing){
      matchSel.value=editing.match_id;clubSel.value=editing.club_id;
      [...clubSel.options].forEach(o=>{if(o.value)o.disabled=!(o.value===editing.club_id);});
      refreshPlayerOptions();
      const lines=state.team_sheet_players.filter(x=>x.team_sheet_id===editing.id);
      const selectedStarts=lines.filter(x=>x.selection_type==="starting_xi").map(x=>x.player_id);
      const selectedSubs=lines.filter(x=>x.selection_type==="substitute").map(x=>x.player_id);
      [...startSel.options].forEach(o=>o.selected=selectedStarts.includes(o.value));
      [...subSel.options].forEach(o=>o.selected=selectedSubs.includes(o.value));
      refreshLineupChoices();
      captainSel.value=editing.captain_player_id||"";goalkeeperSel.value=editing.goalkeeper_player_id||"";
    } else {
      matchSel.addEventListener("change",()=>{const m=byId(state.matches,matchSel.value);if(m&&clubSel.value&&!([m.home_club_id,m.away_club_id].includes(clubSel.value))){clubSel.value="";refreshPlayerOptions();}});
    }
    refreshSubstituteHint();
    if(offlineDraft){
      const values=offlineDraft.fields||{};
      matchSel.value=values.match_id||"";
      matchSel.dispatchEvent(new Event("change",{bubbles:true}));
      clubSel.value=values.club_id||"";
      clubSel.dispatchEvent(new Event("change",{bubbles:true}));
      applyOfflineDraftToForm($("#team-sheet-form"),offlineDraft,["match_id","club_id","starting_players","sub_players","captain_player_id","goalkeeper_player_id"]);
      const starters=new Set(offlineDraft.multiValues?.starting_players||[]);
      const substitutes=new Set(offlineDraft.multiValues?.sub_players||[]);
      Array.from(startSel.options).forEach(option=>option.selected=starters.has(option.value));
      Array.from(subSel.options).forEach(option=>option.selected=substitutes.has(option.value));
      refreshLineupChoices();
      captainSel.value=values.captain_player_id||"";
      goalkeeperSel.value=values.goalkeeper_player_id||"";
    }
  }
  function reportMatchOptions(role) {
    const matches=(role==="referee"||role==="commissioner")?assignedMatches(role):state.matches;
    return options(matches,"id",m=>{const n=matchNames(m);return n.home+" vs "+n.away+" · "+dateOnly(m.kickoff_at);});
  }
  function newRefereeReport(reportId=null,offlineDraft=null) {
    const existing=reportId?byId(state.referee_reports,reportId):null;
    if(existing&&existing.status!=="returned"){toast("Only returned referee reports can be edited.","error");return;}
    if(existing&&!isGlobalAdmin()&&existing.submitted_by!==state.user.id){toast("Only the submitting referee can correct this report.","error");return;}
    const matches=existing?state.matches.filter(m=>m.id===existing.match_id):(isGlobalAdmin()?state.matches:assignedMatches("referee"));
    if(!existing&&!hasRole("referee")&&!isGlobalAdmin()){toast("You do not have the referee role.","error");return;}
    if(!matches.length){toast("No matches are assigned to this referee account.","error");return;}
    const localValue=v=>{if(!v)return"";const d=new Date(v);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,16);};
    const markup=(existing?'<input type="hidden" name="report_id" value="'+existing.id+'">':"")+
      '<div class="form-grid"><div class="field full"><label>Assigned match<select name="match_id" required><option value="">Select match</option>'+options(matches,"id",m=>{const n=matchNames(m);return n.home+" vs "+n.away+" · "+dateOnly(m.kickoff_at);})+'</select></label></div>'+
      field("Actual kick-off","actual_kickoff_at","datetime-local",existing?'value="'+localValue(existing.actual_kickoff_at)+'"':"")+
      field("Actual full-time","actual_fulltime_at","datetime-local",existing?'value="'+localValue(existing.actual_fulltime_at)+'"':"")+
      field("Half-time home score","half_time_home_score","number",'min="0" step="1" value="'+(existing?.half_time_home_score??"")+'"')+
      field("Half-time away score","half_time_away_score","number",'min="0" step="1" value="'+(existing?.half_time_away_score??"")+'"')+
      field("Full-time home score","full_time_home_score","number",'min="0" step="1" required value="'+(existing?.full_time_home_score??"")+'"')+
      field("Full-time away score","full_time_away_score","number",'min="0" step="1" required value="'+(existing?.full_time_away_score??"")+'"')+
      '<div class="field full"><label>Match summary<textarea name="match_summary" maxlength="5000">'+esc(existing?.match_summary||"")+'</textarea></label></div>'+
      '<div class="field full"><label>Referee observations<textarea name="referee_observations" maxlength="5000">'+esc(existing?.referee_observations||"")+'</textarea></label></div>'+
      '<div class="field full"><label>Late submission explanation <small>Required when the configured deadline has passed.</small><textarea name="late_reason" maxlength="1000">'+esc(existing?.late_reason||"")+'</textarea></label></div>'+
      '<div class="field full"><label>Supporting file <small>Optional · PDF, JPG, PNG or DOCX · maximum 15 MB.</small><input type="file" name="attachment" accept=".pdf,.jpg,.jpeg,.png,.docx,application/pdf,image/jpeg,image/png,application/vnd.openxmlformats-officedocument.wordprocessingml.document"></label></div></div>';
    openModal(existing?"Correct returned referee report":"Submit referee match report",existing?"Update the report and resubmit it for administrative review.":"Enter the verified match outcome and key referee observations.",modalForm("referee-form",markup));
    if(existing)$("#referee-form").elements.match_id.value=existing.match_id;
    if(offlineDraft)applyOfflineDraftToForm($("#referee-form"),offlineDraft);
  }
  function newCommissionerReport(reportId=null,offlineDraft=null) {
    const existing=reportId?byId(state.match_commissioner_reports,reportId):null;
    if(existing&&existing.status!=="returned"){toast("Only returned commissioner reports can be edited.","error");return;}
    if(existing&&!isGlobalAdmin()&&existing.submitted_by!==state.user.id){toast("Only the submitting commissioner can correct this report.","error");return;}
    const matches=existing?state.matches.filter(m=>m.id===existing.match_id):(isGlobalAdmin()?state.matches:assignedMatches("commissioner"));
    if(!existing&&!hasRole("match_commissioner")&&!isGlobalAdmin()){toast("You do not have the match commissioner role.","error");return;}
    if(!matches.length){toast("No matches are assigned to this commissioner account.","error");return;}
    const localValue=v=>{if(!v)return"";const d=new Date(v);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,16);};
    const markup=(existing?'<input type="hidden" name="report_id" value="'+existing.id+'">':"")+
      '<div class="form-grid"><div class="field full"><label>Assigned match<select name="match_id" required><option value="">Select match</option>'+options(matches,"id",m=>{const n=matchNames(m);return n.home+" vs "+n.away+" · "+dateOnly(m.kickoff_at);})+'</select></label></div>'+
      field("Arrival time","arrival_time","datetime-local",existing?'value="'+localValue(existing.arrival_time)+'"':"")+
      '<div class="field full"><label>Pre-match inspection<textarea name="inspection_notes" maxlength="5000">'+esc(existing?.inspection_notes||"")+'</textarea></label></div>'+
      '<div class="field full"><label>Security and safety<textarea name="security_notes" maxlength="5000">'+esc(existing?.security_notes||"")+'</textarea></label></div>'+
      '<div class="field full"><label>Crowd and facilities<textarea name="crowd_and_facility_notes" maxlength="5000">'+esc(existing?.crowd_and_facility_notes||"")+'</textarea></label></div>'+
      '<div class="field full"><label>Team administration<textarea name="team_administration_notes" maxlength="5000">'+esc(existing?.team_administration_notes||"")+'</textarea></label></div>'+
      '<div class="field full"><label>Officials’ performance<textarea name="officials_performance_notes" maxlength="5000">'+esc(existing?.officials_performance_notes||"")+'</textarea></label></div>'+
      '<div class="field full"><label>General observations<textarea name="general_observations" maxlength="5000">'+esc(existing?.general_observations||"")+'</textarea></label></div>'+
      '<div class="field full"><label>Late submission explanation <small>Required when the configured deadline has passed.</small><textarea name="late_reason" maxlength="1000">'+esc(existing?.late_reason||"")+'</textarea></label></div>'+
      '<div class="field full"><label>Supporting file <small>Optional · PDF, JPG, PNG or DOCX · maximum 15 MB.</small><input type="file" name="attachment" accept=".pdf,.jpg,.jpeg,.png,.docx,application/pdf,image/jpeg,image/png,application/vnd.openxmlformats-officedocument.wordprocessingml.document"></label></div></div>';
    openModal(existing?"Correct returned commissioner report":"Submit match commissioner report",existing?"Update the report and resubmit it for administrative review.":"Record match organisation, safety, venue and officials’ performance.",modalForm("commissioner-form",markup));
    if(existing)$("#commissioner-form").elements.match_id.value=existing.match_id;
    if(offlineDraft)applyOfflineDraftToForm($("#commissioner-form"),offlineDraft);
  }
  function newIncident() {
    const allowed=hasRole("referee")||hasRole("match_commissioner")||isAdmin();
    if(!allowed){toast("Your role cannot report match incidents.","error");return;}
    const matches=isAdmin()?state.matches:state.matches.filter(m=>(hasRole("referee")&&m.referee_user_id===state.user.id)||(hasRole("match_commissioner")&&m.commissioner_user_id===state.user.id));
    if(!matches.length){toast("No eligible assigned matches were found.","error");return;}
    openModal("Log match incident","Record a verified incident linked to a match.",modalForm("incident-form",
      '<div class="form-grid"><div class="field full"><label>Match<select name="match_id" required><option value="">Select match</option>'+options(matches,"id",m=>{const n=matchNames(m);return n.home+" vs "+n.away+" · "+dateOnly(m.kickoff_at);})+'</select></label></div>'+
      '<div class="field"><label>Source report<select name="source_report"><option value="referee">Referee</option><option value="commissioner">Commissioner</option><option value="administrator">Administrator</option></select></label></div>'+
      '<div class="field"><label>Incident type<select name="incident_type"><option value="red_card">Red card</option><option value="yellow_card">Yellow card</option><option value="misconduct">Misconduct</option><option value="injury">Injury</option><option value="crowd_disturbance">Crowd disturbance</option><option value="security">Security</option><option value="field_incident">Field incident</option><option value="protest">Protest</option><option value="other">Other</option></select></label></div>'+
      field("Minute","minute","number",'min="0" max="150"')+
      '<div class="field"><label>Severity<select name="severity"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option></select></label></div>'+
      '<div class="field full"><label>Description<textarea name="description" maxlength="5000" required></textarea></label></div>'+
      '<div class="field full"><label>Supporting evidence <small>Optional · PDF, JPG, PNG or DOCX · maximum 15 MB.</small><input type="file" name="attachment" accept=".pdf,.jpg,.jpeg,.png,.docx,application/pdf,image/jpeg,image/png,application/vnd.openxmlformats-officedocument.wordprocessingml.document"></label></div></div>'));
  }
  function reviewRecord(type,id,matchId) {
    const types={team_sheet:"Team sheet",referee:"Referee report",commissioner:"Commissioner report",incident:"Match incident"};
    openModal("Review "+types[type],"Record an administrative review decision for this match submission.",modalForm("review-form",
      '<input type="hidden" name="report_type" value="'+type+'"><input type="hidden" name="report_id" value="'+id+'"><input type="hidden" name="match_id" value="'+matchId+'">'+
      '<div class="form-grid"><div class="field full"><label>Decision<select name="decision" required><option value="in_review">Mark under review</option><option value="accepted">Approve / accept</option><option value="returned">Return for correction</option><option value="referred">Refer for further action</option><option value="rejected">Reject</option></select></label></div>'+
      '<div class="field full"><label>Review comments<textarea name="comments" maxlength="3000" placeholder="Explain the decision and any required action…"></textarea></label></div></div>'));
  }
  async function saveAttachment(matchId,reportType,file,scope=null) {
    if(!file) return;
    if(file.size>15*1024*1024) throw new Error("Attachment exceeds the 15 MB limit.");
    const allowed=["application/pdf","image/jpeg","image/png","application/vnd.openxmlformats-officedocument.wordprocessingml.document"];
    if(!allowed.includes(file.type)) throw new Error("Unsupported attachment type. Use PDF, JPG, PNG or DOCX.");
    const m=byId(state.matches,matchId);if(!m)throw new Error("The selected match could not be found.");
    const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
    const path=scope ? m.competition_id+"/"+m.id+"/"+scope.clubId+"/team_sheet/"+Date.now()+"_"+safeName : m.competition_id+"/"+m.id+"/"+Date.now()+"_"+safeName;
    const {error}=await db.storage.from("slfa-match-reports").upload(path,file,{contentType:file.type,upsert:false});
    if(error) throw error;
    const {error:rowError}=await db.from("report_attachments").insert({match_id:matchId,uploaded_by:state.user.id,report_type:reportType,storage_path:path,file_name:file.name,mime_type:file.type,file_size_bytes:file.size});
    if(rowError) throw rowError;
  }
  async function submitForm(form) {
    recordActivity("form_submitted",state.page,{form_id:form.id});
    const fd=new FormData(form);const data=Object.fromEntries(fd.entries());
    const num = v => v===""||v==null?null:Number(v);
    const dt = v => v ? new Date(v).toISOString() : null;
    const file=fd.get("attachment");
    if(form.id==="invite-password-form") {
      const password=String(data.password||"");
      if(password.length<12)throw new Error("Use a password with at least 12 characters.");
      if(password!==String(data.confirm_password||""))throw new Error("The password entries do not match.");
      const metadata={...(state.user.user_metadata||{}),slfa_invitation_setup_required:false,slfa_invitation_setup_completed_at:new Date().toISOString()};
      const {data:updated,error}=await db.auth.updateUser({password,data:metadata});
      if(error)throw error;
      if(updated?.user)state.user=updated.user;
      closeModal();
      toast("Password saved. Your SLFA administration workspace is ready.");
      return;
    } else if(form.id==="admin-invite-form") {
      if(!hasRole("developer")&&!hasRole("super_admin"))throw new Error("Only the system developer during first setup or an active Super Admin can invite SLFA users.");
      const role=data.role;
      const {data:result,error}=await db.functions.invoke("slfa-admin-provision",{body:{action:"invite",email:String(data.email||"").trim().toLowerCase(),display_name:String(data.display_name||"").trim(),role,competition_id:data.competition_id||null,club_id:data.club_id||null}});
      if(error)throw error;
      if(!result?.ok)throw new Error(result?.error||"The SLFA invitation could not be created.");
      recordActivity("slfa_user_invited","access",{email:String(data.email).trim().toLowerCase(),role,invitation_sent:!!result.invitation_sent});
      closeModal();
      await loadData();
      if(hasRole("developer"))renderPage("developer");else renderPage("access");
      toast(result.invitation_sent?"Invitation sent to "+result.email+". The recipient must accept it and set a password.":"Role provisioned for existing account "+result.email+". The user can sign in with existing credentials.");
    } else if(form.id==="system-control-form") {
      if(!hasRole("developer"))throw new Error("Developer access required.");
      const next=data.operating_state;
      if(!["active","frozen","suspended"].includes(next))throw new Error("Select a valid system state.");
      if(!data.maintenance_message||data.maintenance_message.trim().length<5)throw new Error("Enter a clear reason or maintenance notice.");
      const {error}=await db.from("system_controls").update({operating_state:next,maintenance_message:data.maintenance_message.trim(),updated_by:state.user.id,updated_at:new Date().toISOString()}).eq("id",1);if(error)throw error;
      recordActivity("system_control_changed","developer",{operating_state:next,reason:data.maintenance_message.trim()});
      toast("System state changed to "+next+".");
    } else if(form.id==="system-release-form") {
      if(!hasRole("developer"))throw new Error("Developer access required.");
      if(!/^[0-9]+\\.[0-9]+\\.[0-9]+$/.test(data.version))throw new Error("Use a semantic version such as 1.1.0.");
      const {error}=await db.from("system_releases").insert({version:data.version,title:data.title,release_notes:data.release_notes,commit_sha:data.commit_sha||null,release_status:"recorded",is_current:false,deployed_by:state.user.id});if(error)throw error;
      recordActivity("release_prepared","developer",{version:data.version,title:data.title});
      toast("Release "+data.version+" recorded. Deploy it through GitHub Actions before marking it current.");
    } else if(form.id==="provider-secrets-form") {
      if(!hasRole("developer"))throw new Error("Developer access required.");
      const names=["RESEND_API_KEY","RESEND_FROM_EMAIL","TWILIO_ACCOUNT_SID","TWILIO_AUTH_TOKEN","TWILIO_FROM_NUMBER","VAPID_PUBLIC_KEY","VAPID_PRIVATE_KEY","VAPID_SUBJECT","GITHUB_DEPLOY_TOKEN"];
      let saved=0;
      for(const name of names){const value=String(data[name]||"").trim();if(!value)continue;const {data:result,error}=await db.functions.invoke("slfa-notification-dispatch",{body:{action:"store-secret",name,value}});if(error)throw error;if(!result?.ok)throw new Error(result?.error||"Provider setting could not be saved.");saved+=1;}
      if(!saved)throw new Error("Enter at least one provider value to save.");
      recordActivity("provider_credentials_updated","developer",{fields_saved:saved});
      await refreshProviderStatus();toast(saved+" provider value(s) saved in encrypted Vault storage.");
    } else if(form.id==="notification-preferences-form") {
      const smsEnabled=data.sms_enabled==="on",phone=String(data.phone_e164||"").trim()||null;
      if(smsEnabled&&!phone)throw new Error("Enter a mobile number in international format before enabling SMS.");
      const {error}=await db.from("user_notification_preferences").upsert({user_id:state.user.id,email_enabled:data.email_enabled==="on",sms_enabled:smsEnabled,phone_e164:phone,push_enabled:data.push_enabled==="on",updated_at:new Date().toISOString()},{onConflict:"user_id"});if(error)throw error;
      recordActivity("notification_preferences_updated","notifications",{email_enabled:data.email_enabled==="on",sms_enabled:smsEnabled,push_enabled:data.push_enabled==="on"});
      toast("Notification preferences saved.");
    } else if(form.id==="match-event-form") {
      if(!eventCanRecord())throw new Error("Referee or administrator access is required.");
      const eventType=data.event_type;
      if(eventType==="correction"&&(!data.corrects_event_id||String(data.correction_reason||"").trim().length<10))throw new Error("A correction must select an original event and provide a reason of at least 10 characters.");
      if(eventType==="substitution"&&(!data.club_id||!data.player_id||!data.related_player_id))throw new Error("A substitution requires the club, outgoing player and incoming player.");
      const payload={match_id:data.match_id,event_type:eventType,period:data.period||null,minute:num(data.minute),added_minute:num(data.added_minute),club_id:data.club_id||null,player_id:data.player_id||null,related_player_id:data.related_player_id||null,corrects_event_id:data.corrects_event_id||null,correction_reason:String(data.correction_reason||"").trim()||null,description:String(data.description||"").trim()||null,recorded_by:state.user.id};
      const {error}=await db.from("match_events").insert(payload);if(error)throw error;
      toast("Match event recorded in the official timeline.");await loadData();renderPage("events");
    } else if(form.id==="competition-form") {
      const payload={name:data.name,competition_type:data.competition_type,season_label:data.season_label||null,governing_body:data.governing_body,max_named_substitutes:num(data.max_named_substitutes),max_substitutions:num(data.max_substitutions),substitution_opportunities:num(data.substitution_opportunities),allow_extra_time_substitute:data.allow_extra_time_substitute==="on",allow_return_substitutions:data.allow_return_substitutions==="on",team_sheet_deadline_minutes:num(data.team_sheet_deadline_minutes),referee_report_deadline_hours:num(data.referee_report_deadline_hours),commissioner_report_deadline_hours:num(data.commissioner_report_deadline_hours)};
      const result=data.competition_id
        ? await db.from("competitions").update(payload).eq("id",data.competition_id)
        : await db.from("competitions").insert({...payload,is_active:true});
      if(result.error)throw result.error;
      toast(data.competition_id?"Competition regulations updated.":"Competition created.");
    } else if(form.id==="membership-form") {
      const {error}=await db.rpc("assign_slfa_membership",{p_user_id:data.user_id,p_role:data.role,p_display_name:data.display_name||null,p_competition_id:data.competition_id||null,p_club_id:data.club_id||null});
      if(error)throw error;
      toast("Operational role assigned and access request approved.");
    } else if(form.id==="club-form") {
      const {data:created,error}=await db.from("clubs").insert({competition_id:data.competition_id,name:data.name,short_name:data.short_name||null,contact_email:data.contact_email||null,is_active:true}).select("*").single();if(error)throw error;
      if(fd.get("crest_file")?.size)await storeClubCrest(created.id,fd.get("crest_file"));
      toast("Club created and saved.");
    } else if(form.id==="club-crest-form") {
      await storeClubCrest(data.club_id,fd.get("crest_file"));
      toast("Club crest uploaded and linked to the club.");
    } else if(form.id==="official-accreditation-form") {
      const attachment=fd.get("accreditation_file");let documentPath=null;
      if(attachment?.size){if(attachment.size>10*1024*1024)throw new Error("Accreditation document must be 10 MB or smaller.");if(!["application/pdf","image/jpeg","image/png"].includes(attachment.type))throw new Error("Use PDF, JPG or PNG for accreditation evidence.");const safe=attachment.name.replace(/[^a-zA-Z0-9._-]/g,"_");documentPath=state.user.id+"/"+Date.now()+"_"+safe;const {error:uploadError}=await db.storage.from("slfa-official-documents").upload(documentPath,attachment,{contentType:attachment.type,upsert:false});if(uploadError)throw uploadError;}
      const payload={official_user_id:state.user.id,competition_id:data.competition_id||null,official_name:data.official_name.trim(),official_role:data.official_role,accreditation_number:data.accreditation_number.trim(),issuing_authority:data.issuing_authority.trim(),issued_on:data.issued_on||null,expires_on:data.expires_on,document_path:documentPath,status:"pending"};
      const {error}=await db.from("official_accreditations").insert(payload);if(error)throw error;
      toast("Accreditation submitted for SLFA verification.");
    } else if(form.id==="accreditation-review-form") {
      if(!isAdmin())throw new Error("Only authorised SLFA administrators can review accreditation.");
      const {error}=await db.from("official_accreditations").update({status:data.status,review_notes:data.review_notes.trim(),reviewed_by:state.user.id,reviewed_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",data.accreditation_id);if(error)throw error;
      toast("Official accreditation decision saved.");
    } else if(form.id==="match-form") {
      if(data.home_club_id===data.away_club_id)throw new Error("Home and away clubs must be different.");
      const payload={competition_id:data.competition_id,home_club_id:data.home_club_id,away_club_id:data.away_club_id,venue_id:data.venue_id||null,match_number:data.match_number||null,kickoff_at:dt(data.kickoff_at),status:"scheduled",referee_user_id:data.referee_user_id||null,commissioner_user_id:data.commissioner_user_id||null,created_by:state.user.id};
      const {error}=await db.from("matches").insert(payload);if(error)throw error;
      toast("Match scheduled.");
    } else if(form.id==="venue-form") {
      const {error}=await db.from("venues").insert({competition_id:data.competition_id,name:data.name,location:data.location||null,is_active:true});if(error)throw error;
      toast("Venue registered.");
    } else if(form.id==="appointment-form") {
      const m=byId(state.matches,data.match_id);
      const requiredRole=accreditationRoleForAppointment(data.official_role);
      if(requiredRole&&!validOfficialAccreditation(data.official_user_id,data.official_role,m?.competition_id))throw new Error("This official cannot be appointed: no current SLFA-verified accreditation matching the selected role and competition was found. Ask the official to submit credentials and obtain administrator approval first.");
      const {error}=await db.from("match_officials").insert({match_id:data.match_id,official_user_id:data.official_user_id,full_name:data.full_name,official_role:data.official_role,appointment_status:"appointed"});if(error)throw error;
      if(data.official_role==="referee"||data.official_role==="match_commissioner") {
        const fieldName=data.official_role==="referee"?"referee_user_id":"commissioner_user_id";
        const {error:updateError}=await db.from("matches").update({[fieldName]:data.official_user_id}).eq("id",data.match_id);if(updateError)throw updateError;
      }
      toast("Match official appointed.");
    } else if(form.id==="player-form") {
      const {error}=await db.from("players").insert({club_id:data.club_id,full_name:data.full_name,registration_number:data.registration_number||null,date_of_birth:data.date_of_birth||null,shirt_number:num(data.shirt_number),position:data.position||null,is_active:true});if(error)throw error;
      toast("Player registered.");
    } else if(form.id==="reopen-sheet-form") {
      if(!hasRole("super_admin"))throw new Error("Only the SLFA Super Admin can reopen an approved team sheet.");
      const {error}=await db.from("team_sheets").update({status:"returned_for_correction",amendment_reason:data.amendment_reason.trim(),locked_at:null}).eq("id",data.team_sheet_id);if(error)throw error;
      toast("Team sheet reopened for controlled correction. The reason is included in the audit trail.");
    } else if(form.id==="suspension-form") {
      const {error}=await db.from("player_suspensions").insert({player_id:data.player_id,competition_id:data.competition_id,starts_on:data.starts_on,ends_on:data.ends_on||null,reason:data.reason,created_by:state.user.id});if(error)throw error;
      toast("Player suspension recorded and eligibility restriction activated.");
    } else if(form.id==="team-sheet-form") {
      const starters=[...form.elements.starting_players.selectedOptions].map(o=>o.value);
      const subs=[...form.elements.sub_players.selectedOptions].map(o=>o.value);
      if(starters.length<7||starters.length>11)throw new Error("A team must list between 7 and 11 starting players.");
      if(starters.length<11&&!data.short_lineup_reason?.trim())throw new Error("Enter the reason for listing fewer than 11 starting players.");
      if(subs.length>15)throw new Error("The maximum permitted named substitutes is 15.");
      if(!starters.includes(data.captain_player_id))throw new Error("The team captain must be selected from the starting XI.");
      if(!starters.includes(data.goalkeeper_player_id))throw new Error("The goalkeeper must be selected from the starting XI.");
      if(new Set([...starters,...subs]).size!==starters.length+subs.length)throw new Error("A player cannot appear twice on the same team sheet.");
      const m=byId(state.matches,data.match_id);
      if(!m||![m.home_club_id,m.away_club_id].includes(data.club_id))throw new Error("Select a club taking part in the selected match.");
      const competition=byId(state.competitions,m.competition_id),maxSubs=Number(competition?.max_named_substitutes??12);
      if(subs.length>maxSubs)throw new Error("This competition permits up to "+maxSubs+" named substitutes.");
      const lines=[...starters.map(id=>({player_id:id,selection_type:"starting_xi",shirt_number:byId(state.players,id)?.shirt_number??null})),...subs.map(id=>({player_id:id,selection_type:"substitute",shirt_number:byId(state.players,id)?.shirt_number??null}))];
      let sheetId=data.team_sheet_id||null;
      if(sheetId) {
        const existing=byId(state.team_sheets,sheetId);
        if(!existing||existing.status!=="returned_for_correction")throw new Error("This team sheet is not open for correction.");
        if(!isAdmin()&&existing.submitted_by!==state.user.id)throw new Error("Only the submitting club manager can correct this team sheet.");
        const {error:sheetUpdateError}=await db.from("team_sheets").update({status:"returned_for_correction",captain_player_id:data.captain_player_id,goalkeeper_player_id:data.goalkeeper_player_id,head_coach_name:data.head_coach_name?.trim()||null,team_manager_name:data.team_manager_name?.trim()||null,assistant_coach_name:data.assistant_coach_name?.trim()||null,team_doctor_name:data.team_doctor_name?.trim()||null,physiotherapist_name:data.physiotherapist_name?.trim()||null,short_lineup_reason:data.short_lineup_reason?.trim()||null,late_reason:data.late_reason?.trim()||null,notes:data.notes||null}).eq("id",sheetId);
        if(sheetUpdateError)throw sheetUpdateError;
        const {error:deleteError}=await db.from("team_sheet_players").delete().eq("team_sheet_id",sheetId);if(deleteError)throw deleteError;
      } else {
        const {data:sheet,error}=await db.from("team_sheets").insert({match_id:data.match_id,club_id:data.club_id,submitted_by:state.user.id,status:"draft",captain_player_id:data.captain_player_id,goalkeeper_player_id:data.goalkeeper_player_id,head_coach_name:data.head_coach_name?.trim()||null,team_manager_name:data.team_manager_name?.trim()||null,assistant_coach_name:data.assistant_coach_name?.trim()||null,team_doctor_name:data.team_doctor_name?.trim()||null,physiotherapist_name:data.physiotherapist_name?.trim()||null,short_lineup_reason:data.short_lineup_reason?.trim()||null,late_reason:data.late_reason?.trim()||null,notes:data.notes||null}).select("id").single();
        if(error)throw error;sheetId=sheet.id;
      }
      const rows=lines.map(line=>({...line,team_sheet_id:sheetId}));
      const {error:playerError}=await db.from("team_sheet_players").insert(rows);if(playerError)throw playerError;
      const {error:updateError}=await db.from("team_sheets").update({status:"submitted",submitted_at:new Date().toISOString(),late_reason:data.late_reason?.trim()||null,referee_verified_by:null,referee_verified_at:null,referee_verification_notes:null,commissioner_checked_by:null,commissioner_checked_at:null,commissioner_check_notes:null}).eq("id",sheetId);
      if(updateError)throw updateError;
      if(file?.size){try{await saveAttachment(data.match_id,"team_sheet",file,{clubId:data.club_id});}catch(e){toast("Team sheet submitted, but evidence upload failed: "+errorMessage(e),"error");}}
      toast(data.team_sheet_id?"Corrected team sheet resubmitted.":"Electronic team sheet submitted.");
    } else if(form.id==="referee-form") {
      const payload={match_id:data.match_id,status:"submitted",actual_kickoff_at:dt(data.actual_kickoff_at),actual_fulltime_at:dt(data.actual_fulltime_at),half_time_home_score:num(data.half_time_home_score),half_time_away_score:num(data.half_time_away_score),full_time_home_score:num(data.full_time_home_score),full_time_away_score:num(data.full_time_away_score),match_summary:data.match_summary||null,referee_observations:data.referee_observations||null,late_reason:data.late_reason?.trim()||null,submitted_at:new Date().toISOString(),reviewed_by:null,reviewed_at:null};
      if(data.report_id) {
        const current=byId(state.referee_reports,data.report_id);if(!current||current.status!=="returned"||(!isGlobalAdmin()&&current.submitted_by!==state.user.id))throw new Error("This referee report is not open for correction by your account.");
        const {error}=await db.from("referee_reports").update(payload).eq("id",data.report_id);if(error)throw error;
      } else {
        const {error}=await db.from("referee_reports").insert({...payload,submitted_by:state.user.id});if(error)throw error;
      }
      if(file?.size){try{await saveAttachment(data.match_id,"referee",file);}catch(e){toast("Report submitted, but attachment failed: "+errorMessage(e),"error");}}
      toast(data.report_id?"Corrected referee report resubmitted.":"Referee report submitted.");
    } else if(form.id==="commissioner-form") {
      const payload={match_id:data.match_id,status:"submitted",arrival_time:dt(data.arrival_time),inspection_notes:data.inspection_notes||null,security_notes:data.security_notes||null,crowd_and_facility_notes:data.crowd_and_facility_notes||null,team_administration_notes:data.team_administration_notes||null,officials_performance_notes:data.officials_performance_notes||null,general_observations:data.general_observations||null,late_reason:data.late_reason?.trim()||null,submitted_at:new Date().toISOString(),reviewed_by:null,reviewed_at:null};
      if(data.report_id) {
        const current=byId(state.match_commissioner_reports,data.report_id);if(!current||current.status!=="returned"||(!isGlobalAdmin()&&current.submitted_by!==state.user.id))throw new Error("This commissioner report is not open for correction by your account.");
        const {error}=await db.from("match_commissioner_reports").update(payload).eq("id",data.report_id);if(error)throw error;
      } else {
        const {error}=await db.from("match_commissioner_reports").insert({...payload,submitted_by:state.user.id});if(error)throw error;
      }
      if(file?.size){try{await saveAttachment(data.match_id,"commissioner",file);}catch(e){toast("Report submitted, but attachment failed: "+errorMessage(e),"error");}}
      toast(data.report_id?"Corrected commissioner report resubmitted.":"Commissioner report submitted.");
    } else if(form.id==="incident-form") {
      const m=byId(state.matches,data.match_id);
      const roleSource=data.source_report;
      const {error}=await db.from("match_incidents").insert({match_id:data.match_id,reported_by:state.user.id,source_report:roleSource,incident_type:data.incident_type,minute:num(data.minute),severity:data.severity,disciplinary_status:"open",description:data.description});if(error)throw error;
      if(file?.size){try{await saveAttachment(data.match_id,"incident",file);}catch(e){toast("Incident logged, but evidence upload failed: "+errorMessage(e),"error");}}
      toast("Incident logged.");
    } else if(form.id==="review-form") {
      const {error}=await db.from("report_reviews").insert({match_id:data.match_id,report_type:data.report_type,report_id:data.report_id,reviewed_by:state.user.id,decision:data.decision,comments:data.comments||null});if(error)throw error;
      if(data.report_type==="team_sheet") {
        const statusMap={in_review:"under_review",accepted:"approved",returned:"returned_for_correction",referred:"referred",rejected:"rejected"};
        const {error:upErr}=await db.from("team_sheets").update({status:statusMap[data.decision]}).eq("id",data.report_id);if(upErr)throw upErr;
      } else if(data.report_type==="incident") {
        const statusMap={in_review:"under_review",accepted:"resolved",returned:"under_review",referred:"referred",rejected:"dismissed"};
        const {error:upErr}=await db.from("match_incidents").update({disciplinary_status:statusMap[data.decision]}).eq("id",data.report_id);if(upErr)throw upErr;
      } else if(isAdmin()) {
        const table=data.report_type==="referee"?"referee_reports":"match_commissioner_reports";
        const reportRows=data.report_type==="referee"?state.referee_reports:state.match_commissioner_reports;
        const report=reportRows.find(r=>r.id===data.report_id);
        const statusMap={in_review:"under_review",accepted:"reviewed",returned:"returned",referred:"referred",rejected:"rejected"};
        const newStatus=statusMap[data.decision];
        const {error:upErr}=await db.from(table).update({status:newStatus,reviewed_by:state.user.id,reviewed_at:new Date().toISOString()}).eq("id",data.report_id);if(upErr)throw upErr;
        if(data.report_type==="referee"&&data.decision==="accepted"&&report) {
          const {error:scoreError}=await db.from("matches").update({home_score:report.full_time_home_score,away_score:report.full_time_away_score,status:"completed"}).eq("id",report.match_id);
          if(scoreError)throw scoreError;
        }
      }
      toast("Review decision recorded.");
    }
    if(data.offline_draft_id)await deleteOfflineDraftRecord(data.offline_draft_id);
    recordActivity("form_completed",state.page,{form_id:form.id});
    closeModal();
    if(isGlobalAdmin()||hasRole("developer"))await kickNotificationDispatcher();
    await loadData(); renderPage(state.page);
  }
  async function signOut() { recordActivity("session_signed_out","auth",{}); await db.auth.signOut(); state.user=null;state.memberships=[]; showAuth(); }
  async function boot(session) {
    if(!session?.user){state.user=null;showAuth();return;}
    state.user=session.user;
    recordActivity("session_authenticated","auth",{email:session.user.email||null});
    try {
      const permitted=await loadData();
      if(!permitted) return;
      if(state.user.user_metadata?.slfa_invitation_setup_required===true && !state.user.user_metadata?.slfa_invitation_setup_completed_at) {
        openInvitePasswordSetup();
      }
    } catch(e) { console.error(e); toast("Could not load your account membership: "+errorMessage(e),"error"); showAuth("Your sign-in worked, but membership data could not be loaded."); }
  }
  $("#auth-switch").addEventListener("click",()=>{
    const signup=$("#auth-title").textContent!=="Create your account";
    $("#auth-title").textContent=signup?"Create your account":"Welcome back";
    $("#auth-mode-label").textContent=signup?"ACCOUNT REGISTRATION":"SECURE SIGN IN";
    $("#auth-description").textContent=signup?"Register with the email address approved by your organisation.":"Use your approved account to access assigned match operations.";
    $("#auth-submit").textContent=signup?"Create account":"Sign in";
    $("#auth-switch-copy").textContent=signup?"Already registered?":"Need an account?";
    $("#auth-switch").textContent=signup?"Sign in":"Create account";
    $("#auth-form").dataset.mode=signup?"signup":"signin";
    $("#auth-message").hidden=true;
  });
  $("#auth-form").addEventListener("submit",async e=>{
    e.preventDefault();const form=e.currentTarget;const fd=new FormData(form);const email=fd.get("email"),password=fd.get("password");
    const mode=form.dataset.mode||"signin";const btn=$("#auth-submit");btn.disabled=true;btn.textContent="Please wait…";
    try {
      if(mode==="signup"){
        const {data,error}=await db.auth.signUp({email,password});if(error)throw error;
        if(data.session) await boot(data.session); else showAuth("Registration received. Check your email for confirmation, then sign in. A system administrator must assign an SLFA role.");
      } else {
        const {data,error}=await db.auth.signInWithPassword({email,password});if(error)throw error;await boot(data.session);
      }
    } catch(err) {$("#auth-message").textContent=errorMessage(err);$("#auth-message").hidden=false;}
    finally {btn.disabled=false;btn.textContent=mode==="signup"?"Create account":"Sign in";}
  });
  $("#signout-button").addEventListener("click",signOut);
  $("#refresh-button").addEventListener("click",async()=>{recordActivity("workspace_refresh",state.page,{});try{await loadData();toast("Workspace refreshed.");}catch(e){toast(errorMessage(e),"error");}});
  $("#pending-refresh").addEventListener("click",async()=>{try{await loadData();}catch(e){toast(errorMessage(e),"error");}});
  if($("#maintenance-retry"))$("#maintenance-retry").addEventListener("click",async()=>{try{await loadData();}catch(e){toast(errorMessage(e),"error");}});
  $("#mobile-menu").addEventListener("click",()=>$("#sidebar").classList.toggle("open"));
  $("#main-nav").addEventListener("click",e=>{const b=e.target.closest("[data-page]");if(b){renderPage(b.dataset.page);if(b.dataset.page==="health")refreshTechnicalHealth().catch(err=>toast(errorMessage(err),"error"));$("#sidebar").classList.remove("open");}});
  $("#page-content").addEventListener("change",e=>{
    const filter=e.target.closest("[data-command-filter]");
    if(!filter)return;
    if(filter.dataset.commandFilter==="days")state.command_days=Number(filter.value)||14;
    if(filter.dataset.commandFilter==="competition")state.command_competition=filter.value||"all";
    renderPage("command");
  });
  $("#page-content").addEventListener("click",e=>{
    const b=e.target.closest("[data-page],[data-action]");if(!b)return;
    if(b.dataset.page){renderPage(b.dataset.page);return;}
    const a=b.dataset.action;
    if(state.user?.id)recordActivity("ui_action",state.page,{action:a,page_target:b.dataset.page||null,record_id:b.dataset.id||null,match_id:b.dataset.match||null});
    if(a==="resume-offline-draft")resumeOfflineDraft(b.dataset.id).catch(err=>toast(errorMessage(err),"error"));
    if(a==="delete-offline-draft")deleteOfflineDraft(b.dataset.id).catch(err=>toast(errorMessage(err),"error"));
    if(a==="refresh-tech-health")refreshTechnicalHealth().catch(err=>{state.technical_health_loading=false;toast(errorMessage(err),"error");renderPage("health");});
    if(a==="admin-refresh"){loadData().then(()=>renderPage("admin")).catch(err=>toast(errorMessage(err),"error"));}
    if(a==="provision-slfa-admin")openSLFAInvitation();
    if(a==="new-competition")newCompetition();if(a==="edit-competition")newCompetition(b.dataset.id);if(a==="new-club")newClub();if(a==="upload-club-crest")uploadClubCrest(b.dataset.id);if(a==="new-accreditation")newAccreditation();if(a==="review-accreditation")reviewAccreditation(b.dataset.id);if(a==="view-accreditation-document")viewAccreditationDocument(b.dataset.id).catch(err=>toast(errorMessage(err),"error"));if(a==="new-match")newMatch();if(a==="new-venue")newVenue();if(a==="new-appointment")newAppointment();if(a==="new-player")newPlayer();if(a==="print-team-sheet")printTeamSheet(b.dataset.id);if(a==="verify-team-sheet")verifyTeamSheet(b.dataset.id,b.dataset.stage,b.dataset.decision).catch(err=>toast(errorMessage(err),"error"));if(a==="new-team-sheet")newTeamSheet();if(a==="edit-returned-sheet")newTeamSheet(b.dataset.id);if(a==="new-referee-report")newRefereeReport();if(a==="edit-referee-report")newRefereeReport(b.dataset.id);if(a==="new-commissioner-report")newCommissionerReport();if(a==="edit-commissioner-report")newCommissionerReport(b.dataset.id);if(a==="new-incident")newIncident();if(a==="new-match-event")newMatchEvent();if(a==="review-record")reviewRecord(b.dataset.type,b.dataset.id,b.dataset.match);if(a==="view-evidence")viewEvidence(b.dataset.match).catch(err=>toast(errorMessage(err),"error"));if(a==="export-compliance")exportComplianceCsv();if(a==="export-command-centre")exportCommandCentreCsv();if(a==="new-suspension")newSuspension(b.dataset.player);if(a==="lift-suspension")setSuspensionStatus(b.dataset.suspension,"lifted").catch(err=>toast(errorMessage(err),"error"));if(a==="reopen-team-sheet")reopenTeamSheet(b.dataset.id);if(a==="assign-role")newMembership(b.dataset.user);if(a==="disable-membership")disableMembership(b.dataset.membership).catch(err=>toast(errorMessage(err),"error"));if(a==="reject-access")rejectAccessRequest(b.dataset.user).catch(err=>toast(errorMessage(err),"error"));if(a==="freeze-system")openSystemControl("frozen");if(a==="suspend-system")openSystemControl("suspended");if(a==="activate-system")openSystemControl("active");if(a==="prepare-release")openReleaseForm();if(a==="deploy-system")launchDeployment().catch(err=>toast(errorMessage(err),"error"));if(a==="mark-release-deployed")markReleaseDeployed(b.dataset.id).catch(err=>toast(errorMessage(err),"error"));if(a==="configure-providers")openProviderSettings();if(a==="generate-vapid")generateBrowserPushKeys().catch(err=>toast(errorMessage(err),"error"));if(a==="test-notifications")testNotificationProviders().catch(err=>toast(errorMessage(err),"error"));if(a==="retry-failed-notifications")retryFailedNotifications().catch(err=>toast(errorMessage(err),"error"));if(a==="dispatch-notifications")dispatchNotifications().catch(err=>toast(errorMessage(err),"error"));if(a==="load-more-operations")loadMoreDeveloperEvents().catch(err=>toast(errorMessage(err),"error"));if(a==="inspect-data")inspectDeveloperTable(b.dataset.table).catch(err=>toast(errorMessage(err),"error"));if(a==="inspect-data-page")inspectDeveloperTable(b.dataset.table,Number(b.dataset.offset||0)).catch(err=>toast(errorMessage(err),"error"));if(a==="inspect-operation")inspectOperation(b.dataset.index);if(a==="edit-notification-preferences")newNotificationPreferences();if(a==="enable-browser-push")enableBrowserPush().catch(err=>toast(errorMessage(err),"error"));
  });
  $("#modal-content").addEventListener("click",e=>{
    const saveButton=e.target.closest('[data-action="save-offline-draft"]');
    if(saveButton){
      const form=saveButton.closest("form.modal-form");
      if(!form)return;
      saveButton.disabled=true;
      saveOfflineDraft(form).then(()=>{
        closeModal();renderPage("offline");
        toast("Draft saved on this device. It has not been submitted to SLFA.");
      }).catch(error=>toast(errorMessage(error),"error")).finally(()=>{if(saveButton.isConnected)saveButton.disabled=false;});
      return;
    }
    if(e.target.closest('[data-action="close-modal"]'))closeModal();
  });
  $("#modal-content").addEventListener("submit",async e=>{
    if(!e.target.matches("form.modal-form"))return;e.preventDefault();
    if(offlineDraftFormIds.includes(e.target.id)&&!navigator.onLine){
      try{
        await saveOfflineDraft(e.target);
        closeModal();renderPage("offline");
        toast("Connection unavailable. Draft saved on this device; it has not been submitted.");
      }catch(error){toast(errorMessage(error),"error");}
      return;
    }
    const btn=e.target.querySelector('button[type="submit"]');btn.disabled=true;btn.textContent="Saving…";
    try{await submitForm(e.target);}catch(err){toast(errorMessage(err),"error");}
    finally{if(btn.isConnected){btn.disabled=false;btn.textContent="Save record";}}
  });
  db.auth.getSession().then(({data,error})=>{if(error){showAuth(errorMessage(error));return;}boot(data.session);});
  db.auth.onAuthStateChange((_event,session)=>{if(!session){state.user=null;state.memberships=[];showAuth();}});
})();
/* PWA install, offline status and service-worker registration. */
(() => {
  let deferredInstallPrompt = null;
  const installButtons = ["#pwa-install-auth","#pwa-install-top"]
    .map(selector => document.querySelector(selector)).filter(Boolean);
  const networkStatus = document.querySelector("#pwa-network-status");
  function updateNetworkStatus() {
    if (!networkStatus) return;
    const online = navigator.onLine;
    networkStatus.classList.toggle("is-offline", !online);
    networkStatus.innerHTML = online ? "<i></i> Connected" : "<i></i> Offline";
  }
  function showInstallHelp() {
    const dialog = document.querySelector("#app-modal");
    const content = document.querySelector("#modal-content");
    if (!dialog || !content) {
      window.alert("To install: open your browser menu and choose Install app or Add to Home Screen.");
      return;
    }
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const steps = ios
      ? "<ol><li>Open this page in Safari.</li><li>Tap the Share button.</li><li>Choose <strong>Add to Home Screen</strong>.</li><li>Tap <strong>Add</strong>.</li></ol>"
      : "<ol><li>Open the browser menu (⋮).</li><li>Choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li><li>Confirm the installation.</li></ol>";
    content.innerHTML = '<div class="modal-head"><div><p class="eyebrow">PHONE INSTALLATION</p><h2>Install SLFA Match Operations</h2><p>Use the application from your phone home screen.</p></div><button class="modal-close" type="button" data-action="close-modal">×</button></div><div class="pwa-help">'+steps+'<p>Installation creates an app-style shortcut. Sign-in and server submissions still require internet. While signed in, you can save team-sheet and official-report form drafts locally, then resume and submit them when online. Files are not saved in local drafts.</p></div>';
    if (!dialog.open) dialog.showModal();
  }
  async function installApp() {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      installButtons.forEach(button => button.hidden = true);
      return;
    }
    if (window.matchMedia("(display-mode: standalone)").matches || navigator.standalone) {
      if (window.showToast) window.showToast("SLFA Match Operations is already installed.");
      else showInstallHelp();
      return;
    }
    showInstallHelp();
  }
  installButtons.forEach(button => button.addEventListener("click", installApp));
  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    deferredInstallPrompt = event;
    installButtons.forEach(button => button.hidden = false);
  });
  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    installButtons.forEach(button => button.hidden = true);
  });
  window.addEventListener("online", updateNetworkStatus);
  window.addEventListener("online",()=>{if(state.user?.id)refreshOfflineDrafts().catch(error=>console.warn("Offline draft refresh:",error));});
  window.addEventListener("offline", updateNetworkStatus);
  updateNetworkStatus();
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js", { scope: "./" })
        .then(registration => registration.update().catch(() => {}))
        .catch(error => console.warn("PWA service worker registration failed:", error));
    });
  }
})();
