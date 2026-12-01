(function () {
  "use strict";
  var nt = !!window.SLFA_CONFIG;
  var cfg = nt ? window.SLFA_CONFIG : window.SLFA_FINANCE_CONFIG;
  var client = window.__SLFA_ASSURANCE_CLIENT__ || (window.supabase && cfg ? window.supabase.createClient(cfg.url, cfg.key) : null);
  var nav = document.getElementById("nav"), root = document.getElementById("view");
  var role = null, user = null, profile = null, data = {}, busy = false, currentView = null, notificationChannel = null, notificationChannelUid = null;
  var appKey = nt ? "NATIONAL_TEAMS" : "FINANCE";
  if (!client || !nav || !root || !cfg) return;

  function esc(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
  function short(v) { return v ? String(v).slice(0, 8) : "—"; }
  function money(v,c) { return (c || "SLE") + " " + Number(v || 0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2}); }
  function dt(v) { if (!v) return "—"; var d = new Date(v); return isNaN(d.getTime()) ? esc(v) : d.toLocaleString(); }
  function date(v) { if (!v) return "—"; var d = new Date(v); return isNaN(d.getTime()) ? esc(v) : d.toLocaleDateString(); }
  function pill(v) { var s = String(v || "unknown").toLowerCase(); return '<span class="sw-pill sw-'+esc(s)+'">'+esc(s.replace(/_/g," "))+'</span>'; }
  function roles(list) { return list.indexOf(role) >= 0; }
  function setNote(msg,bad) {
    var el = document.getElementById("swNote");
    if (!el) return;
    el.textContent = msg || "";
    el.className = "sw-note" + (bad ? " bad" : "");
  }
  function css() {
    if (document.getElementById("slfa-workflow-css")) return;
    var s = document.createElement("style"); s.id = "slfa-workflow-css";
    s.textContent =
      "#slfaWorkflow{color:#172b3c}" +
      "#slfaWorkflow .sw-hero{padding:22px 24px;border-radius:18px;background:linear-gradient(125deg,#102b4e,#176047);color:white;margin-bottom:15px}" +
      "#slfaWorkflow .sw-hero h1{font-size:clamp(22px,4vw,30px);margin:0 0 7px}" +
      "#slfaWorkflow .sw-hero p{font-size:13px;line-height:1.6;color:#e1edf0;margin:0;max-width:850px}" +
      "#slfaWorkflow .sw-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:12px 0}" +
      "#slfaWorkflow .sw-card,#slfaWorkflow .sw-panel{background:white;border:1px solid #e0e8ee;border-radius:14px;padding:15px;margin:12px 0;min-width:0}" +
      "#slfaWorkflow .sw-card small{display:block;color:#66788a;font-size:12px}#slfaWorkflow .sw-card strong{display:block;font-size:24px;margin-top:5px}" +
      "#slfaWorkflow .sw-panel h2{font-size:17px;margin:0 0 5px}#slfaWorkflow .sw-sub{font-size:12px;color:#66788a;margin:0 0 13px;line-height:1.5}" +
      "#slfaWorkflow .sw-tabs{display:flex;gap:7px;overflow:auto;padding:3px 0 8px;margin:8px 0}" +
      "#slfaWorkflow .sw-tabs button{border:1px solid #d7e1e9;border-radius:99px;background:white;color:#29465b;padding:8px 12px;font-size:12px;font-weight:700;white-space:nowrap}" +
      "#slfaWorkflow .sw-tabs button.active{background:#173e5c;color:white}" +
      "#slfaWorkflow .sw-form{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;align-items:end}" +
      "#slfaWorkflow label{display:flex;flex-direction:column;gap:5px;font-size:11px;color:#52677a;font-weight:700}" +
      "#slfaWorkflow input,#slfaWorkflow select,#slfaWorkflow textarea{min-width:0;width:100%;padding:9px 10px;border:1px solid #cad6df;border-radius:8px;background:white;color:#172b3c;font:inherit;font-size:13px}" +
      "#slfaWorkflow textarea{min-height:65px;resize:vertical}#slfaWorkflow .sw-wide{grid-column:1/-1}" +
      "#slfaWorkflow .sw-btn{border:0;border-radius:8px;padding:9px 12px;background:#123e5c;color:white;font-size:12px;font-weight:800;cursor:pointer;margin:2px}" +
      "#slfaWorkflow .sw-btn.alt{background:#eaf0f4;color:#29465b}#slfaWorkflow .sw-btn.warn{background:#8b2c2c;color:white}" +
      "#slfaWorkflow .sw-actions{display:flex;flex-wrap:wrap;gap:4px;align-items:center}" +
      "#slfaWorkflow .sw-table{width:100%;overflow:auto}#slfaWorkflow table{border-collapse:collapse;width:100%;min-width:650px;font-size:12px}" +
      "#slfaWorkflow th,#slfaWorkflow td{padding:9px 10px;border-bottom:1px solid #edf1f4;text-align:left;vertical-align:middle}#slfaWorkflow th{font-size:10px;color:#65788a;text-transform:uppercase;letter-spacing:.05em}" +
      "#slfaWorkflow .sw-pill{display:inline-block;padding:4px 8px;border-radius:99px;background:#e9eff4;color:#41566b;font-size:10px;font-weight:800;text-transform:uppercase}" +
      "#slfaWorkflow .sw-approved,#slfaWorkflow .sw-published,#slfaWorkflow .sw-verified,#slfaWorkflow .sw-paid,#slfaWorkflow .sw-matched{background:#dcfce7;color:#166534}" +
      "#slfaWorkflow .sw-rejected,#slfaWorkflow .sw-exception,#slfaWorkflow .sw-not_cleared{background:#fee2e2;color:#991b1b}" +
      "#slfaWorkflow .sw-submitted,#slfaWorkflow .sw-pending,#slfaWorkflow .sw-draft{background:#fef3c7;color:#854d0e}" +
      "#slfaWorkflow .sw-empty{padding:12px;color:#687b8d;font-size:13px}#slfaWorkflow .sw-note{padding:9px 11px;border-radius:9px;margin:10px 0;background:#e8f5ee;color:#166534;font-size:13px}#slfaWorkflow .sw-note.bad{background:#fff0f0;color:#991b1b}" +
      "#slfaWorkflow .sw-record{padding:10px 0;border-top:1px solid #edf1f4;display:flex;justify-content:space-between;gap:10px;align-items:center}#slfaWorkflow .sw-record:first-child{border-top:0}#slfaWorkflow .sw-record small{display:block;color:#65788a;margin-top:3px;font-size:11px}" +
      "#slfaWorkflow .sw-muted{color:#64778a;font-size:11px;line-height:1.5;margin-top:9px}" +
      "@media(max-width:780px){#slfaWorkflow .sw-grid{grid-template-columns:repeat(2,minmax(0,1fr))}#slfaWorkflow .sw-form{grid-template-columns:repeat(2,minmax(0,1fr))}}" +
      "@media(max-width:520px){#slfaWorkflow .sw-form{grid-template-columns:1fr}#slfaWorkflow .sw-grid{gap:7px}#slfaWorkflow .sw-card{padding:12px}#slfaWorkflow .sw-record{align-items:flex-start;flex-direction:column}}";
    document.head.appendChild(s);
  }
  function injectNav() {
    if (!role) return;
    if (nt && ['DEVELOPER','NT_SYSTEM_ADMIN'].indexOf(role) >= 0 &&
        !nav.querySelector('[data-page="broadcast-centre"]')) {
      var bc = document.createElement("button");
      bc.type = "button"; bc.dataset.page = "broadcast-centre"; bc.textContent = "Broadcast Centre";
      bc.addEventListener("click", openBroadcastCentre); nav.appendChild(bc);
    }
    if (role !== "DEVELOPER" && !nav.querySelector('[data-page="workflow-centre"]')) {
      var b = document.createElement("button");
      b.type = "button"; b.dataset.page = "workflow-centre"; b.textContent = "Operations Workflow";
      b.addEventListener("click", openCentre); nav.appendChild(b);
    }
  }
  function removeNav() {
    ['workflow-centre','broadcast-centre'].forEach(function (key) {
      var b = nav.querySelector('[data-page="'+key+'"]'); if (b) b.remove();
    });
  }
  function clearNtNotificationRealtime() {
    if (notificationChannel) {
      try { client.removeChannel(notificationChannel); } catch (_) {}
      notificationChannel = null;
      notificationChannelUid = null;
    }
  }
  function ensureNtNotificationRealtime() {
    if (!nt || !user || !role || !client.channel) return;
    if (notificationChannel && notificationChannelUid === user.id) return;
    clearNtNotificationRealtime();
    notificationChannelUid = user.id;
    notificationChannel = client.channel('nt-slfa-notifications-'+user.id)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'slfa_notifications',
        filter: 'recipient_id=eq.'+user.id
      }, function () {
        if (currentView === 'alerts') renderAlerts();
      }).subscribe();
  }
  var navObserver = new MutationObserver(function () { injectNav(); });
  navObserver.observe(nav,{childList:true});

  async function identify() {
    var s = await client.auth.getSession();
    user = s.data && s.data.session && s.data.session.user;
    role = null; profile = null;
    if (!user) { removeNav(); clearNtNotificationRealtime(); return false; }
    var p = await client.from("user_profiles").select("id,email,full_name,system_role,status").eq("id",user.id).maybeSingle();
    if (p.error) throw p.error;
    profile = p.data;
    if (profile && String(profile.status).toLowerCase() === "active" && profile.system_role === "DEVELOPER") role = "DEVELOPER";
    else if (profile && String(profile.status).toLowerCase() === "active" && profile.system_role === "SUPER_ADMIN") role = nt ? "NT_SYSTEM_ADMIN" : "FINANCE_ADMIN";
    else if (profile && String(profile.status).toLowerCase() === "active") {
      var a = await client.from("slfa_module_access").select("role_key,access_status").eq("user_id",user.id).eq("application_key",appKey).maybeSingle();
      if (a.error) throw a.error;
      if (a.data && a.data.access_status === "ACTIVE") role = a.data.role_key;
    }
    if (role) injectNav(); else removeNav();
    if (nt && role) ensureNtNotificationRealtime();
    else if (!nt || !role) clearNtNotificationRealtime();
    return true;
  }
  async function fetchRows(table,columns,order) {
    var q = client.from(table).select(columns || "*");
    if (order) q = q.order(order,{ascending:false});
    var r = await q;
    if (r.error) throw r.error;
    return r.data || [];
  }
  async function load(table,columns,order) {
    try { data[table] = await fetchRows(table,columns,order); data[table+"Error"] = null; }
    catch(e) { data[table] = []; data[table+"Error"] = e.message; }
    return data[table];
  }
  function table(headers,rows) {
    if (!rows.length) return '<div class="sw-empty">No records to display yet.</div>';
    return '<div class="sw-table"><table><thead><tr>'+headers.map(function(x){return "<th>"+esc(x)+"</th>";}).join("")+'</tr></thead><tbody>'+rows.join("")+'</tbody></table></div>';
  }
  function stat(label,value) { return '<div class="sw-card"><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong></div>'; }
  function options(list,label,value) {
    return '<option value="">Select '+esc(label)+'</option>'+list.map(function(x){return '<option value="'+esc(x[value])+'">'+esc(x[label])+'</option>';}).join("");
  }
  function field(name,label,type,extra) {
    if (type === "select") return '<label>'+esc(label)+'<select name="'+name+'" required>'+(extra||"")+'</select></label>';
    if (type === "textarea") return '<label>'+esc(label)+'<textarea name="'+name+'" '+(extra||"")+' required></textarea></label>';
    return '<label>'+esc(label)+'<input name="'+name+'" type="'+type+'" '+(extra||"")+' required></label>';
  }
  function fileInput(name,label,accept,required) {
    return '<label>'+esc(label)+'<input name="'+esc(name)+'" type="file" accept="'+esc(accept)+'" '+(required?'required':'')+'></label>';
  }
  async function uploadEvidence(bucket,folder,file) {
    if(!file || !file.size) throw new Error("Choose a supporting document file.");
    var max=bucket==="nt-confidential-documents"?10*1024*1024:15*1024*1024;
    if(file.size>max) throw new Error("The selected file exceeds the storage limit.");
    var allowed=bucket==="nt-confidential-documents"
      ? ["application/pdf","image/jpeg","image/png"]
      : ["application/pdf","image/jpeg","image/png","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","application/vnd.openxmlformats-officedocument.wordprocessingml.document"];
    if(allowed.indexOf(file.type)<0) throw new Error("Use an allowed PDF, JPEG, PNG, Word or Excel document type.");
    var safeName=String(file.name||"evidence").replace(/[^a-zA-Z0-9._-]+/g,"_").slice(-90);
    var objectPath=folder+"/"+user.id+"/"+Date.now()+"_"+safeName;
    var result=await client.storage.from(bucket).upload(objectPath,file,{cacheControl:"3600",upsert:false,contentType:file.type});
    if(result.error) throw result.error;
    return result.data.path;
  }
  function form(id,fields,submit) {
    return '<form class="sw-form" id="'+id+'">'+fields.join("")+'<div><button type="submit" class="sw-btn">'+esc(submit)+'</button></div></form>';
  }
  async function openEvidence(bucket,objectPath) {
    if(!objectPath) throw new Error("No evidence file is recorded for this item.");
    var result=await client.storage.from(bucket).createSignedUrl(objectPath,300);
    if(result.error) throw result.error;
    if(!result.data||!result.data.signedUrl) throw new Error("A temporary secure link could not be created.");
    window.location.assign(result.data.signedUrl);
  }
  function shell(title,desc,tab,tabs) {
    currentView = tab || null;
    css();
    document.getElementById("pageTitle").textContent = "Operations Workflow";
    root.innerHTML = '<div id="slfaWorkflow"><div class="sw-hero"><h1>'+esc(title)+'</h1><p>'+esc(desc)+'</p></div><div id="swNote"></div><div class="sw-tabs">'+tabs.map(function(t){return '<button type="button" data-swtab="'+t[0]+'" class="'+(tab===t[0]?"active":"")+'">'+esc(t[1])+'</button>';}).join("")+'</div><div id="swBody"></div></div>';
    Array.prototype.forEach.call(root.querySelectorAll("[data-swtab]"),function(b){
      b.addEventListener("click",function(){ run(function(){ if(b.dataset.swtab==="alerts") renderAlerts(); else if(nt) renderNT(b.dataset.swtab); else renderFinance(b.dataset.swtab); }); });
    });
  }
  function body(html) { var b = document.getElementById("swBody"); if (b) b.innerHTML = html; }
  function run(fn) {
    if (busy) return;
    busy = true;
    Promise.resolve().then(fn).catch(function(e){setNote(e.message || String(e),true);}).finally(function(){busy=false;});
  }
  function bindForm(id,callback) {
    var f = document.getElementById(id);
    if (f) f.addEventListener("submit",function(e){e.preventDefault();run(function(){return callback(Object.fromEntries(new FormData(f).entries()));});});
  }
  function clickActions(callback) {
    Array.prototype.forEach.call(root.querySelectorAll("[data-sw]"),function(b){
      b.addEventListener("click",function(){run(function(){return callback(b.dataset.sw,b.dataset.id,b);});});
    });
  }

  async function loadNT() {
    await Promise.all([
      load("nt_teams","id,team_name,team_category"),
      load("nt_events","id,event_title,team_id,start_date,country,status"),
      load("nt_players","id,player_name,position,player_status"),
      load("nt_squads","id,name,team_id,event_id,competition,season,status,created_by,approved_by,approved_at,workflow_note","created_at"),
      load("nt_squad_members","id,squad_id,player_id,selection_status,availability"),
      load("nt_callups","id,event_id,player_id,selection_status,created_at","created_at")
    ]);
    if (roles(["NT_SYSTEM_ADMIN","NT_TEAM_MANAGER","NT_COACH"])) {
      await Promise.all([load("nt_callup_responses","id,callup_id,player_id,response,response_at,reason","created_at"),load("nt_squad_workflow_decisions","id,squad_id,previous_status,new_status,decision_note,actor_id,occurred_at","occurred_at")]);
    }
    if (role === "NT_SYSTEM_ADMIN") await load("nt_player_eligibility","id,player_id,review_status,identity_verified,dob_verified,expiry_date,evidence_path");
    if (role === "NT_MEDICAL_OFFICER") await load("nt_medical_clearances","id,event_id,player_id,clearance_status,assessment_date,reviewed_at,evidence_path");
    if (roles(["NT_SYSTEM_ADMIN","NT_LOGISTICS_OFFICER"])) {
      await Promise.all([
        load("nt_travel_documents","id,player_id,staff_id,document_type,expiry_date,verified,evidence_path"),
        load("nt_travel_records","id,event_id,player_id,staff_id,origin,destination,departure_at,arrival_at,booking_reference,visa_status,created_by")
      ]);
    }
  }
  function player(id) { var x=(data.nt_players||[]).find(function(r){return r.id===id;});return x?x.player_name:short(id); }
  function team(id) { var x=(data.nt_teams||[]).find(function(r){return r.id===id;});return x?x.team_name:short(id); }
  function event(id) { var x=(data.nt_events||[]).find(function(r){return r.id===id;});return x?x.event_title:short(id); }
  function squad(id) { var x=(data.nt_squads||[]).find(function(r){return r.id===id;});return x?x.name:short(id); }
  async function renderNT(tab) {
    tab = tab || "overview";
    currentView = tab;
    var ntTabs=[["overview","Overview"],["squads","Squads"],["callups","Call-ups"],["history","History"],["alerts","Alerts"]]; if(role==="NT_SYSTEM_ADMIN") ntTabs.splice(3,0,["eligibility","Eligibility"]); if(role==="NT_MEDICAL_OFFICER") ntTabs.splice(3,0,["medical","Medical clearance"]); if(roles(["NT_SYSTEM_ADMIN","NT_LOGISTICS_OFFICER"])) ntTabs.splice(3,0,["travel","Travel readiness"]); shell("National Teams readiness workflow","Prepare event-specific squads, verify player eligibility, record call-up responses and track independent approvals. Medical and safeguarding content remains limited to its designated roles.",tab,ntTabs);
    body('<div class="sw-empty">Loading national-team records…</div>');
    await loadNT();
    var squads=data.nt_squads||[], members=data.nt_squad_members||[], calls=data.nt_callups||[];
    if (tab === "overview") {
      body('<div class="sw-grid">'+stat("Teams",(data.nt_teams||[]).length)+stat("Players",(data.nt_players||[]).length)+stat("Squads awaiting approval",squads.filter(function(s){return String(s.status).toLowerCase()==="submitted";}).length)+stat("Outstanding call-ups",calls.filter(function(c){return c.selection_status==="INVITED";}).length)+'</div>'+
        '<div class="sw-panel"><h2>Squad pipeline</h2><p class="sw-sub">Submission, independent approval and publication are separate decisions. Eligibility evidence is checked before approval.</p>'+
        (squads.length?squads.map(function(s){return '<div class="sw-record"><div><strong>'+esc(s.name)+'</strong><small>'+esc(team(s.team_id))+' · '+esc(s.competition||"No assignment")+' · '+members.filter(function(m){return m.squad_id===s.id;}).length+' players</small></div>'+pill(s.status)+'</div>';}).join(""):'<div class="sw-empty">No squads created.</div>')+'</div>'+
        '<div class="sw-panel"><h2>Role-specific checks</h2><p class="sw-sub">This panel reports permitted workflow counts only; it does not reveal clinical notes or safeguarding case contents.</p>'+
        (role==="NT_SYSTEM_ADMIN"?"Eligibility records loaded: "+(data.nt_player_eligibility||[]).length+".":"")+
        (role==="NT_MEDICAL_OFFICER"?"Medical clearance records loaded: "+(data.nt_medical_clearances||[]).length+".":"")+
        (roles(["NT_SYSTEM_ADMIN","NT_LOGISTICS_OFFICER"])?"Travel document records loaded: "+(data.nt_travel_documents||[]).length+".":"")+
        '</div>');
      return;
    }
    if (tab === "eligibility" && role === "NT_SYSTEM_ADMIN") {
      var elig=data.nt_player_eligibility||[];
      var ehtml='<div class="sw-panel"><h2>Register player eligibility review</h2><p class="sw-sub">Use official documentary evidence. Approval records that identity and date of birth were checked and stores an evidence reference.</p>'+
        form("swNewEligibility",[
          field("player_id","Player","select",options(data.nt_players||[],"player_name","id")),
          field("nationality","Nationality","text"),
          field("eligibility_basis","Eligibility basis / rule","text"),
          fileInput("evidence_file","Official eligibility evidence (PDF/JPG/PNG)","application/pdf,image/jpeg,image/png",true)
        ],"Create eligibility review")+'</div>'+
        '<div class="sw-panel"><h2>Eligibility cases</h2>'+table(["Player","Nationality","Basis","Identity","DOB","Expiry","Status","Action"],elig.map(function(x){
          var expired=x.expiry_date&&new Date(x.expiry_date)<new Date(new Date().toDateString());
          var a=(x.evidence_path?'<button class="sw-btn alt" data-sw="view-eligibility-evidence" data-id="'+x.id+'">View evidence</button>':'')+'<button class="sw-btn" data-sw="review-eligibility" data-id="'+x.id+'">Record review</button>';
          return '<tr><td>'+esc(player(x.player_id))+'</td><td>'+esc(x.nationality||"—")+'</td><td>'+esc(x.eligibility_basis||"—")+'</td><td>'+pill(x.identity_verified?"verified":"pending")+'</td><td>'+pill(x.dob_verified?"verified":"pending")+'</td><td>'+esc(date(x.expiry_date))+(expired?' · EXPIRED':'')+'</td><td>'+pill(expired?"expired":x.review_status)+'</td><td>'+a+'</td></tr>';
        }))+'</div>';
      body(ehtml);
      bindForm("swNewEligibility",async function(d){
        var evidencePath=await uploadEvidence("nt-confidential-documents","identity",d.evidence_file);delete d.evidence_file;
        d.evidence_path=evidencePath;d.review_status="pending";d.identity_verified=false;d.dob_verified=false;
        var r=await client.from("nt_player_eligibility").insert(d);if(r.error)throw r.error;
        await renderNT("eligibility");setNote("Eligibility review case created.");
      });
      clickActions(async function(action,id){
        var x=elig.find(function(y){return y.id===id;});if(!x)throw new Error("Eligibility case not found.");
        if(action==="view-eligibility-evidence")return openEvidence("nt-confidential-documents",x.evidence_path);
        if(action!=="review-eligibility")return;
        var approve=window.confirm("Have you checked official identity and date-of-birth documents, and confirmed the player's eligibility basis? Select OK to approve or Cancel to reject.");
        if(approve){
          if(!x.evidence_path)throw new Error("The uploaded private identity evidence is missing. Upload the official document before approving eligibility.");
          var up=await client.from("nt_player_eligibility").update({identity_verified:true,dob_verified:true,review_status:"approved"}).eq("id",id);
          if(up.error)throw up.error;
        }else{
          var reason=window.prompt("Enter the reason for rejecting / returning this eligibility case.");
          if(!reason)throw new Error("A decision reason is required.");
          var up2=await client.from("nt_player_eligibility").update({review_status:"rejected",notes:reason}).eq("id",id);
          if(up2.error)throw up2.error;
        }
        await renderNT("eligibility");setNote("Eligibility decision recorded.");
      });
      return;
    }
    if (tab === "medical" && role === "NT_MEDICAL_OFFICER") {
      var medical=data.nt_medical_clearances||[];
      var mhtml='<div class="sw-panel"><h2>Open a medical clearance assessment</h2><p class="sw-sub">Only authorised medical officers can view and update event-specific clearance statuses. Clinical notes remain in the restricted clinical-record area.</p>'+
        form("swNewMedical",[
          field("event_id","National-team event","select",options(data.nt_events||[],"event_title","id")),
          field("player_id","Player","select",options(data.nt_players||[],"player_name","id")),
          field("assessment_date","Assessment date","date"),
          fileInput("evidence_file","Supporting medical evidence (optional at pending stage)","application/pdf,image/jpeg,image/png",false)
        ],"Create pending assessment")+'</div>'+
        '<div class="sw-panel"><h2>Medical clearance register</h2>'+table(["Player","Event","Assessment date","Clearance status","Update"],medical.map(function(x){
          return '<tr><td>'+esc(player(x.player_id))+'</td><td>'+esc(event(x.event_id))+'</td><td>'+esc(date(x.assessment_date))+'</td><td>'+pill(x.clearance_status)+'</td><td>'+(x.evidence_path?'<button class="sw-btn alt" data-sw="view-medical-evidence" data-id="'+x.id+'">View evidence</button><br>':'')+'<select data-clearance="'+x.id+'"><option value="">Choose status</option><option value="CLEARED">Cleared</option><option value="CONDITIONALLY_CLEARED">Conditionally cleared</option><option value="NOT_CLEARED">Not cleared</option><option value="PENDING">Pending</option></select><label class="sw-muted">Attach evidence for clearance<input type="file" data-med-file="'+x.id+'" accept="application/pdf,image/jpeg,image/png"></label><button class="sw-btn" data-sw="update-medical" data-id="'+x.id+'">Save</button></td></tr>';
        }))+'</div>';
      body(mhtml);
      bindForm("swNewMedical",async function(d){
        if(medical.some(function(x){return x.event_id===d.event_id&&x.player_id===d.player_id;}))throw new Error("A clearance record already exists for this player and event.");
        d.clearance_status="PENDING";d.reviewed_by=user.id;
        if(d.evidence_file&&d.evidence_file.size)d.evidence_path=await uploadEvidence("nt-confidential-documents","medical",d.evidence_file);
        delete d.evidence_file;
        var r=await client.from("nt_medical_clearances").insert(d);if(r.error)throw r.error;
        await renderNT("medical");setNote("Medical assessment record created.");
      });
      clickActions(async function(action,id){
        var current=medical.find(function(x){return x.id===id;});
        if(action==="view-medical-evidence")return openEvidence("nt-confidential-documents",current&&current.evidence_path);
        if(action!=="update-medical")return;
        var select=root.querySelector('[data-clearance="'+id+'"]');
        if(!select||!select.value)throw new Error("Choose a clearance status.");
        var evidenceFile=root.querySelector('[data-med-file="'+id+'"]');
        var existing=medical.find(function(x){return x.id===id;});
        var evidencePath=existing&&existing.evidence_path||null;
        if(evidenceFile&&evidenceFile.files&&evidenceFile.files[0])evidencePath=await uploadEvidence("nt-confidential-documents","medical",evidenceFile.files[0]);
        var update={clearance_status:select.value,reviewed_by:user.id,reviewed_at:new Date().toISOString()};
        if(evidencePath)update.evidence_path=evidencePath;
        var r=await client.from("nt_medical_clearances").update(update).eq("id",id);
        if(r.error)throw r.error;
        await renderNT("medical");setNote("Medical clearance status updated.");
      });
      return;
    }
    if (tab === "travel" && roles(["NT_SYSTEM_ADMIN","NT_LOGISTICS_OFFICER"])) {
      var docs=data.nt_travel_documents||[],trips=data.nt_travel_records||[];
      var thtml='<div class="sw-panel"><h2>Register player travel document</h2><p class="sw-sub">Do not enter passport numbers into the public interface. Store the scanned document in the approved private storage area and record only its private evidence reference.</p>'+
        form("swNewTravelDoc",[
          field("player_id","Player","select",options(data.nt_players||[],"player_name","id")),
          field("document_type","Document type","select",'<option value="PASSPORT">Passport</option><option value="VISA">Visa</option><option value="OTHER">Other travel document</option>'),
          field("expiry_date","Expiry date","date"),
          fileInput("evidence_file","Private travel document scan","application/pdf,image/jpeg,image/png",true)
        ],"Save unverified document")+'</div>'+
        '<div class="sw-panel"><h2>Travel document verification</h2>'+table(["Player","Document type","Expiry","Verification","Action"],docs.map(function(x){
          var action=(x.evidence_path?'<button class="sw-btn alt" data-sw="view-travel-evidence" data-id="'+x.id+'">View evidence</button>':'')+(!x.verified?'<button class="sw-btn" data-sw="verify-travel-doc" data-id="'+x.id+'">Verify document</button>':"Verified");
          return '<tr><td>'+esc(player(x.player_id))+'</td><td>'+esc(x.document_type)+'</td><td>'+esc(date(x.expiry_date))+'</td><td>'+pill(x.verified?"verified":"pending")+'</td><td>'+action+'</td></tr>';
        }))+'</div>'+
        '<div class="sw-panel"><h2>Create event travel record</h2>'+form("swNewTrip",[
          field("event_id","Event","select",options(data.nt_events||[],"event_title","id")),
          field("player_id","Player","select",options(data.nt_players||[],"player_name","id")),
          field("origin","Departure location","text"),
          field("destination","Destination","text"),
          field("booking_reference","Booking reference","text")
        ],"Save travel record")+'</div>'+
        '<div class="sw-panel"><h2>Visa and travel readiness</h2>'+table(["Player","Event","Origin","Destination","Visa status","Update"],trips.map(function(x){
          return '<tr><td>'+esc(player(x.player_id))+'</td><td>'+esc(event(x.event_id))+'</td><td>'+esc(x.origin||"—")+'</td><td>'+esc(x.destination||"—")+'</td><td>'+pill(x.visa_status)+'</td><td><select data-visa="'+x.id+'"><option value="">Choose status</option><option value="APPROVED">Approved</option><option value="NOT_REQUIRED">Not required</option><option value="PENDING">Pending</option><option value="REJECTED">Rejected</option><option value="EXPIRED">Expired</option></select><button class="sw-btn" data-sw="update-visa" data-id="'+x.id+'">Save</button></td></tr>';
        }))+'</div>';
      body(thtml);
      bindForm("swNewTravelDoc",async function(d){
        var evidencePath=await uploadEvidence("nt-confidential-documents","travel",d.evidence_file);
        var r=await client.from("nt_travel_documents").insert({player_id:d.player_id,document_type:d.document_type,expiry_date:d.expiry_date,evidence_path:evidencePath,verified:false});
        if(r.error)throw r.error;
        await renderNT("travel");setNote("Travel document saved as unverified.");
      });
      bindForm("swNewTrip",async function(d){
        d.created_by=user.id;d.visa_status="PENDING";
        var r=await client.from("nt_travel_records").insert(d);if(r.error)throw r.error;
        await renderNT("travel");setNote("Travel record created. Verify visa status when documentary checks are complete.");
      });
      clickActions(async function(action,id){
        if(action==="view-travel-evidence"){
          var docView=docs.find(function(x){return x.id===id;});
          return openEvidence("nt-confidential-documents",docView&&docView.evidence_path);
        }
        if(action==="verify-travel-doc"){
          var doc=docs.find(function(x){return x.id===id;});
          if(!doc||!window.confirm("Have you checked the original travel document and its expiry date?"))return;
          var r=await client.from("nt_travel_documents").update({verified:true}).eq("id",id);
          if(r.error)throw r.error;
        }else if(action==="update-visa"){
          var select=root.querySelector('[data-visa="'+id+'"]');
          if(!select||!select.value)throw new Error("Choose a visa status.");
          var r2=await client.from("nt_travel_records").update({visa_status:select.value}).eq("id",id);
          if(r2.error)throw r2.error;
        }
        await renderNT("travel");setNote("Travel readiness record updated.");
      });
      return;
    }
    if (tab === "squads") {
      var canEdit=roles(["NT_SYSTEM_ADMIN","NT_TEAM_MANAGER","NT_COACH"]);
      var html='<div class="sw-panel"><h2>Create draft squad</h2><p class="sw-sub">Add a roster before submitting the squad for independent approval.</p>';
      if(canEdit) html+=form("swNewSquad",[
        field("team_id","National team","select",options(data.nt_teams||[],"team_name","id")),
        field("event_id","National-team event","select",options(data.nt_events||[],"event_title","id")),
        field("name","Squad name","text"),
        field("competition","Competition / assignment","text"),
        field("season","Season","text")
      ],"Create squad");
      else html+='<div class="sw-empty">This role has no squad-editing permission.</div>';
      html+='</div><div class="sw-panel"><h2>Add player to draft squad</h2>';
      if(canEdit) html+=form("swAddMember",[
        field("squad_id","Draft squad","select",options(squads.filter(function(s){return ["draft","rejected"].indexOf(String(s.status).toLowerCase())>=0;}),"name","id")),
        field("player_id","Player","select",options(data.nt_players||[],"player_name","id")),
        field("selection_status","Squad position","select",'<option value="selected">Selected</option><option value="reserve">Reserve</option>')
      ],"Add player");
      html+='</div><div class="sw-panel"><h2>Approval and publication</h2>'+table(["Squad","Team","Players","Status","Actions"],squads.map(function(s){
        var st=String(s.status).toLowerCase(),a=[];
        if(canEdit&&["draft","rejected"].indexOf(st)>=0)a.push('<button class="sw-btn" data-sw="submit-squad" data-id="'+s.id+'">Submit</button>');
        if(role==="NT_SYSTEM_ADMIN"&&st==="submitted"&&s.created_by!==user.id)a.push('<button class="sw-btn" data-sw="approve-squad" data-id="'+s.id+'">Approve</button><button class="sw-btn warn" data-sw="reject-squad" data-id="'+s.id+'">Return</button>');
        if(role==="NT_SYSTEM_ADMIN"&&st==="approved"&&s.approved_by!==user.id)a.push('<button class="sw-btn" data-sw="publish-squad" data-id="'+s.id+'">Publish</button>');
        return '<tr><td>'+esc(s.name)+'</td><td>'+esc(team(s.team_id))+'</td><td>'+members.filter(function(m){return m.squad_id===s.id;}).length+'</td><td>'+pill(st)+'</td><td><div class="sw-actions">'+a.join("")+'</div></td></tr>';
      }))+'</div>';
      body(html);
      bindForm("swNewSquad",async function(d){
        d.created_by=user.id;d.status="draft";
        var r=await client.from("nt_squads").insert(d);if(r.error)throw r.error;
        await renderNT("squads");setNote("Draft squad created.");
      });
      bindForm("swAddMember",async function(d){
        d.availability="unknown";
        var r=await client.from("nt_squad_members").insert(d);if(r.error)throw r.error;
        await renderNT("squads");setNote("Player added to the draft squad.");
      });
      clickActions(async function(action,id){
        var s=squads.find(function(x){return x.id===id;});if(!s)throw new Error("Squad record not found.");
        var update={};
        if(action==="submit-squad")update={status:"submitted",workflow_note:window.prompt("Submission note (optional)")||"Submitted for independent review"};
        if(action==="approve-squad")update={status:"approved",workflow_note:window.prompt("Approval note (optional)")||"Approved"};
        if(action==="reject-squad"){var reason=window.prompt("Reason for returning this squad (required)");if(!reason)throw new Error("A return reason is required.");update={status:"rejected",workflow_note:reason};}
        if(action==="publish-squad")update={status:"published",workflow_note:window.prompt("Publication note (optional)")||"Published"};
        var r=await client.from("nt_squads").update(update).eq("id",id);if(r.error)throw r.error;
        await renderNT("squads");setNote("Squad status updated. The database recorded the decision and notification.");
      });
      return;
    }
    if (tab === "callups") {
      var canInvite=roles(["NT_SYSTEM_ADMIN","NT_TEAM_MANAGER","NT_COACH"]);
      var html='<div class="sw-panel"><h2>Issue player call-up</h2><p class="sw-sub">Select a player and an existing event. Eligibility, medical clearance and travel checks remain the responsibility of their designated officers.</p>';
      if(canInvite)html+=form("swNewCallup",[
        field("event_id","Event","select",options(data.nt_events||[],"event_title","id")),
        field("player_id","Player","select",options(data.nt_players||[],"player_name","id"))
      ],"Issue call-up");
      html+='</div><div class="sw-panel"><h2>Call-up responses</h2>'+table(["Player","Event","Invitation","Response","Action"],calls.map(function(c){
        var r=(data.nt_callup_responses||[]).find(function(x){return x.callup_id===c.id;});
        var action=roles(["NT_SYSTEM_ADMIN","NT_TEAM_MANAGER"])&&c.selection_status==="INVITED"?'<select data-call-response="'+c.id+'"><option value="">Select response</option><option value="accepted">Accepted</option><option value="declined">Declined</option><option value="withdrawn">Withdrawn</option></select><button class="sw-btn" data-sw="save-response" data-id="'+c.id+'">Save</button>':"—";
        return '<tr><td>'+esc(player(c.player_id))+'</td><td>'+esc(event(c.event_id))+'</td><td>'+pill(c.selection_status)+'</td><td>'+esc(r?r.response:"Awaiting response")+'</td><td><div class="sw-actions">'+action+'</div></td></tr>';
      }))+'</div>';
      body(html);
      bindForm("swNewCallup",async function(d){
        d.selected_by=user.id;d.selection_status="INVITED";
        if(calls.some(function(x){return x.event_id===d.event_id&&x.player_id===d.player_id;}))throw new Error("This player already has a call-up for this event.");
        var r=await client.from("nt_callups").insert(d);if(r.error)throw r.error;
        await renderNT("callups");setNote("Call-up issued.");
      });
      clickActions(async function(action,id){
        if(action!=="save-response")return;
        var c=calls.find(function(x){return x.id===id;});
        var sel=root.querySelector('[data-call-response="'+id+'"]');
        if(!c||!sel||!sel.value)throw new Error("Select a player response.");
        var ins=await client.from("nt_callup_responses").insert({callup_id:c.id,player_id:c.player_id,response:sel.value,response_at:new Date().toISOString(),recorded_by:user.id});
        if(ins.error)throw ins.error;
        var next=sel.value==="accepted"?"CONFIRMED":sel.value==="declined"?"DECLINED":"WITHDRAWN";
        var up=await client.from("nt_callups").update({selection_status:next,response_note:"Response recorded",responded_at:new Date().toISOString()}).eq("id",c.id);
        if(up.error)throw up.error;
        await renderNT("callups");setNote("Player response recorded.");
      });
      return;
    }
    await load("nt_squad_workflow_decisions","id,squad_id,previous_status,new_status,decision_note,actor_id,occurred_at","occurred_at");
    body('<div class="sw-panel"><h2>Squad decision history</h2>'+table(["Squad","From","To","Actor","Date","Reason"],(data.nt_squad_workflow_decisions||[]).map(function(x){return '<tr><td>'+esc(squad(x.squad_id))+'</td><td>'+pill(x.previous_status)+'</td><td>'+pill(x.new_status)+'</td><td>'+esc(short(x.actor_id))+'</td><td>'+esc(dt(x.occurred_at))+'</td><td>'+esc(x.decision_note||"—")+'</td></tr>';}))+'</div>'+
      '<div class="sw-panel"><h2>Pending call-ups</h2>'+table(["Player","Event","Status","Issued"],calls.filter(function(c){return c.selection_status==="INVITED";}).map(function(c){return '<tr><td>'+esc(player(c.player_id))+'</td><td>'+esc(event(c.event_id))+'</td><td>'+pill(c.selection_status)+'</td><td>'+esc(date(c.created_at))+'</td></tr>';}))+'</div>');
  }

  async function loadFinance() {
    await Promise.all([
      load("finance_procurement_requests","id,request_reference,department,request_title,justification,estimated_amount,currency,priority,request_status,requested_by,approved_by,approved_at,supplier_id","created_at"),
      load("finance_procurement_items","id,request_id,item_description,quantity,unit,estimated_unit_cost"),
      load("finance_procurement_quotes","id,procurement_request_id,supplier_id,quote_reference,amount,currency,conflict_declared,evidence_path"),
      load("finance_suppliers","id,supplier_name,supplier_status"),
      load("finance_purchase_orders","id,procurement_request_id,supplier_id,po_number,amount,currency,status,issued_by,issued_at"),
      load("finance_goods_receipts","id,purchase_order_id,received_at,quantity_received,condition,received_by,evidence_path,notes"),
      load("finance_supplier_invoices","id,invoice_number,supplier_id,purchase_order_id,invoice_date,due_date,amount,currency,invoice_status,created_by,verified_by,verified_at,supporting_document","created_at"),
      load("finance_payment_requests","id,invoice_id,supplier_id,project_id,amount,currency,purpose,status,requested_by,approved_by,paid_by,paid_at,payment_reference","created_at"),
      load("finance_payment_reconciliations","id,payment_request_id,statement_reference,statement_date,statement_amount,currency,reconciliation_status,submitted_by,reviewed_by,reviewed_at,review_note"),
      load("finance_budgets","id,fiscal_year,department,currency,total_amount,budget_status"),
      load("finance_budget_revisions","id,budget_id,revision_no,reason,previous_amount,revised_amount,status,requested_by,approved_by,approved_at")
    ]);
    if (roles(["FINANCE_ADMIN","PROCUREMENT_OFFICER","INTERNAL_AUDITOR","EXECUTIVE_APPROVER"])) {
      await load("finance_procurement_approvals","id,request_id,decision,comments,actor_id,occurred_at","occurred_at");
    }
    if (roles(["FINANCE_ADMIN","INTERNAL_AUDITOR","EXECUTIVE_APPROVER"])) {
      await load("finance_workflow_audit","id,entity_type,entity_id,event_key,previous_status,new_status,actor_id,occurred_at","occurred_at");
    }
  }
  function supplier(id){var x=(data.finance_suppliers||[]).find(function(y){return y.id===id;});return x?x.supplier_name:short(id);}
  function requestRef(id){var x=(data.finance_procurement_requests||[]).find(function(y){return y.id===id;});return x?x.request_reference:short(id);}
  function poRef(id){var x=(data.finance_purchase_orders||[]).find(function(y){return y.id===id;});return x?x.po_number:short(id);}
  function paymentPurpose(id){var x=(data.finance_payment_requests||[]).find(function(y){return y.id===id;});return x?x.purpose:short(id);}
  async function renderFinance(tab) {
    tab=tab||"overview";
    currentView = tab;
    shell("Finance and development control workflow","Follow procurement requests, quotations, purchase orders, delivery receipts, invoice verification, payment execution and independent reconciliation.",tab,[["overview","Overview"],["procurement","Procurement"],["payments","Invoices & Payments"],["budgets","Budgets"],["history","Workflow history"],["alerts","Alerts"]]);
    body('<div class="sw-empty">Loading finance records…</div>');
    await loadFinance();
    var req=data.finance_procurement_requests||[],orders=data.finance_purchase_orders||[],invoices=data.finance_supplier_invoices||[],payments=data.finance_payment_requests||[],recons=data.finance_payment_reconciliations||[];
    if(tab==="overview"){
      body('<div class="sw-grid">'+stat("Procurement requests",req.length)+stat("Awaiting approval",req.filter(function(x){return x.request_status==="SUBMITTED";}).length)+stat("Invoices awaiting verification",invoices.filter(function(x){return x.invoice_status==="SUBMITTED";}).length)+stat("Payments awaiting approval",payments.filter(function(x){return ["submitted","pending","pending_approval"].indexOf(x.status)>=0;}).length)+'</div>'+
      '<div class="sw-grid">'+stat("Purchase orders",orders.length)+stat("Issued POs",orders.filter(function(x){return x.status==="issued";}).length)+stat("Payments marked paid",payments.filter(function(x){return x.status==="paid";}).length)+stat("Reconciliation exceptions",recons.filter(function(x){return x.reconciliation_status==="EXCEPTION";}).length)+'</div>'+
      '<div class="sw-panel"><h2>Financial control sequence</h2><p class="sw-sub">A procurement request is submitted, independently approved, ordered, receipted and invoiced. Payment approval is separate from execution; reconciliation is independently reviewed.</p><div class="sw-muted">This application records the financial evidence. It does not initiate bank transfers or claim a live bank integration.</div></div>'+
      '<div class="sw-panel"><h2>Outstanding actions</h2>'+table(["Control stage","Open items"],[
        '<tr><td>Requests awaiting approval</td><td>'+req.filter(function(x){return x.request_status==="SUBMITTED";}).length+'</td></tr>',
        '<tr><td>Approved requests without PO</td><td>'+req.filter(function(x){return x.request_status==="APPROVED"&&!orders.some(function(p){return p.procurement_request_id===x.id;});}).length+'</td></tr>',
        '<tr><td>Invoices awaiting verification</td><td>'+invoices.filter(function(x){return x.invoice_status==="SUBMITTED";}).length+'</td></tr>',
        '<tr><td>Approved payments awaiting execution</td><td>'+payments.filter(function(x){return x.status==="approved";}).length+'</td></tr>',
        '<tr><td>Paid payments awaiting reconciliation</td><td>'+payments.filter(function(x){return x.status==="paid"&&!recons.some(function(y){return y.payment_request_id===x.id;});}).length+'</td></tr>'
      ])+'</div>');
      return;
    }
    if(tab==="procurement"){renderProcurement();return;}
    if(tab==="payments"){renderPayments();return;}
    if(tab==="budgets"){renderBudgets();return;}
    renderHistory();
  }
  function renderProcurement() {
    var req=data.finance_procurement_requests||[],orders=data.finance_purchase_orders||[];
    var canProc=roles(["FINANCE_ADMIN","PROCUREMENT_OFFICER"]);
    var html="";
    if(canProc){
      html+='<div class="sw-panel"><h2>New procurement request</h2>'+form("swNewRequest",[
        field("request_reference","Reference","text"),
        field("department","Department","text"),
        field("request_title","Request title","text"),
        field("estimated_amount","Estimated amount","number",'min="0.01" step="0.01"'),
        field("currency","Currency","select",'<option>SLE</option><option>USD</option><option>EUR</option><option>GBP</option>'),
        field("priority","Priority","select",'<option value="NORMAL">Normal</option><option value="URGENT">Urgent</option><option value="CRITICAL">Critical</option>'),
        field("justification","Business justification","textarea",'class="sw-wide"')
      ],"Save draft request")+'</div>'+
      '<div class="sw-panel"><h2>Add procurement line item</h2>'+form("swNewItem",[
        field("request_id","Draft request","select",options(req.filter(function(r){return ["DRAFT","REJECTED"].indexOf(r.request_status)>=0&&r.requested_by===user.id;}),"request_reference","id")),
        field("item_description","Item or service","text"),
        field("quantity","Quantity","number",'min="0.01" step="0.01"'),
        field("unit","Unit","text"),
        field("estimated_unit_cost","Estimated unit cost","number",'min="0" step="0.01"')
      ],"Add line item")+'</div>'+
      '<div class="sw-panel"><h2>Record supplier quotation</h2>'+form("swNewQuote",[
        field("procurement_request_id","Request","select",options(req.filter(function(r){return ["DRAFT","SUBMITTED"].indexOf(r.request_status)>=0;}),"request_reference","id")),
        field("supplier_id","Supplier","select",options((data.finance_suppliers||[]).filter(function(s){return s.supplier_status==="ACTIVE";}),"supplier_name","id")),
        field("quote_reference","Quotation reference","text"),
        field("amount","Quoted amount","number",'min="0.01" step="0.01"'),
        field("currency","Currency","select",'<option>SLE</option><option>USD</option><option>EUR</option><option>GBP</option>'),
        field("conflict_declared","Conflict of interest","select",'<option value="false">No conflict declared</option><option value="true">Conflict declared</option>'),
        fileInput("evidence_file","Supplier quotation document (PDF/JPG/PNG)","application/pdf,image/jpeg,image/png",true)
      ],"Save quotation")+'</div>';
    }
    html+='<div class="sw-panel"><h2>Procurement request approvals</h2>'+table(["Reference","Request","Department","Estimate","Status","Action"],req.map(function(r){
      var actions=[];
      if(canProc&&["DRAFT","REJECTED"].indexOf(r.request_status)>=0&&r.requested_by===user.id)actions.push('<button class="sw-btn" data-sw="submit-request" data-id="'+r.id+'">Submit</button>');
      if(roles(["FINANCE_ADMIN","EXECUTIVE_APPROVER"])&&r.request_status==="SUBMITTED"&&r.requested_by!==user.id){
        var qs=(data.finance_procurement_quotes||[]).filter(function(q){return q.procurement_request_id===r.id&&!q.conflict_declared;});
        var opt=qs.map(function(q){return '<option value="'+esc(q.supplier_id)+'">'+esc(supplier(q.supplier_id)+" · "+money(q.amount,q.currency))+'</option>';}).join("");
        actions.push('<select data-supplier="'+r.id+'"><option value="">Select non-conflicted quoted supplier</option>'+opt+'</select><button class="sw-btn" data-sw="approve-request" data-id="'+r.id+'">Approve</button><button class="sw-btn warn" data-sw="reject-request" data-id="'+r.id+'">Reject</button>');
      }
      return '<tr><td>'+esc(r.request_reference)+'</td><td>'+esc(r.request_title)+'</td><td>'+esc(r.department)+'</td><td>'+esc(money(r.estimated_amount,r.currency))+'</td><td>'+pill(r.request_status)+'</td><td><div class="sw-actions">'+actions.join("")+'</div></td></tr>';
    }))+'</div>';
    html+='<div class="sw-panel"><h2>Supplier quotation register</h2>'+table(["Request","Supplier","Quote reference","Amount","Currency","Conflict","Evidence"],(data.finance_procurement_quotes||[]).map(function(q){
      return '<tr><td>'+esc(requestRef(q.procurement_request_id))+'</td><td>'+esc(supplier(q.supplier_id))+'</td><td>'+esc(q.quote_reference||"—")+'</td><td>'+esc(money(q.amount,q.currency))+'</td><td>'+esc(q.currency)+'</td><td>'+pill(q.conflict_declared?"declared":"none")+'</td><td>'+(q.evidence_path?'<button class="sw-btn alt" data-sw="view-quote-evidence" data-id="'+q.id+'">View evidence</button>':"Missing")+'</td></tr>';
    }))+'</div>';
    html+='<div class="sw-panel"><h2>Purchase orders</h2>'+table(["PO","Request","Supplier","Amount","Status","Action"],orders.map(function(p){
      var a=canProc&&p.status==="draft"?'<button class="sw-btn" data-sw="issue-po" data-id="'+p.id+'">Issue PO</button>':"";
      return '<tr><td>'+esc(p.po_number)+'</td><td>'+esc(requestRef(p.procurement_request_id))+'</td><td>'+esc(supplier(p.supplier_id))+'</td><td>'+esc(money(p.amount,p.currency))+'</td><td>'+pill(p.status)+'</td><td>'+a+'</td></tr>';
    }))+'</div>';
    html+='<div class="sw-panel"><h2>Goods receipt register</h2>'+table(["PO","Date received","Quantity","Condition","Received by","Evidence"],(data.finance_goods_receipts||[]).map(function(g){
      return '<tr><td>'+esc((orders.find(function(p){return p.id===g.purchase_order_id;})||{}).po_number||short(g.purchase_order_id))+'</td><td>'+esc(dt(g.received_at))+'</td><td>'+esc(g.quantity_received)+'</td><td>'+pill(g.condition||"unknown")+'</td><td>'+esc(short(g.received_by))+'</td><td>'+(g.evidence_path?'<button class="sw-btn alt" data-sw="view-receipt-evidence" data-id="'+g.id+'">View evidence</button>':"Missing")+'</td></tr>';
    }))+'</div>';
    if(canProc){
      html+='<div class="sw-panel"><h2>Create purchase order</h2>'+form("swNewPO",[
        field("procurement_request_id","Approved request","select",options(req.filter(function(r){return r.request_status==="APPROVED"&&!orders.some(function(p){return p.procurement_request_id===r.id;});}),"request_reference","id")),
        field("supplier_id","Selected supplier","select",options(data.finance_suppliers||[],"supplier_name","id")),
        field("amount","Approved quotation amount","number",'min="0.01" step="0.01"'),
        field("currency","Currency","select",'<option>SLE</option><option>USD</option><option>EUR</option><option>GBP</option>')
      ],"Create draft PO")+'</div>'+
      '<div class="sw-panel"><h2>Record goods receipt</h2>'+form("swReceipt",[
        field("purchase_order_id","Issued purchase order","select",options(orders.filter(function(p){return p.status==="issued";}),"po_number","id")),
        field("quantity_received","Quantity received","number",'min="0.01" step="0.01"'),
        field("condition","Condition","select",'<option>GOOD</option><option>PARTIAL</option><option>DAMAGED</option>'),
        field("notes","Receipt note","text"),
        fileInput("evidence_file","Delivery / goods receipt evidence","application/pdf,image/jpeg,image/png",true)
      ],"Record goods receipt")+'</div>';
    }
    body(html);
    bindForm("swNewRequest",async function(d){d.estimated_amount=Number(d.estimated_amount);d.requested_by=user.id;d.request_status="DRAFT";var r=await client.from("finance_procurement_requests").insert(d);if(r.error)throw r.error;await renderFinance("procurement");setNote("Draft procurement request saved.");});
    bindForm("swNewItem",async function(d){d.quantity=Number(d.quantity);d.estimated_unit_cost=Number(d.estimated_unit_cost);var r=await client.from("finance_procurement_items").insert(d);if(r.error)throw r.error;await renderFinance("procurement");setNote("Line item added.");});
    bindForm("swNewQuote",async function(d){d.evidence_path=await uploadEvidence("finance-private-documents","procurement",d.evidence_file);delete d.evidence_file;d.amount=Number(d.amount);d.conflict_declared=d.conflict_declared==="true";var r=await client.from("finance_procurement_quotes").insert(d);if(r.error)throw r.error;await renderFinance("procurement");setNote("Supplier quotation saved.");});
    bindForm("swNewPO",async function(d){d.amount=Number(d.amount);var q=(data.finance_procurement_quotes||[]).find(function(x){return x.procurement_request_id===d.procurement_request_id&&x.supplier_id===d.supplier_id&&Number(x.amount)===d.amount&&x.currency===d.currency&&!x.conflict_declared;});if(!q)throw new Error("PO must match the approved supplier quotation.");d.po_number="PO-"+Date.now();d.status="draft";var r=await client.from("finance_purchase_orders").insert(d);if(r.error)throw r.error;await renderFinance("procurement");setNote("Draft purchase order created.");});
    bindForm("swReceipt",async function(d){d.evidence_path=await uploadEvidence("finance-private-documents","procurement",d.evidence_file);delete d.evidence_file;d.quantity_received=Number(d.quantity_received);d.received_by=user.id;var r=await client.from("finance_goods_receipts").insert(d);if(r.error)throw r.error;await renderFinance("procurement");setNote("Goods receipt recorded.");});
    clickActions(async function(a,id,b){
      var r;
      if(a==="submit-request")r=await client.from("finance_procurement_requests").update({request_status:"SUBMITTED"}).eq("id",id);
      else if(a==="approve-request"||a==="reject-request"){
        var s=root.querySelector('[data-supplier="'+id+'"]');
        var req0=req.find(function(x){return x.id===id;});
        var status0=a==="approve-request"?"APPROVED":"REJECTED";
        var update={request_status:status0};
        var decisionNote=window.prompt(status0==="REJECTED"?"Reason for rejecting this request (required):":"Approval note (optional):");
        if(status0==="REJECTED"&&!decisionNote)throw new Error("A rejection reason is required.");
        update.decision_note=decisionNote||null;
        if(status0==="APPROVED"){if(!s||!s.value)throw new Error("Choose a quoted supplier.");update.supplier_id=s.value;}
        r=await client.from("finance_procurement_requests").update(update).eq("id",id);
      } else if(a==="issue-po")r=await client.from("finance_purchase_orders").update({status:"issued"}).eq("id",id);
      else if(a==="view-quote-evidence"){
        var qv=(data.finance_procurement_quotes||[]).find(function(x){return x.id===id;});
        return openEvidence("finance-private-documents",qv&&qv.evidence_path);
      } else if(a==="view-receipt-evidence"){
        var gv=(data.finance_goods_receipts||[]).find(function(x){return x.id===id;});
        return openEvidence("finance-private-documents",gv&&gv.evidence_path);
      }
      if(r&&r.error)throw r.error;
      await renderFinance("procurement");setNote("Procurement workflow updated.");
    });
  }
  function renderPayments() {
    var invoices=data.finance_supplier_invoices||[],payments=data.finance_payment_requests||[],recons=data.finance_payment_reconciliations||[];
    var html='<div class="sw-panel"><h2>Supplier invoices</h2>'+table(["Invoice","Supplier","PO","Amount","Status","Action"],invoices.map(function(i){
      var a=[];
      if(roles(["FINANCE_ADMIN","ACCOUNTANT","PROCUREMENT_OFFICER"])&&i.invoice_status==="DRAFT"&&i.created_by===user.id)a.push('<button class="sw-btn" data-sw="submit-invoice" data-id="'+i.id+'">Submit</button>');
      if(roles(["FINANCE_ADMIN","ACCOUNTANT"])&&i.invoice_status==="SUBMITTED"&&i.created_by!==user.id)a.push('<button class="sw-btn" data-sw="verify-invoice" data-id="'+i.id+'">Verify</button><button class="sw-btn warn" data-sw="reject-invoice" data-id="'+i.id+'">Reject</button>');
      if(i.supporting_document)a.push('<button class="sw-btn alt" data-sw="view-invoice-evidence" data-id="'+i.id+'">View invoice</button>');
      return '<tr><td>'+esc(i.invoice_number)+'</td><td>'+esc(supplier(i.supplier_id))+'</td><td>'+esc(poRef(i.purchase_order_id))+'</td><td>'+esc(money(i.amount,i.currency))+'</td><td>'+pill(i.invoice_status)+'</td><td>'+a.join(" ")+'</td></tr>';
    }))+'</div>';
    if(roles(["FINANCE_ADMIN","ACCOUNTANT","PROCUREMENT_OFFICER"]))html+='<div class="sw-panel"><h2>Register supplier invoice</h2>'+form("swInvoice",[
      field("invoice_number","Invoice number","text"),
      field("supplier_id","Supplier","select",options(data.finance_suppliers||[],"supplier_name","id")),
      field("purchase_order_id","Issued purchase order","select",options((data.finance_purchase_orders||[]).filter(function(p){return p.status==="issued";}),"po_number","id")),
      field("invoice_date","Invoice date","date"),
      field("due_date","Due date","date"),
      field("amount","Invoice amount","number",'min="0.01" step="0.01"'),
      field("currency","Currency","select",'<option>SLE</option><option>USD</option><option>EUR</option><option>GBP</option>'),
      fileInput("supporting_file","Supplier invoice document","application/pdf,image/jpeg,image/png",true)
    ],"Save invoice draft")+'</div>';
    html+='<div class="sw-panel"><h2>Payment requests</h2>'+table(["Purpose","Supplier","Amount","Status","Action"],payments.map(function(p){
      var a=[];
      if(roles(["FINANCE_ADMIN","ACCOUNTANT"])&&["draft","rejected"].indexOf(p.status)>=0&&p.requested_by===user.id)a.push('<button class="sw-btn" data-sw="submit-payment" data-id="'+p.id+'">Submit</button>');
      if(roles(["EXECUTIVE_APPROVER"])&&["submitted","pending","pending_approval"].indexOf(p.status)>=0&&p.requested_by!==user.id)a.push('<button class="sw-btn" data-sw="approve-payment" data-id="'+p.id+'">Approve</button><button class="sw-btn warn" data-sw="reject-payment" data-id="'+p.id+'">Reject</button>');
      if(roles(["FINANCE_ADMIN","ACCOUNTANT"])&&p.status==="approved"&&p.requested_by!==user.id&&p.approved_by!==user.id)a.push('<button class="sw-btn" data-sw="pay-payment" data-id="'+p.id+'">Record payment</button>');
      if(p.status==="paid"&&!recons.some(function(x){return x.payment_request_id===p.id;})&&roles(["FINANCE_ADMIN","ACCOUNTANT"]))a.push('<button class="sw-btn" data-sw="reconcile" data-id="'+p.id+'">Submit reconciliation</button>');
      return '<tr><td>'+esc(p.purpose)+'</td><td>'+esc(supplier(p.supplier_id))+'</td><td>'+esc(money(p.amount,p.currency))+'</td><td>'+pill(p.status)+'</td><td><div class="sw-actions">'+a.join("")+'</div></td></tr>';
    }))+'</div>';
    if(roles(["FINANCE_ADMIN","ACCOUNTANT"]))html+='<div class="sw-panel"><h2>Create payment request from a verified invoice</h2>'+form("swPayment",[
      field("invoice_id","Verified invoice","select",options(invoices.filter(function(i){return i.invoice_status==="VERIFIED";}),"invoice_number","id")),
      field("purpose","Payment purpose","text")
    ],"Create payment draft")+'</div>';
    html+='<div class="sw-panel"><h2>Bank reconciliation review</h2>'+table(["Payment","Statement ref","Date","Amount","Status","Action"],recons.map(function(x){
      var a=roles(["FINANCE_ADMIN","INTERNAL_AUDITOR"])&&x.reconciliation_status==="SUBMITTED"&&x.submitted_by!==user.id?'<button class="sw-btn" data-sw="match-recon" data-id="'+x.id+'">Confirm match</button><button class="sw-btn warn" data-sw="flag-recon" data-id="'+x.id+'">Flag exception</button>':"";
      return '<tr><td>'+esc(paymentPurpose(x.payment_request_id))+'</td><td>'+esc(x.statement_reference)+'</td><td>'+esc(date(x.statement_date))+'</td><td>'+esc(money(x.statement_amount,x.currency))+'</td><td>'+pill(x.reconciliation_status)+'</td><td>'+a+'</td></tr>';
    }))+'</div>';
    body(html);
    bindForm("swInvoice",async function(d){var folder=role==="PROCUREMENT_OFFICER"?"procurement":"finance";d.supporting_document=await uploadEvidence("finance-private-documents",folder,d.supporting_file);delete d.supporting_file;d.amount=Number(d.amount);d.created_by=user.id;d.invoice_status="DRAFT";var r=await client.from("finance_supplier_invoices").insert(d);if(r.error)throw r.error;await renderFinance("payments");setNote("Supplier invoice draft saved.");});
    bindForm("swPayment",async function(d){var i=invoices.find(function(x){return x.id===d.invoice_id;});if(!i)throw new Error("Verified invoice not found.");var r=await client.from("finance_payment_requests").insert({invoice_id:i.id,supplier_id:i.supplier_id,amount:i.amount,currency:i.currency,purpose:d.purpose,requested_by:user.id,status:"draft",supporting_document:i.supporting_document});if(r.error)throw r.error;await renderFinance("payments");setNote("Payment draft created.");});
    clickActions(async function(a,id){
      var r;
      if(a==="view-invoice-evidence"){
        var iv=invoices.find(function(x){return x.id===id;});
        return openEvidence("finance-private-documents",iv&&iv.supporting_document);
      }
      if(a==="submit-invoice"||a==="verify-invoice"||a==="reject-invoice"){
        var st=a==="submit-invoice"?"SUBMITTED":a==="verify-invoice"?"VERIFIED":"REJECTED";
        r=await client.from("finance_supplier_invoices").update({invoice_status:st}).eq("id",id);
      } else if(a==="submit-payment")r=await client.from("finance_payment_requests").update({status:"submitted"}).eq("id",id);
      else if(a==="approve-payment"||a==="reject-payment")r=await client.from("finance_payment_requests").update({status:a==="approve-payment"?"approved":"rejected"}).eq("id",id);
      else if(a==="pay-payment"){
        var ref=window.prompt("Enter the bank transaction reference.");if(!ref)throw new Error("A bank/payment reference is required.");
        r=await client.from("finance_payment_requests").update({status:"paid",paid_by:user.id,paid_at:new Date().toISOString(),payment_reference:ref}).eq("id",id);
      } else if(a==="reconcile"){
        var ref2=window.prompt("Exact bank statement reference.");if(!ref2)throw new Error("Statement reference is required.");
        var amt=window.prompt("Statement amount.");if(amt===null||!isFinite(Number(amt)))throw new Error("Enter a valid statement amount.");
        var p=payments.find(function(x){return x.id===id;});
        r=await client.from("finance_payment_reconciliations").insert({payment_request_id:id,statement_reference:ref2,statement_date:new Date().toISOString().slice(0,10),statement_amount:Number(amt),currency:p.currency,submitted_by:user.id,reconciliation_status:"SUBMITTED"});
      } else if(a==="match-recon"||a==="flag-recon"){
        var note=window.prompt("Reviewer note (required).");if(!note)throw new Error("A reviewer note is required.");
        r=await client.from("finance_payment_reconciliations").update({reconciliation_status:a==="match-recon"?"MATCHED":"EXCEPTION",review_note:note}).eq("id",id);
      }
      if(r&&r.error)throw r.error;
      await renderFinance("payments");setNote("Invoice/payment workflow updated.");
    });
  }
  function renderBudgets() {
    var budgets=data.finance_budgets||[],revs=data.finance_budget_revisions||[];
    var html='<div class="sw-panel"><h2>Budget revision history</h2>'+table(["Budget","Revision","Reason","Previous","Revised","Status","Action"],revs.map(function(r){
      var b=budgets.find(function(x){return x.id===r.budget_id;}),a="";
      if(roles(["FINANCE_ADMIN","EXECUTIVE_APPROVER"])&&r.status==="pending"&&r.requested_by!==user.id)a='<button class="sw-btn" data-sw="approve-revision" data-id="'+r.id+'">Approve</button><button class="sw-btn warn" data-sw="reject-revision" data-id="'+r.id+'">Reject</button>';
      return '<tr><td>'+esc(b?b.department+" · "+b.fiscal_year:short(r.budget_id))+'</td><td>'+esc(r.revision_no)+'</td><td>'+esc(r.reason)+'</td><td>'+esc(money(r.previous_amount,b&&b.currency))+'</td><td>'+esc(money(r.revised_amount,b&&b.currency))+'</td><td>'+pill(r.status)+'</td><td>'+a+'</td></tr>';
    }))+'</div>';
    if(roles(["FINANCE_ADMIN","ACCOUNTANT"]))html+='<div class="sw-panel"><h2>Submit budget revision</h2>'+form("swRevision",[
      field("budget_id","Approved budget","select",options(budgets.filter(function(b){return b.budget_status==="APPROVED";}),"department","id")),
      field("revised_amount","New total amount","number",'min="0.01" step="0.01"'),
      field("reason","Reason for change","textarea",'class="sw-wide"')
    ],"Submit revision")+'</div>';
    html+='<div class="sw-panel"><h2>Current budgets</h2>'+table(["Fiscal year","Department","Funding source","Total","Status"],budgets.map(function(b){return '<tr><td>'+esc(b.fiscal_year)+'</td><td>'+esc(b.department)+'</td><td>'+esc(b.funding_source||"—")+'</td><td>'+esc(money(b.total_amount,b.currency))+'</td><td>'+pill(b.budget_status)+'</td></tr>';}))+'</div>';
    body(html);
    bindForm("swRevision",async function(d){var r=await client.from("finance_budget_revisions").insert({budget_id:d.budget_id,revised_amount:Number(d.revised_amount),reason:d.reason,requested_by:user.id,status:"pending"});if(r.error)throw r.error;await renderFinance("budgets");setNote("Budget revision submitted for independent approval.");});
    clickActions(async function(a,id){var r=await client.from("finance_budget_revisions").update({status:a==="approve-revision"?"approved":"rejected"}).eq("id",id);if(r.error)throw r.error;await renderFinance("budgets");setNote("Budget revision decision recorded.");});
  }
  function renderHistory() {
    var req=data.finance_procurement_requests||[],revs=data.finance_budget_revisions||[];
    body('<div class="sw-panel"><h2>Procurement decisions</h2>'+table(["Reference","Status","Requester","Approver","Date"],req.map(function(r){return '<tr><td>'+esc(r.request_reference)+'</td><td>'+pill(r.request_status)+'</td><td>'+esc(short(r.requested_by))+'</td><td>'+esc(short(r.approved_by))+'</td><td>'+esc(dt(r.approved_at))+'</td></tr>';}))+'</div>'+
      '<div class="sw-panel"><h2>Budget revision decisions</h2>'+table(["Budget","Revision","Status","Requester","Approver","Date"],revs.map(function(r){return '<tr><td>'+esc(short(r.budget_id))+'</td><td>'+esc(r.revision_no)+'</td><td>'+pill(r.status)+'</td><td>'+esc(short(r.requested_by))+'</td><td>'+esc(short(r.approved_by))+'</td><td>'+esc(dt(r.approved_at))+'</td></tr>';}))+'</div>'+
      '<div class="sw-panel"><h2>Payment and reconciliation history</h2>'+table(["Payment purpose","Status","Requested by","Approved by","Paid by","Paid at"],(data.finance_payment_requests||[]).map(function(p){return '<tr><td>'+esc(p.purpose)+'</td><td>'+pill(p.status)+'</td><td>'+esc(short(p.requested_by))+'</td><td>'+esc(short(p.approved_by))+'</td><td>'+esc(short(p.paid_by))+'</td><td>'+esc(dt(p.paid_at))+'</td></tr>';}))+'</div>'+
      (roles(["FINANCE_ADMIN","PROCUREMENT_OFFICER","INTERNAL_AUDITOR","EXECUTIVE_APPROVER"]) ? '<div class="sw-panel"><h2>Procurement approval decisions</h2><p class="sw-sub">Decision records are written by a database trigger in the same transaction as the approval or rejection.</p>'+table(["Request","Decision","Decision note","Actor","Time"],(data.finance_procurement_approvals||[]).map(function(x){return '<tr><td>'+esc(requestRef(x.request_id))+'</td><td>'+pill(x.decision)+'</td><td>'+esc(x.comments||"—")+'</td><td>'+esc(short(x.actor_id))+'</td><td>'+esc(dt(x.occurred_at))+'</td></tr>';}))+'</div>' : '')+
      (roles(["FINANCE_ADMIN","INTERNAL_AUDITOR","EXECUTIVE_APPROVER"]) ? '<div class="sw-panel"><h2>Financial workflow audit register</h2><p class="sw-sub">Metadata-only, database-generated record of status changes and receipts. Evidence documents and free-text justifications are not copied here.</p>'+table(["Entity","Record","Event","From","To","Actor","Time"],(data.finance_workflow_audit||[]).map(function(x){return '<tr><td>'+esc(x.entity_type)+'</td><td>'+esc(short(x.entity_id))+'</td><td>'+esc(x.event_key)+'</td><td>'+pill(x.previous_status||"—")+'</td><td>'+pill(x.new_status||"—")+'</td><td>'+esc(short(x.actor_id))+'</td><td>'+esc(dt(x.occurred_at))+'</td></tr>';}))+'</div>' : ''));
  }
  function safeNtActionUrl(value) {
    var raw = String(value || './index.html').trim();
    if (!raw || raw.indexOf('//') === 0 || /^[a-z][a-z0-9+.-]*:/i.test(raw)) return './index.html';
    try {
      var target = new URL(raw, window.location.href);
      if (target.origin !== window.location.origin) return './index.html';
      return target.href;
    } catch (_) { return './index.html'; }
  }

  async function publishNtBroadcast(event) {
    event.preventDefault();
    var form = document.getElementById('ntBroadcastForm');
    var status = document.getElementById('ntBroadcastStatus');
    var button = document.getElementById('ntBroadcastSubmit');
    if (!form || !status || !button) return;
    var title = document.getElementById('ntBroadcastTitle').value.trim();
    var message = document.getElementById('ntBroadcastBody').value.trim();
    var audience = document.getElementById('ntBroadcastAudience').value;
    var actionUrl = document.getElementById('ntBroadcastActionUrl').value.trim() || './index.html';
    if (title.length < 4 || !message) {
      status.textContent = 'Enter a title of at least 4 characters and a message.';
      return;
    }
    var select = document.getElementById('ntBroadcastAudience');
    var audienceLabel = select.options[select.selectedIndex].text;
    if (!window.confirm('Publish this official National Teams notification to '+audienceLabel+'?')) return;
    button.disabled = true;
    button.textContent = 'Publishing…';
    status.textContent = 'Saving the announcement and creating recipient notifications…';
    try {
      var result = await client.rpc('publish_nt_platform_broadcast', {
        p_title: title,
        p_body: message,
        p_audience_role: audience,
        p_action_url: actionUrl
      });
      if (result.error) throw result.error;
      var data = result.data || {};
      status.textContent = 'Published in the National Teams inbox. '+Number(data.in_app_recipients || 0)+' active account(s) received it.';
      form.reset();
      document.getElementById('ntBroadcastActionUrl').value = './index.html';
      await renderAlerts();
    } catch (error) {
      status.textContent = 'Notification was not published: '+(error.message || 'Check your access and connection.');
    } finally {
      button.disabled = false;
      button.textContent = 'Publish notification';
    }
  }

  async function loadNtBroadcastHistory() {
    var history = document.getElementById('ntBroadcastHistory');
    if (!history || !roles(['DEVELOPER','NT_SYSTEM_ADMIN'])) return;
    try {
      var result = await client.rpc('get_nt_platform_broadcast_history');
      if (result.error) throw result.error;
      var rows = result.data || [];
      history.innerHTML = rows.length ? rows.map(function (x) {
        var audience = String(x.audience_role || '').replace(/_/g,' ');
        var read = Number(x.read_count || 0);
        var total = Number(x.recipient_count || 0);
        return '<article class="sw-record"><div><strong>'+esc(x.title)+'</strong>'+
          '<small>'+esc(x.body)+'</small>'+
          '<small>'+esc(audience)+' · '+esc(dt(x.created_at))+'</small>'+
          '<small>'+read+' of '+total+' recipient(s) have read this notice.</small></div>'+
          '<span class="sw-pill">'+total+' sent in-app</span></article>';
      }).join('') : '<div class="sw-empty">No announcements have been published.</div>';
    } catch (error) {
      history.innerHTML = '<div class="sw-empty">Broadcast history is unavailable: '+esc(error.message || 'Check administrator access.')+'</div>';
    }
  }

  async function renderAlerts() {
    currentView = 'alerts';
    css();
    shell("Notifications and action reminders","Read official National Teams updates and operational notices. Each staff member sees only messages addressed to their account.","alerts",[["alerts","Alerts"]]);
    var isBroadcastAdmin = nt && roles(["DEVELOPER","NT_SYSTEM_ADMIN"]);
    var composer = isBroadcastAdmin ?
      '<div class="sw-panel"><h2>National Teams Broadcast Centre</h2>'+
        '<p class="sw-sub">Publish an official in-app announcement to all active National Teams accounts or one operational role. Only the Platform Owner and an MFA-verified National Teams System Administrator can publish.</p>'+
        '<form id="ntBroadcastForm" class="sw-form">'+
          '<label class="sw-wide">Notification title<input id="ntBroadcastTitle" maxlength="120" required placeholder="e.g. National team camp schedule published"></label>'+
          '<label class="sw-wide">Message<textarea id="ntBroadcastBody" maxlength="2000" required placeholder="Write the official announcement..."></textarea></label>'+
          '<label>Recipients<select id="ntBroadcastAudience">'+
            '<option value="ALL_STAFF">All active National Teams staff</option>'+
            '<option value="NT_SYSTEM_ADMIN">System Administrators</option>'+
            '<option value="NT_TEAM_MANAGER">Team Managers</option>'+
            '<option value="NT_COACH">Coaching staff</option>'+
            '<option value="NT_MEDICAL_OFFICER">Medical Officers</option>'+
            '<option value="NT_SAFEGUARDING_LEAD">Safeguarding Leads</option>'+
            '<option value="NT_LOGISTICS_OFFICER">Logistics Officers</option>'+
            '<option value="NT_EQUIPMENT_OFFICER">Equipment Officers</option>'+
          '</select></label>'+
          '<label>Open this page when tapped<input id="ntBroadcastActionUrl" maxlength="300" value="./index.html" placeholder="./index.html"></label>'+
          '<div class="sw-wide"><button class="sw-btn" type="submit" id="ntBroadcastSubmit">Publish notification</button> <span class="sw-muted">In-app delivery only; push, email and WhatsApp are not triggered by this broadcast.</span></div>'+
        '</form><div id="ntBroadcastStatus" class="sw-note" role="status" aria-live="polite"></div>'+
      '</div>'+
      '<div class="sw-panel"><h2>Broadcast history</h2><div id="ntBroadcastHistory"><div class="sw-empty">Loading broadcast history…</div></div></div>' : '';
    body(composer+'<div class="sw-panel"><h2>Your notifications</h2>'+
      '<p class="sw-sub">These notices are private to your signed-in account. New notifications refresh automatically while the app is open.</p>'+
      '<div id="ntNotificationList"><div class="sw-empty">Loading notifications…</div></div></div>');
    var r = await client.from("slfa_notifications")
      .select("id,title,body,category,read_at,created_at,metadata,broadcast_id,action_url")
      .eq("recipient_id",user.id)
      .order("created_at",{ascending:false})
      .limit(40);
    if (r.error) {
      var list = document.getElementById('ntNotificationList');
      if (list) list.innerHTML = '<div class="sw-empty">Notifications unavailable: '+esc(r.error.message)+'</div>';
    } else {
      var rows = r.data || [];
      var unread = rows.filter(function (x) { return !x.read_at; }).length;
      var list = document.getElementById('ntNotificationList');
      if (list) list.innerHTML = rows.length ? rows.map(function (x) {
        var action = x.action_url || (x.metadata && x.metadata.action_url) || '';
        var button = x.read_at
          ? (action ? '<a class="sw-btn alt" href="'+esc(safeNtActionUrl(action))+'">Open</a>' : '<span class="sw-pill">Read</span>')
          : '<button type="button" class="sw-btn" data-nt-notification-read="'+esc(x.id)+'" data-nt-notification-action="'+esc(action)+'">Mark read'+(action?' & open':'')+'</button>';
        return '<article class="sw-record"><div><strong>'+esc(x.title)+'</strong>'+
          '<small>'+esc(x.body)+'</small><small>'+esc(x.category || "system")+' · '+esc(dt(x.created_at))+'</small></div>'+
          '<div class="sw-actions">'+pill(x.read_at ? "read" : "unread")+' '+button+'</div></article>';
      }).join('') : '<div class="sw-empty">There are no notifications for this account yet.</div>';
      var note = document.getElementById('swNote');
      if (note) note.textContent = unread+' unread notification(s).';
      Array.prototype.forEach.call(root.querySelectorAll('[data-nt-notification-read]'),function(button) {
        button.addEventListener('click',async function() {
          button.disabled = true;
          try {
            var marked = await client.rpc('mark_nt_notification_read',{p_notification_id:button.getAttribute('data-nt-notification-read')});
            if (marked.error) throw marked.error;
            if (button.getAttribute('data-nt-notification-action')) {
              window.location.assign(safeNtActionUrl(button.getAttribute('data-nt-notification-action')));
              return;
            }
            await renderAlerts();
          } catch (error) {
            button.disabled = false;
            var note = document.getElementById('swNote');
            if (note) { note.textContent='Could not mark notification as read: '+(error.message || 'Try again.'); note.className='sw-note bad'; }
          }
        });
      });
    }
    if (isBroadcastAdmin) {
      var form = document.getElementById('ntBroadcastForm');
      if (form) form.addEventListener('submit',publishNtBroadcast);
      await loadNtBroadcastHistory();
    }
  }

  async function openBroadcastCentre() {
    try {
      await identify();
      if (!nt || !roles(['DEVELOPER','NT_SYSTEM_ADMIN'])) {
        throw new Error('Broadcast Centre access requires the Platform Owner or an MFA-verified National Teams System Administrator.');
      }
      await renderAlerts();
      var title = document.getElementById('pageTitle');
      if (title) title.textContent = 'National Teams Broadcast Centre';
    } catch (error) {
      css();
      root.innerHTML='<div id="slfaWorkflow"><div class="sw-panel"><h2>Broadcast Centre unavailable</h2><p>'+esc(error.message || String(error))+'</p></div></div>';
    }
  }
  async function openCentre() {
    try {
      await identify();
      if (!role || role==="DEVELOPER") {
        css();
        root.innerHTML='<div id="slfaWorkflow"><div class="sw-hero"><h1>Operations Workflow</h1><p>The technical owner account is deliberately separate from operational SLFA access. Sign in using an authorised staff account to manage records.</p></div></div>';
        document.getElementById("pageTitle").textContent="Operations Workflow";
        return;
      }
      if (nt) await renderNT("overview"); else await renderFinance("overview");
    } catch(e) {
      css(); root.innerHTML='<div id="slfaWorkflow"><div class="sw-panel"><h2>Workflow screen unavailable</h2><p>'+esc(e.message||String(e))+'</p></div></div>';
    }
  }
  client.auth.onAuthStateChange(function(){setTimeout(function(){identify().then(injectNav).catch(removeNav);},0);});
  identify().then(injectNav).catch(function(){removeNav();});
})();