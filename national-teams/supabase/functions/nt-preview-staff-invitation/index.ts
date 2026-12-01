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
 try{
  const body=await req.json().catch(()=>({})),token=String(body.token||"").trim();
  if(token.length<40||token.length>200)return json({error:"This invitation link is invalid."},400);
  const admin=createClient(env("SUPABASE_URL"),serviceKey(),{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await admin.from("slfa_module_invitations").select("email,full_name,role_key,invitation_status,expires_at,application_key").eq("token_hash",await digest(token)).eq("application_key","NATIONAL_TEAMS").eq("invitation_status","PENDING").gt("expires_at",new Date().toISOString()).maybeSingle();
  if(error)throw error;
  if(!data)return json({error:"This invitation link is invalid, expired, already used, or cancelled. Ask an administrator to resend it."},404);
  return json({ok:true,email:data.email,full_name:data.full_name,role_key:data.role_key,expires_at:data.expires_at});
 }catch(e){console.error("Invitation preview failed",String(e));return json({error:"The invitation could not be verified."},500);}
});