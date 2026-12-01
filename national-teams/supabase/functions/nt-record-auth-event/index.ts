import {createClient} from "npm:@supabase/supabase-js@2.119.2";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
function json(body:unknown,status=200){return new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});}
function env(name:string){return Deno.env.get(name)||"";}
function serviceKey(){let k=env("SUPABASE_SERVICE_ROLE_KEY");if(!k){try{const v=JSON.parse(env("SUPABASE_SECRET_KEYS"));k=v.default||Object.values(v)[0] as string||"";}catch{k=env("SUPABASE_SECRET_KEYS");}}return k;}
function publishableKey(){let k=env("SUPABASE_ANON_KEY");if(!k){try{const v=JSON.parse(env("SUPABASE_PUBLISHABLE_KEYS"));k=v.default||Object.values(v)[0] as string||"";}catch{k=env("SUPABASE_PUBLISHABLE_KEYS");}}return k;}
async function digest(value:string,secret:string){
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const signature=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(value));
 return Array.from(new Uint8Array(signature),b=>b.toString(16).padStart(2,"0")).join("");
}

Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"Method not allowed."},405);
 const url=env("SUPABASE_URL"),key=serviceKey(),pub=publishableKey();
 if(!url||!key||!pub)return json({error:"Server configuration incomplete."},503);
 let body:any;try{body=await req.json();}catch{return json({error:"Invalid request."},400);}
 const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 if(body.event==="failure"){
  const email=String(body.email||"").trim().toLowerCase();
  if(email.length<5||email.length>254||!email.includes("@"))return json({ok:true});
  const codes=["invalid_credentials","email_not_confirmed","rate_limited","other"];
  const code=codes.includes(String(body.failure_code))?String(body.failure_code):"other",emailHash=await digest(email,key);
  const since=new Date(Date.now()-60*60*1000).toISOString();
  const {count,error}=await admin.from("nt_auth_login_failures").select("id",{count:"exact",head:true}).eq("email_hash",emailHash).gte("attempted_at",since);
  if(error)throw error;
  const {count:globalCount,error:globalError}=await admin.from("nt_auth_login_failures").select("id",{count:"exact",head:true}).gte("attempted_at",since);
  if(globalError)throw globalError;
  const shouldRecord=(count||0)<20&&(globalCount||0)<500;
  if(shouldRecord){const {error:insertError}=await admin.from("nt_auth_login_failures").insert({email_hash:emailHash,failure_code:code});if(insertError)throw insertError;}
  return json({ok:true,recorded:shouldRecord});
 }
 if(body.event==="success"){
  const bearer=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
  if(!bearer)return json({error:"Authentication required."},401);
  const userClient=createClient(url,pub,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:"Bearer "+bearer}}});
  const {data,error}=await userClient.auth.getUser(bearer);
  if(error||!data.user)return json({error:"Invalid session."},401);
  const {error:updateError}=await admin.from("user_profiles").update({last_login_at:new Date().toISOString()}).eq("id",data.user.id);
  if(updateError)throw updateError;
  return json({ok:true});
 }
 return json({error:"Unsupported authentication event."},400);
});