import {createClient} from "npm:@supabase/supabase-js@2.119.2";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
function json(body:unknown,status=200){return new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});}
function env(name:string){return Deno.env.get(name)||"";}
function serviceKey(){let k=env("SUPABASE_SERVICE_ROLE_KEY");if(!k){try{const v=JSON.parse(env("SUPABASE_SECRET_KEYS"));k=v.default||Object.values(v)[0] as string||"";}catch{k=env("SUPABASE_SECRET_KEYS");}}return k;}
function publishableKey(){let k=env("SUPABASE_ANON_KEY");if(!k){try{const v=JSON.parse(env("SUPABASE_PUBLISHABLE_KEYS"));k=v.default||Object.values(v)[0] as string||"";}catch{k=env("SUPABASE_PUBLISHABLE_KEYS");}}return k;}
async function digest(value:string){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,"0")).join("");}

Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"Method not allowed."},405);
 const bearer=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
 if(!bearer)return json({error:"Administrator sign-in is required."},401);
 const url=env("SUPABASE_URL"),pub=publishableKey(),key=serviceKey();
 if(!url||!pub||!key)return json({error:"Supabase server configuration is incomplete."},503);
 const actorClient=createClient(url,pub,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:"Bearer "+bearer}}});
 const {data:actorData,error:actorError}=await actorClient.auth.getUser(bearer);
 if(actorError||!actorData.user)return json({error:"Your session is invalid or expired."},401);
 const {data:profile,error:profileError}=await actorClient.from("user_profiles").select("system_role,status").eq("id",actorData.user.id).maybeSingle();
 if(profileError||!profile||profile.status!=="Active")return json({error:"Your account is not active."},403);
 if(profile.system_role==="SUPER_ADMIN"){
  const {data:assurance,error:assuranceError}=await actorClient.auth.mfa.getAuthenticatorAssuranceLevel();
  if(assuranceError||assurance?.currentLevel!=="aal2")return json({error:"Legacy Super Administrators must complete multi-factor authentication before managing staff access."},403);
 }
 let roleOk=["DEVELOPER","SUPER_ADMIN"].includes(String(profile.system_role));
 if(!roleOk){const {data,error}=await actorClient.rpc("has_active_slfa_module_role",{p_application_key:"NATIONAL_TEAMS",p_roles:["NT_SYSTEM_ADMIN"]});roleOk=!error&&data===true;}
 if(!roleOk)return json({error:"Only an authorised National Teams System Administrator or Platform Owner can manage staff access."},403);
 let body:any;try{body=await req.json();}catch{return json({error:"A valid JSON request is required."},400);}
 const action=String(body.action||""),admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 try{
  if(action==="cancel_invitation"){
   const id=String(body.invitation_id||"");
   const {data:inv,error}=await admin.from("slfa_module_invitations").select("id,invitation_status").eq("id",id).eq("application_key","NATIONAL_TEAMS").maybeSingle();
   if(error||!inv)return json({error:"Invitation not found."},404);
   if(inv.invitation_status!=="PENDING")return json({error:"Only pending invitations can be cancelled."},409);
   const {error:updateError}=await admin.from("slfa_module_invitations").update({invitation_status:"CANCELLED",token_hash:null,expires_at:null,revoked_at:new Date().toISOString(),revoked_by:actorData.user.id}).eq("id",id);
   if(updateError)throw updateError;
   return json({ok:true,message:"Invitation cancelled. Its link can no longer be used."});
  }
  const targetId=String(body.user_id||"");
  if(!/^[0-9a-f-]{36}$/i.test(targetId))return json({error:"Select a valid staff account."},400);
  const {data:target,error:targetError}=await admin.from("user_profiles").select("id,system_role,status,email").eq("id",targetId).maybeSingle();
  if(targetError||!target)return json({error:"Staff account not found."},404);
  if(["DEVELOPER","SUPER_ADMIN"].includes(String(target.system_role)))return json({error:"Protected platform administrator accounts cannot be changed from staff management."},403);
  const {data:access,error:accessError}=await admin.from("slfa_module_access").select("id,role_key,access_status").eq("user_id",targetId).eq("application_key","NATIONAL_TEAMS").maybeSingle();
  if(accessError||!access)return json({error:"No National Teams role is assigned to this account."},404);
  if(access.role_key==="NT_SYSTEM_ADMIN"&&profile.system_role!=="DEVELOPER")return json({error:"Only the Platform Owner can suspend or revoke a National Teams System Administrator."},403);
  if(!["suspend","activate","revoke"].includes(action))return json({error:"Unsupported staff access action."},400);
  if(action==="activate"&&access.access_status==="REVOKED")return json({error:"Revoked access is terminal. Create a new invitation if access should be restored."},409);
  const suspended=action!=="activate",nextStatus=action==="suspend"?"SUSPENDED":action==="revoke"?"REVOKED":"ACTIVE";
  const {error:accessUpdateError}=await admin.from("slfa_module_access").update({access_status:nextStatus,updated_at:new Date().toISOString()}).eq("id",access.id);
  if(accessUpdateError)throw accessUpdateError;
  const {error:profileUpdateError}=await admin.from("user_profiles").update({status:suspended?"Suspended":"Active",updated_at:new Date().toISOString()}).eq("id",targetId);
  if(profileUpdateError)throw profileUpdateError;
  const {error:banError}=await admin.auth.admin.updateUserById(targetId,{ban_duration:suspended?"876000h":"0s"});
  const warning=suspended
    ? (banError
      ? "Database access is blocked immediately by RLS, but Supabase could not apply the sign-in ban. Review Auth logs."
      : "Database access is blocked immediately by RLS. The Auth ban prevents new sign-ins; already-issued access tokens may remain valid until expiry, but RLS denies application data while this account is suspended or revoked.")
    : (banError
      ? "Database access is active again, but Supabase could not clear the sign-in ban. Review Auth logs before the staff member signs in."
      : null);
  return json({
    ok:true,
    database_access_blocked:suspended,
    auth_sign_in_ban_applied:!banError&&suspended,
    warning,
    message:action==="activate"?"Staff account reactivated.":action==="suspend"?"Staff access suspended.":"Staff access revoked. Create a new invitation for future re-entry."
  });
 }catch(e){console.error("Staff access management failed",String(e));return json({error:"The staff access change could not be completed. Check the audit trail and try again."},500);}
});