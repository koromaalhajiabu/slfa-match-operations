(function () {
  "use strict";
  var cfg=window.SLFA_CONFIG;
  var client=window.__SLFA_COMMUNICATION_CLIENT__||(window.supabase&&cfg?window.supabase.createClient(cfg.url,cfg.key):null);
  var nav=document.getElementById("nav"),root=document.getElementById("view"),pageTitle=document.getElementById("pageTitle");
  var role=null,user=null,rows={players:[],events:[],teams:[],callups:[],responses:[],contacts:[],communications:[]},busy=false;
  if(!client||!nav||!root||!cfg)return;
  function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  function dt(v){if(!v)return "—";var d=new Date(v);return isNaN(d.getTime())?esc(v):d.toLocaleString();}
  function day(v){if(!v)return "—";var d=new Date(v+"T00:00:00");return isNaN(d.getTime())?esc(v):d.toLocaleDateString();}
  function pill(v){var s=String(v||"unknown").toLowerCase();return '<span class="nc-pill nc-'+esc(s)+'">'+esc(s.replace(/_/g," "))+'</span>';}
  function player(id){var p=rows.players.find(function(x){return x.id===id;});return p?p.player_name:"Unknown player";}
  function playerRow(id){return rows.players.find(function(x){return x.id===id;})||null;}
  function eventRow(id){return rows.events.find(function(x){return x.id===id;})||null;}
  function teamName(id){var t=rows.teams.find(function(x){return x.id===id;});return t?t.team_name:"Sierra Leone National Team";}
  function contactFor(id){return rows.contacts.find(function(x){return x.player_id===id;})||null;}
  function note(message,bad){var n=document.getElementById("ncNote");if(n){n.textContent=message||"";n.className="nc-note"+(bad?" bad":"");}}
  function css(){
    if(document.getElementById("nt-communications-css"))return;
    var s=document.createElement("style");s.id="nt-communications-css";
    s.textContent=[
      '#ntComms{color:#183226}',
      '#ntComms .nc-hero{padding:22px 24px;border-radius:18px;background:linear-gradient(120deg,#073d2d,#087447 72%,#236f54);color:white;margin-bottom:14px}',
      '#ntComms .nc-hero h1{margin:0 0 7px;color:white;font-size:clamp(22px,4vw,30px)}',
      '#ntComms .nc-hero p{margin:0;color:#d7e9df;font-size:13px;line-height:1.6}',
      '#ntComms .nc-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:12px 0}',
      '#ntComms .nc-stat,#ntComms .nc-panel{background:white;border:1px solid #dce9e1;border-radius:15px;padding:15px;margin:12px 0;min-width:0}',
      '#ntComms .nc-stat small{display:block;color:#64766c;font-size:12px}#ntComms .nc-stat strong{display:block;color:#073d2d;font-size:25px;margin-top:5px}',
      '#ntComms .nc-panel h2{font-size:17px;margin:0 0 6px;color:#073d2d}#ntComms .nc-sub{font-size:12px;line-height:1.55;color:#64766c;margin:0 0 13px}',
      '#ntComms .nc-note{padding:10px 12px;border-radius:9px;background:#e9f5ed;color:#17613f;margin:10px 0;font-size:12px}#ntComms .nc-note.bad{background:#fff0f0;color:#992d2d}',
      '#ntComms .nc-form{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:11px;align-items:end}',
      '#ntComms label{display:flex;flex-direction:column;gap:6px;color:#52677a;font-size:11px;font-weight:750}',
      '#ntComms input,#ntComms select{min-width:0;width:100%;padding:10px;border:1px solid #cad8ce;border-radius:9px;background:#fff;color:#183226;font:inherit;font-size:13px}',
      '#ntComms .nc-check{flex-direction:row;align-items:center;gap:8px}#ntComms .nc-check input{width:auto}',
      '#ntComms .nc-actions{display:flex;flex-wrap:wrap;gap:5px;min-width:230px}',
      '#ntComms .nc-btn{display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:8px;padding:8px 10px;background:#087447;color:white;text-decoration:none;font-size:11px;font-weight:800;cursor:pointer;margin:2px}',
      '#ntComms .nc-btn.alt{background:#eaf2ed;color:#174d35}#ntComms .nc-btn:focus-visible,#ntComms input:focus-visible,#ntComms select:focus-visible{outline:3px solid #a6d96a;outline-offset:2px}',
      '#ntComms .nc-table-wrap{width:100%;overflow:auto}#ntComms table{border-collapse:collapse;width:100%;min-width:850px;font-size:12px}',
      '#ntComms th,#ntComms td{padding:10px;border-bottom:1px solid #edf2ee;text-align:left;vertical-align:top}#ntComms th{font-size:10px;text-transform:uppercase;letter-spacing:.05em;color:#62766b}',
      '#ntComms .nc-pill{display:inline-block;padding:4px 8px;border-radius:99px;background:#e9eff4;color:#41566b;font-size:10px;font-weight:800;text-transform:uppercase}',
      '#ntComms .nc-verified,#ntComms .nc-sent_confirmed,#ntComms .nc-delivery_confirmed,#ntComms .nc-completed{background:#dcfce7;color:#166534}',
      '#ntComms .nc-failed,#ntComms .nc-no_answer{background:#fee2e2;color:#991b1b}#ntComms .nc-initiated,#ntComms .nc-follow_up_required{background:#fef3c7;color:#854d0e}',
      '#ntComms .nc-muted{color:#687b70;font-size:11px;line-height:1.5}',
      '#ntComms .nc-provider-link{display:flex;gap:5px;align-items:center;max-width:260px;margin-top:5px}#ntComms .nc-provider-link input{padding:7px;font-size:11px}',
      '@media(max-width:800px){#ntComms .nc-grid{grid-template-columns:repeat(2,minmax(0,1fr))}#ntComms .nc-form{grid-template-columns:repeat(2,minmax(0,1fr))}}',
      '@media(max-width:520px){#ntComms .nc-form{grid-template-columns:1fr}#ntComms .nc-hero{padding:17px}#ntComms .nc-panel{padding:12px}}'
    ].join("");
    document.head.appendChild(s);
  }
  async function identify(){
    var s=await client.auth.getSession();user=s.data&&s.data.session&&s.data.session.user;role=null;
    if(!user){removeNav();return false;}
    var p=await client.from("user_profiles").select("id,email,full_name,system_role,status").eq("id",user.id).maybeSingle();
    if(p.error)throw p.error;
    if(!p.data||String(p.data.status).toLowerCase()!=="active"){removeNav();return true;}
    if(p.data.system_role==="DEVELOPER"){removeNav();return true;}
    if(p.data.system_role==="SUPER_ADMIN")role="NT_SYSTEM_ADMIN";
    else{
      var a=await client.from("slfa_module_access").select("role_key,access_status").eq("user_id",user.id).eq("application_key","NATIONAL_TEAMS").eq("access_status","ACTIVE").maybeSingle();
      if(a.error)throw a.error;if(a.data)role=a.data.role_key;
    }
    if(["NT_SYSTEM_ADMIN","NT_TEAM_MANAGER"].indexOf(role)<0){removeNav();return true;}
    syncNav();return true;
  }
  function removeNav(){var b=nav.querySelector('[data-page="player-communications"]');if(b)b.remove();}
  function syncNav(){
    if(["NT_SYSTEM_ADMIN","NT_TEAM_MANAGER"].indexOf(role)<0){removeNav();return;}
    if(!nav.querySelector('[data-page="player-communications"]')){
      var b=document.createElement("button");b.type="button";b.dataset.page="player-communications";b.textContent="Player Communications";b.addEventListener("click",openPage);nav.appendChild(b);
    }
  }
  new MutationObserver(function(){syncNav();}).observe(nav,{childList:true});
  async function loadData(){
    var specs=[
      ["players",client.from("nt_players").select("id,player_name,current_club_name").order("player_name")],
      ["events",client.from("nt_events").select("id,event_title,team_id,start_date,end_date,venue,city,country").order("start_date",{ascending:false})],
      ["teams",client.from("nt_teams").select("id,team_name")],
      ["callups",client.from("nt_callups").select("id,event_id,player_id,selection_status,created_at").order("created_at",{ascending:false})],
      ["responses",client.from("nt_callup_responses").select("id,callup_id,player_id,response,response_at").order("created_at",{ascending:false})],
      ["contacts",client.from("nt_player_contacts").select("id,player_id,player_email,player_phone,whatsapp_phone,preferred_channel,club_contact_name,club_email,club_phone,contact_verified,contact_verified_at,contact_verified_by,created_by,updated_at").order("updated_at",{ascending:false})],
      ["communications",client.from("nt_callup_communications").select("id,callup_id,player_id,recipient_type,channel,attempt_status,recipient_name,recipient_address,message_subject,outcome_note,recorded_by,attempted_at,outcome_updated_at,provider_key,provider_message_id,provider_delivery_status,provider_last_event_at,provider_error_code").order("attempted_at",{ascending:false}).limit(100)],
      ["receipts",client.from("nt_callup_delivery_events").select("id,communication_id,provider_key,provider_event_id,provider_message_id,event_type,delivery_status,provider_occurred_at,received_at,error_code").order("received_at",{ascending:false}).limit(50)]
    ];
    var results=await Promise.all(specs.map(function(x){return x[1];}));
    for(var i=0;i<specs.length;i++){if(results[i].error)throw results[i].error;rows[specs[i][0]]=results[i].data||[];}
  }
  function stat(label,value){return '<div class="nc-stat"><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong></div>';}
  function table(headers,body){return '<div class="nc-table-wrap"><table><thead><tr>'+headers.map(function(h){return "<th>"+esc(h)+"</th>";}).join("")+'</tr></thead><tbody>'+body+'</tbody></table></div>';}
  function buildMessage(call,type){
    var p=playerRow(call.player_id),ev=eventRow(call.event_id),ct=contactFor(call.player_id);
    var pName=p?p.player_name:"Selected player",tm=ev?teamName(ev.team_id):"Sierra Leone National Team",evName=ev?ev.event_title:"National-team assignment";
    var dates=ev?day(ev.start_date)+(ev.end_date?" to "+day(ev.end_date):""):"To be confirmed";
    var venue=ev?[ev.venue,ev.city,ev.country].filter(Boolean).join(", "):"To be confirmed";
    var ref="SLFA-NT-"+String(call.id).slice(0,8).toUpperCase();
    var subject=type==="player"?"Official National Team Call-up – "+evName:"Official Player Release / Call-up Notice – "+pName;
    var body=type==="player"
      ?"Dear "+pName+",\n\nThe Sierra Leone Football Association (SLFA) is pleased to formally notify you that you have been selected for "+tm+" in connection with "+evName+".\n\nEvent: "+evName+"\nNational team: "+tm+"\nDates: "+dates+"\nVenue / location: "+venue+"\nCall-up reference: "+ref+"\n\nPlease confirm your availability and acceptance with the National Teams Department as soon as possible. Please advise the team manager promptly if you are unable to attend or need clarification.\n\nThis is an official player call-up. Further reporting, travel and camp instructions will be communicated by the SLFA.\n\nYours faithfully,\nNational Teams Department\nSierra Leone Football Association"
      :"Dear "+((ct&&ct.club_contact_name)||"Club Secretary / Team Manager")+",\n\nThe Sierra Leone Football Association (SLFA) formally notifies the club that "+pName+" has been selected for "+tm+" in connection with "+evName+".\n\nPlayer: "+pName+"\nCurrent club: "+((p&&p.current_club_name)||"Not recorded")+"\nNational team: "+tm+"\nEvent: "+evName+"\nDates: "+dates+"\nVenue / location: "+venue+"\nCall-up reference: "+ref+"\n\nPlease acknowledge receipt and confirm the player's release arrangements in accordance with applicable FIFA regulations and competition requirements. Please contact the SLFA National Teams Department promptly if any issue requires clarification.\n\nYours faithfully,\nNational Teams Department\nSierra Leone Football Association";
    return {subject:subject,body:body,reference:ref};
  }
  function addAction(list,call,type,channel,label,href,name,address,msg){
    if(!href||!address)return "";
    var i=list.length;list.push({callup_id:call.id,player_id:call.player_id,recipient_type:type,channel:channel,recipient_name:name||null,recipient_address:address,message_subject:msg.subject,message_body:msg.body,href:href});
    return '<a href="'+esc(href)+'" class="nc-btn alt" data-action-index="'+i+'">'+esc(label)+'</a>';
  }
  function addPrint(list,call,type,label,name,address,msg){
    var i=list.length;list.push({callup_id:call.id,player_id:call.player_id,recipient_type:type,channel:"letter",recipient_name:name||null,recipient_address:address,message_subject:msg.subject,message_body:msg.body});
    return '<button type="button" class="nc-btn alt" data-print-index="'+i+'">'+esc(label)+'</button>';
  }
  function contactActions(call,type,drafts,prints){
    var c=contactFor(call.player_id),p=playerRow(call.player_id);
    if(!c)return '<span class="nc-muted">No player contact record. Add contact details above.</span>';
    if(type==="club"&&!c.club_email&&!c.club_phone)return '<span class="nc-muted">Club contact details not recorded.</span>';
    var msg=buildMessage(call,type),name=type==="player"?(p?p.player_name:"Player"):(c.club_contact_name||((p&&p.current_club_name)||"Club contact")),out="";
    if(type==="player"){
      if(c.player_email)out+=addAction(drafts,call,type,"email","Email player","mailto:"+encodeURIComponent(c.player_email)+"?subject="+encodeURIComponent(msg.subject)+"&body="+encodeURIComponent(msg.body),name,c.player_email,msg);
      var wp=c.whatsapp_phone||c.player_phone,wd=String(wp||"").replace(/\D/g,"");
      if(wd.length>=8&&String(wp||"").trim().charAt(0)==="+")out+=addAction(drafts,call,type,"whatsapp","WhatsApp player","https://wa.me/"+wd+"?text="+encodeURIComponent(msg.body),name,wp,msg);
      var pn=String(c.player_phone||"").replace(/[^\d+]/g,"");
      if(pn&&pn.charAt(0)==="+")out+=addAction(drafts,call,type,"sms","SMS player","sms:"+pn+"?body="+encodeURIComponent(msg.body),name,c.player_phone,msg);
      if(c.player_phone)out+=addAction(drafts,call,type,"phone","Call player","tel:"+encodeURIComponent(c.player_phone),name,c.player_phone,msg);
      out+=addPrint(prints,call,type,"Print player letter",name,"Printed by SLFA officer",msg);
    }else{
      if(c.club_email)out+=addAction(drafts,call,type,"email","Email club","mailto:"+encodeURIComponent(c.club_email)+"?subject="+encodeURIComponent(msg.subject)+"&body="+encodeURIComponent(msg.body),name,c.club_email,msg);
      var cp=String(c.club_phone||"").replace(/[^\d+]/g,""),cd=cp.replace(/\D/g,"");
      if(cd.length>=8&&cp.charAt(0)==="+")out+=addAction(drafts,call,type,"whatsapp","WhatsApp club","https://wa.me/"+cd+"?text="+encodeURIComponent(msg.body),name,c.club_phone,msg);
      if(c.club_phone)out+=addAction(drafts,call,type,"phone","Call club","tel:"+encodeURIComponent(c.club_phone),name,c.club_phone,msg);
      out+=addPrint(prints,call,type,"Print club notice",name,"Printed by SLFA officer",msg);
    }
    return '<div class="nc-actions">'+(out||'<span class="nc-muted">Add an email or international phone number to enable contact actions.</span>')+'</div>';
  }
  async function recordAttempt(d){
    var r=await client.from("nt_callup_communications").insert({
      callup_id:d.callup_id,player_id:d.player_id,recipient_type:d.recipient_type,channel:d.channel,
      attempt_status:"initiated",recipient_name:d.recipient_name,recipient_address:d.recipient_address,
      message_subject:d.message_subject,message_body:d.message_body,recorded_by:user.id
    });
    if(r.error)throw r.error;
  }
  function render(){
    css();
    pageTitle.textContent="Player Communications";
    var drafts=[],prints=[],portalItems=[],calls=rows.callups.filter(function(c){return ["INVITED","CONFIRMED"].indexOf(String(c.selection_status||"").toUpperCase())>=0;});
    var waiting=calls.filter(function(c){return String(c.selection_status).toUpperCase()==="INVITED";}).length;
    var missing=calls.filter(function(c){return !contactFor(c.player_id);}).length;
    var html='<div id="ntComms"><div class="nc-hero"><h1>Player Call-up & Communication Centre</h1><p>Prepare official call-up notices, contact players and their clubs, record follow-up calls, and maintain a communication history for each invitation.</p></div><div id="ncNote" class="nc-note"></div>';
    html+='<div class="nc-grid">'+stat("Current call-ups",calls.length)+stat("Awaiting response",waiting)+stat("Missing contact records",missing)+stat("Contact attempts",rows.communications.length)+'</div>';
    html+='<div class="nc-panel"><h2>Player and club contact register</h2><p class="nc-sub">Contact details are stored separately from general player profiles. Only National Teams System Administrators and Team Managers can access this register. Use full international numbers with country code, for example +232.</p>';
    html+='<form class="nc-form" id="ncContactForm"><label>Player<select name="player_id" required><option value="">Select player</option>'+rows.players.map(function(p){return '<option value="'+esc(p.id)+'">'+esc(p.player_name)+' · '+esc(p.current_club_name||"Club not recorded")+'</option>';}).join("")+'</select></label>';
    html+='<label>Player email<input name="player_email" type="email" placeholder="player@example.com"></label><label>Player phone<input name="player_phone" type="tel" placeholder="+232..."></label>';
    html+='<label>WhatsApp number<input name="whatsapp_phone" type="tel" placeholder="+232..."></label><label>Preferred contact method<select name="preferred_channel"><option value="phone">Phone call</option><option value="whatsapp">WhatsApp</option><option value="email">Email</option><option value="sms">SMS</option></select></label>';
    html+='<label>Club contact name<input name="club_contact_name" type="text" placeholder="Club secretary / team manager"></label><label>Club email<input name="club_email" type="email" placeholder="club@example.com"></label><label>Club phone<input name="club_phone" type="tel" placeholder="+232..."></label>';
    html+='<label class="nc-check"><input type="checkbox" name="mark_contact_verified" value="true"> I have verified these details with the player or club</label><div><button class="nc-btn" type="submit">Save contact details</button></div></form></div>';
    html+='<div class="nc-panel"><h2>Current player call-ups</h2><p class="nc-sub">Email, WhatsApp, SMS and phone actions open the matching app on this device. The system records an initiated attempt; an officer must confirm the outcome. It does not claim automated delivery.</p>';
    html+=table(["Player / club","Event","Player response portal","Send official call-up","Contact player","Notify club"],calls.map(function(c){
      var p=playerRow(c.player_id),ev=eventRow(c.event_id),ct=contactFor(c.player_id),response=rows.responses.find(function(r){return r.callup_id===c.id;});
      portalItems.push(c);var portalIndex=portalItems.length-1;
      var portalAction=String(c.selection_status).toUpperCase()==="INVITED"?'<button class="nc-btn alt" type="button" data-player-portal="'+portalIndex+'">Create / reissue link</button><br><span class="nc-muted">Single-use link · expires in 14 days. Reissue revokes the previous link.</span>':'<span class="nc-muted">Player response recorded or invitation closed.</span>';
      return '<tr><td><strong>'+esc(p?p.player_name:"Unknown player")+'</strong><br>'+pill(c.selection_status)+'<br><span class="nc-muted">'+esc((p&&p.current_club_name)||"Club not recorded")+'</span>'+(ct&&ct.contact_verified?'<br><span class="nc-muted">Verified '+esc(day(String(ct.contact_verified_at||"").slice(0,10)))+'</span>':"")+(response?'<br><span class="nc-muted">Response: '+esc(response.response)+'</span>':"")+'</td><td>'+esc(ev?ev.event_title:"Event")+'<br><span class="nc-muted">'+esc(ev?day(ev.start_date):"")+(ev&&ev.end_date?" – "+esc(day(ev.end_date)):"")+(ev&&ev.venue?"<br>"+esc(ev.venue):"")+'</span></td><td>'+portalAction+'</td><td>'+(String(c.selection_status).toUpperCase()==="INVITED"?'<select data-send-channel="'+esc(c.id)+'" aria-label="Official call-up channel"><option value="email">Email</option><option value="whatsapp">WhatsApp</option><option value="sms">SMS</option></select><br><button class="nc-btn" type="button" data-send-callup="'+esc(c.id)+'">Send official call-up</button><br><span class="nc-muted">Verified contact required.</span>':'<span class="nc-muted">Invitation already responded or closed.</span>')+'</td><td>'+contactActions(c,"player",drafts,prints)+'</td><td>'+contactActions(c,"club",drafts,prints)+'</td></tr>';
    }))+'</div>';
    html+='<div class="nc-panel"><h2>Communication audit trail</h2><p class="nc-sub">"Provider accepted" and delivery receipts are recorded automatically for configured channels. Manual outcomes remain available for phone calls, letters and other offline contact.</p>';
    html+=table(["Player","Recipient","Method","Contact","Officer status","Provider receipt","Attempt time","Record outcome / provider reference"],rows.communications.map(function(x){
      var canUpdate=x.recorded_by===user.id&&x.attempt_status==="initiated";
      var action=canUpdate?'<select data-outcome="'+esc(x.id)+'"><option value="">Select outcome</option><option value="sent_confirmed">Sent – officer confirmed</option><option value="delivery_confirmed">Delivery confirmed</option><option value="no_answer">No answer</option><option value="failed">Failed</option><option value="follow_up_required">Follow-up required</option><option value="completed">Completed</option></select><button class="nc-btn" data-save-outcome="'+esc(x.id)+'">Save</button>':"—";
      var receipt=x.provider_delivery_status?pill(x.provider_delivery_status):'<span class="nc-muted">No provider receipt</span>';
      var providerForm="";
      if(!x.provider_message_id&&x.channel==="email")providerForm='<div class="nc-provider-link"><input type="text" maxlength="300" data-provider-id="'+esc(x.id)+'" placeholder="Resend email ID"><button class="nc-btn alt" type="button" data-link-provider="'+esc(x.id)+'" data-provider-key="resend">Link ID</button></div>';
      if(!x.provider_message_id&&x.channel==="whatsapp")providerForm='<div class="nc-provider-link"><input type="text" maxlength="300" data-provider-id="'+esc(x.id)+'" placeholder="Meta WhatsApp message ID"><button class="nc-btn alt" type="button" data-link-provider="'+esc(x.id)+'" data-provider-key="meta_whatsapp">Link ID</button></div>';
      var linked=x.provider_message_id?'<span class="nc-muted">'+esc(x.provider_key)+' · '+esc(x.provider_message_id)+'</span>':providerForm;
      return '<tr><td>'+esc(player(x.player_id))+'</td><td>'+pill(x.recipient_type)+'</td><td>'+esc(x.channel)+'</td><td>'+esc(x.recipient_name||x.recipient_address)+'</td><td>'+pill(x.attempt_status)+'</td><td>'+receipt+(x.provider_error_code?'<br><span class="nc-muted">Provider code: '+esc(x.provider_error_code)+'</span>':"")+(x.provider_last_event_at?'<br><span class="nc-muted">'+esc(dt(x.provider_last_event_at))+'</span>':"")+'</td><td>'+esc(dt(x.attempted_at))+'</td><td>'+action+(x.outcome_note?'<br><span class="nc-muted">'+esc(x.outcome_note)+'</span>':"")+(linked?'<br>'+linked:"")+'</td></tr>';
    }))+'</div>';
    html+='<div class="nc-panel"><h2>Provider delivery receipt events</h2><p class="nc-sub">This event ledger is populated only after a provider-signed webhook is configured. Provider message IDs must be linked to the related email or WhatsApp attempt. Events that arrive before a message ID is linked are retained for later matching.</p>'+table(["Provider","Message ID","Event","Receipt status","Provider time","Communication"],rows.receipts.map(function(e){return '<tr><td>'+esc(e.provider_key)+'</td><td>'+esc(e.provider_message_id)+'</td><td>'+esc(e.event_type)+'</td><td>'+pill(e.delivery_status)+'</td><td>'+esc(dt(e.provider_occurred_at||e.received_at))+'</td><td>'+(e.communication_id?'Linked':'<span class="nc-muted">Not linked yet</span>')+'</td></tr>';}))+'</div>';
    html+='<div class="nc-panel"><h2>Contact directory</h2>'+table(["Player","Email","Phone","WhatsApp","Preferred","Club contact","Verification"],rows.contacts.map(function(c){
      var p=playerRow(c.player_id);return '<tr><td>'+esc(p?p.player_name:"Unknown player")+'</td><td>'+esc(c.player_email||"—")+'</td><td>'+esc(c.player_phone||"—")+'</td><td>'+esc(c.whatsapp_phone||"—")+'</td><td>'+pill(c.preferred_channel)+'</td><td>'+esc(c.club_contact_name||"—")+'</td><td>'+pill(c.contact_verified?"verified":"unverified")+'</td></tr>';
    }))+'</div></div>';
    root.innerHTML=html;
    Array.prototype.forEach.call(root.querySelectorAll("[data-player-portal]"),function(button){
      button.addEventListener("click",async function(){
        var call=portalItems[Number(button.dataset.playerPortal)];if(!call)return;button.disabled=true;button.textContent="Creating secure link…";
        try{
          var sessionResult=await client.auth.getSession(),session=sessionResult.data&&sessionResult.data.session;
          if(!session)throw new Error("Your staff session has expired. Sign in again.");
          var response=await fetch(cfg.url+"/functions/v1/nt-player-response-portal",{method:"POST",headers:{apikey:cfg.key,Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},body:JSON.stringify({action:"issue",callup_id:call.id})});
          var result=await response.json();if(!response.ok||!result.ok)throw new Error(result.error||"The player response link could not be created.");
          var copied=false;if(navigator.clipboard&&window.isSecureContext){try{await navigator.clipboard.writeText(result.portal_url);copied=true;}catch(_){}}
          if(!copied)window.prompt("Copy this secure, single-use player response link. It expires "+dt(result.expires_at)+":",result.portal_url);
          button.textContent="Reissue link";note(copied?"Secure player response link copied. Paste it into the player's verified WhatsApp or email. It expires "+dt(result.expires_at)+". Any earlier unused link has been revoked.":"Secure link created. Copy it from the dialog and send it to the player. Any earlier unused link has been revoked.");
        }catch(err){button.disabled=false;button.textContent="Create / reissue link";note(err.message||String(err),true);}
      });
    });
    Array.prototype.forEach.call(root.querySelectorAll("[data-send-callup]"),function(button){\n      button.addEventListener("click",async function(){\n        var callupId=button.dataset.sendCallup,select=root.querySelector('[data-send-channel="'+callupId+'"]'),channel=String(select&&select.value||"");\n        if(!callupId||["email","whatsapp","sms"].indexOf(channel)<0){note("Choose an official call-up delivery channel.",true);return;}\n        if(!window.confirm("Send the official SLFA call-up to this player\'s verified "+channel+" contact?"))return;\n        button.disabled=true;button.textContent="Sending…";\n        try{\n          var sessionResult=await client.auth.getSession(),session=sessionResult.data&&sessionResult.data.session;\n          if(!session)throw new Error("Your staff session has expired. Sign in again.");\n          var response=await fetch(cfg.url+"/functions/v1/nt-send-player-callup",{method:"POST",headers:{apikey:cfg.key,Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},body:JSON.stringify({callup_id:callupId,channel:channel})});\n          var result=await response.json();if(!response.ok||!result.ok)throw new Error(result.error||"The official call-up could not be sent.");\n          await loadData();render();note("Provider accepted the official call-up via "+result.provider+". Message reference: "+result.provider_message_id+". Final delivery will appear when the provider sends its signed receipt.");\n        }catch(err){button.disabled=false;button.textContent="Send official call-up";note(err.message||String(err),true);}\n      });\n    });\n    Array.prototype.forEach.call(root.querySelectorAll("[data-link-provider]"),function(button){
      button.addEventListener("click",async function(){
        var id=button.dataset.linkProvider,input=root.querySelector('[data-provider-id="'+id+'"]'),messageId=String(input&&input.value||"").trim();
        if(!messageId){note("Enter the message ID returned by the email or WhatsApp provider.",true);return;}
        button.disabled=true;
        try{
          var sessionResult=await client.auth.getSession(),session=sessionResult.data&&sessionResult.data.session;
          if(!session)throw new Error("Your staff session has expired. Sign in again.");
          var response=await fetch(cfg.url+"/functions/v1/nt-player-response-portal",{method:"POST",headers:{apikey:cfg.key,Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},body:JSON.stringify({action:"link-provider-message",communication_id:id,provider_key:button.dataset.providerKey,provider_message_id:messageId})});
          var result=await response.json();if(!response.ok||!result.ok)throw new Error(result.error||"Provider message ID could not be linked.");
          await loadData();render();note("Provider message reference linked. Signed delivery receipts will update this communication record automatically.");
        }catch(err){button.disabled=false;note(err.message||String(err),true);}
      });
    });
    var form=document.getElementById("ncContactForm");
    if(form){
      form.elements.player_id.addEventListener("change",function(){
        var c=contactFor(form.elements.player_id.value);
        ["player_email","player_phone","whatsapp_phone","preferred_channel","club_contact_name","club_email","club_phone"].forEach(function(n){form.elements[n].value=c?(c[n]||""):(n==="preferred_channel"?"phone":"");});
        form.elements.mark_contact_verified.checked=!!(c&&c.contact_verified);
      });
      form.addEventListener("submit",async function(e){
        e.preventDefault();if(busy)return;busy=true;
        try{
          var fd=new FormData(form),verified=fd.get("mark_contact_verified")==="true",pid=String(fd.get("player_id")||"");
          var payload={
            player_id:pid,player_email:String(fd.get("player_email")||"").trim()||null,
            player_phone:String(fd.get("player_phone")||"").trim()||null,whatsapp_phone:String(fd.get("whatsapp_phone")||"").trim()||null,
            preferred_channel:String(fd.get("preferred_channel")||"phone"),
            club_contact_name:String(fd.get("club_contact_name")||"").trim()||null,club_email:String(fd.get("club_email")||"").trim()||null,
            club_phone:String(fd.get("club_phone")||"").trim()||null,contact_verified:verified,
            contact_verified_at:verified?new Date().toISOString():null,contact_verified_by:verified?user.id:null,
            updated_by:user.id,updated_at:new Date().toISOString()
          };
          if(!pid)throw new Error("Select a player.");
          if(!payload.player_email&&!payload.player_phone&&!payload.whatsapp_phone)throw new Error("Enter at least one player email, phone or WhatsApp number.");
          if(payload.player_email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.player_email))throw new Error("Enter a valid player email address.");
          if(payload.club_email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.club_email))throw new Error("Enter a valid club email address.");
          var existing=contactFor(pid),result;
          if(existing)result=await client.from("nt_player_contacts").update(payload).eq("player_id",pid);
          else{payload.created_by=user.id;result=await client.from("nt_player_contacts").insert(payload);}
          if(result.error)throw result.error;
          await loadData();render();note("Player and club contact details saved.");
        }catch(err){note(err.message||String(err),true);}finally{busy=false;}
      });
    }
    Array.prototype.forEach.call(root.querySelectorAll("[data-action-index]"),function(link){
      link.addEventListener("click",function(e){
        e.preventDefault();var d=drafts[Number(link.dataset.actionIndex)],popup=window.open("about:blank","_blank");if(popup)popup.opener=null;
        recordAttempt(d).then(function(){
          if(popup&&!popup.closed)popup.location.href=d.href;else window.location.href=d.href;
          note("Contact app opened. The attempt is logged as initiated. Record the result after sending or speaking with the recipient.");
        }).catch(function(err){if(popup&&!popup.closed)popup.close();note("The contact attempt could not be logged: "+(err.message||String(err)),true);});
      });
    });
    Array.prototype.forEach.call(root.querySelectorAll("[data-print-index]"),function(button){
      button.addEventListener("click",function(){
        var d=prints[Number(button.dataset.printIndex)],popup=window.open("about:blank","_blank");
        if(!popup){note("Allow pop-ups to print the official call-up notice.",true);return;}
        popup.opener=null;var crest=new URL("./icons/slfa-crest.svg",window.location.href).href;
        var printable='<!doctype html><html><head><meta charset="utf-8"><title>'+esc(d.message_subject)+'</title><style>body{font-family:Arial,sans-serif;color:#172b3c;max-width:780px;margin:36px auto;padding:24px;line-height:1.65}header{display:flex;align-items:center;gap:18px;border-bottom:3px solid #087447;padding-bottom:16px;margin-bottom:28px}header img{width:72px;height:72px;object-fit:contain}header strong{font-size:20px;color:#073d2d}header small{display:block;color:#52677a;letter-spacing:2px;margin-top:4px}h1{font-size:22px;color:#073d2d}pre{white-space:pre-wrap;font:15px/1.7 Arial,sans-serif}footer{border-top:1px solid #ccd8d0;margin-top:32px;padding-top:12px;color:#66766d;font-size:11px}@media print{body{margin:0;max-width:none}}</style></head><body><header><img src="'+esc(crest)+'" alt="SLFA crest"><div><strong>SIERRA LEONE FOOTBALL ASSOCIATION</strong><small>NATIONAL TEAMS DEPARTMENT</small></div></header><h1>'+esc(d.message_subject)+'</h1><pre>'+esc(d.message_body)+'</pre><footer>Official National Teams correspondence · '+esc("Reference: SLFA-NT-"+String(d.callup_id).slice(0,8).toUpperCase())+'</footer><script>window.onload=function(){window.focus();window.print();};<\/script></body></html>';
        popup.document.open();popup.document.write(printable);popup.document.close();
        recordAttempt(d).then(function(){note("Print dialogue opened. Record whether the notice was printed or saved as PDF.");}).catch(function(err){note("Letter opened but the audit entry failed: "+(err.message||String(err)),true);});
      });
    });
    Array.prototype.forEach.call(root.querySelectorAll("[data-save-outcome]"),function(button){
      button.addEventListener("click",async function(){
        var id=button.dataset.saveOutcome,select=root.querySelector('[data-outcome="'+id+'"]');
        if(!select||!select.value){note("Select the communication outcome.",true);return;}
        var outcomeNote=window.prompt("Optional outcome or follow-up note:","");if(outcomeNote===null)return;button.disabled=true;
        try{
          var result=await client.from("nt_callup_communications").update({attempt_status:select.value,outcome_note:String(outcomeNote||"").trim()||null,updated_by:user.id,outcome_updated_at:new Date().toISOString()}).eq("id",id).eq("attempt_status","initiated");
          if(result.error)throw result.error;await loadData();render();note("Communication outcome recorded.");
        }catch(err){note(err.message||String(err),true);button.disabled=false;}
      });
    });
  }
  async function openPage(){
    try{
      await identify();if(["NT_SYSTEM_ADMIN","NT_TEAM_MANAGER"].indexOf(role)<0)return;
      pageTitle.textContent="Player Communications";
      root.innerHTML='<div id="ntComms"><div class="nc-hero"><h1>Player Call-up & Communication Centre</h1><p>Loading restricted player and club contact records…</p></div></div>';
      await loadData();render();nav.querySelectorAll("button").forEach(function(b){b.classList.toggle("active",b.dataset.page==="player-communications");});
    }catch(err){
      css();pageTitle.textContent="Player Communications";
      root.innerHTML='<div id="ntComms"><div class="nc-panel"><h2>Communication centre unavailable</h2><p>'+esc(err.message||String(err))+'</p></div></div>';
    }
  }
  identify().then(syncNav).catch(removeNav);
  client.auth.onAuthStateChange(function(){setTimeout(function(){identify().then(syncNav).catch(removeNav);},0);});
})();