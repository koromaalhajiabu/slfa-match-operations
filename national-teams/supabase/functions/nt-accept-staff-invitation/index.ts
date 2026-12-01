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
 if(!bearer)return json({error:"Sign in with the invited email address to accept this invitation."},401);
 const url=env("SUPABASE_URL"),pub=publishableKey(),key=serviceKey();
 if(!url||!pub||!key)return json({error:"Supabase server configuration is incomplete."},503);
 const userClient=createClient(url,pub,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:"Bearer "+bearer}}});
 const {data:userData,error:userError}=await userClient.auth.getUser(bearer);
 if(userError||!userData.user)return json({error:"Your session is invalid or expired. Sign in again."},401);
 const authUser=userData.user;
 if(!authUser.email||!(authUser.email_confirmed_at||authUser.confirmed_at))return json({error:"Verify ownership of this email address before accepting the invitation."},403);
 let body:any;try{body=await req.json();}catch{return json({error:"A valid invitation token is required."},400);}
 const raw=String(body.token||"").trim();
 if(raw.length<40||raw.length>200)return json({error:"This invitation link is invalid."},400);
 try{
  const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await admin.rpc("nt_accept_staff_invitation",{p_token_hash:await digest(raw),p_user_id:authUser.id,p_verified_email:String(authUser.email).trim().toLowerCase()});
  if(error){const msg=String(error.message||"");const status=/does not match|protected platform|different National Teams role/i.test(msg)?403:/expired|already used|cancelled|invalid/i.test(msg)?409:500;return json({error:msg||"Invitation acceptance failed."},status);}
  return json({ok:true,role_key:data?.role_key,message:"Your National Teams invitation has been accepted and your assigned role is active."});
 }catch(e){console.error("Invitation acceptance failed",String(e));return json({error:"The invitation could not be accepted. Contact the system administrator."},500);}
});