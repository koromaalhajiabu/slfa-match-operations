import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import { Webhook } from "npm:standardwebhooks@1.0.0";

function env(name: string) { return Deno.env.get(name) || ""; }
function json(body: unknown, status=200) { return new Response(JSON.stringify(body), {status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}}); }
function hex(bytes: Uint8Array) { return Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join(""); }
async function digest(value:string) { return hex(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value)))); }
async function hmac(secret:string,payload:string,algorithm:"SHA-1"|"SHA-256") {
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:algorithm},false,["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(payload)));
}
function b64(bytes:Uint8Array) { let s=""; for(const b of bytes)s+=String.fromCharCode(b); return btoa(s); }
function equal(a:string,b:string) { if(a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0; }
function adminClient() {
  const url=env("SUPABASE_URL");
  let key=env("SUPABASE_SERVICE_ROLE_KEY");
  if(!key){try{const b=JSON.parse(env("SUPABASE_SECRET_KEYS"));key=b.default||Object.values(b)[0] as string||"";}catch{key=env("SUPABASE_SECRET_KEYS");}}
  if(!url||!key)throw new Error("Supabase server credentials are not configured");
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}
async function saveEvent(admin:ReturnType<typeof createClient>,e:{
  provider:"resend"|"meta_whatsapp"|"twilio";eventId:string;messageId:string;type:string;
  status:"sent"|"delivered"|"read"|"bounced"|"complained"|"delayed"|"failed"|"undelivered";
  occurredAt:string|null;errorCode?:string|null;metadata?:Record<string,unknown>;
}) {
  const {data,error}=await admin.rpc("nt_apply_callup_delivery_event",{
    p_provider_key:e.provider,p_provider_event_id:e.eventId,p_provider_message_id:e.messageId,
    p_event_type:e.type,p_delivery_status:e.status,p_provider_occurred_at:e.occurredAt,
    p_error_code:e.errorCode||null,p_metadata:e.metadata||{},
  });
  if(error)throw error;return data as {duplicate?:boolean;matched?:boolean};
}
Deno.serve(async(req:Request)=>{
  const url=new URL(req.url),provider=url.searchParams.get("provider")||"";
  if(req.method==="GET"&&provider==="meta_whatsapp"){
    const verify=env("META_WEBHOOK_VERIFY_TOKEN"),mode=url.searchParams.get("hub.mode");
    if(verify&&mode==="subscribe"&&url.searchParams.get("hub.verify_token")===verify&&url.searchParams.get("hub.challenge"))
      return new Response(url.searchParams.get("hub.challenge"),{status:200,headers:{"Content-Type":"text/plain"}});
    return new Response("Webhook verification failed",{status:403});
  }
  if(req.method!=="POST")return json({error:"Method not allowed"},405);
  const raw=await req.text();if(raw.length>1024*1024)return json({error:"Payload too large"},413);
  try{
    const admin=adminClient();
    const events:Array<{
      provider:"resend"|"meta_whatsapp"|"twilio";eventId:string;messageId:string;type:string;
      status:"sent"|"delivered"|"read"|"bounced"|"complained"|"delayed"|"failed"|"undelivered";
      occurredAt:string|null;errorCode?:string|null;metadata?:Record<string,unknown>;
    }>=[];
    if(provider==="resend"){
      const secret=env("RESEND_WEBHOOK_SECRET");if(!secret)return json({error:"Resend webhook secret is not configured"},503);
      const headers={"svix-id":req.headers.get("svix-id")||"","svix-timestamp":req.headers.get("svix-timestamp")||"","svix-signature":req.headers.get("svix-signature")||""};
      let event:any;try{event=new Webhook(secret).verify(raw,headers);}catch{return json({error:"Invalid Resend webhook signature"},401);}
      const map:Record<string,"sent"|"delivered"|"bounced"|"complained"|"delayed">={
        "email.sent":"sent","email.delivered":"delivered","email.bounced":"bounced",
        "email.complained":"complained","email.delivery_delayed":"delayed",
      };
      const status=map[String(event.type||"")],messageId=String(event.data?.email_id||"");
      if(status&&messageId)events.push({provider:"resend",eventId:headers["svix-id"],messageId,type:String(event.type),status,
        occurredAt:event.created_at||event.data?.created_at||null,
        errorCode:event.data?.bounce?.type?String(event.data.bounce.type):null,metadata:{email_event_type:String(event.type)}});
    }else if(provider==="meta_whatsapp"){
      const secret=env("META_APP_SECRET");if(!secret)return json({error:"Meta webhook app secret is not configured"},503);
      const supplied=req.headers.get("x-hub-signature-256")||"",expected="sha256="+hex(await hmac(secret,raw,"SHA-256"));
      if(!supplied.startsWith("sha256=")||!equal(supplied,expected))return json({error:"Invalid Meta webhook signature"},401);
      const body=JSON.parse(raw),entries=Array.isArray(body.entry)?body.entry:[];
      for(const entry of entries)for(const change of (Array.isArray(entry.changes)?entry.changes:[]))
        for(const item of (Array.isArray(change.value?.statuses)?change.value.statuses:[])){
          const map:Record<string,"sent"|"delivered"|"read"|"failed">={sent:"sent",delivered:"delivered",read:"read",failed:"failed"};
          const status=map[String(item.status||"")],messageId=String(item.id||"");if(!status||!messageId)continue;
          const errorCode=Array.isArray(item.errors)&&item.errors[0]?.code?String(item.errors[0].code):null;
          const eventId="meta-"+await digest([messageId,String(item.status),String(item.timestamp||""),errorCode||""].join("|"));
          events.push({provider:"meta_whatsapp",eventId,messageId,type:"whatsapp.message."+String(item.status),status,
            occurredAt:item.timestamp?new Date(Number(item.timestamp)*1000).toISOString():null,errorCode,
            metadata:{recipient_id:String(item.recipient_id||"")}});
        }
    }else if(provider==="twilio"){
      const secret=env("TWILIO_AUTH_TOKEN");if(!secret)return json({error:"Twilio auth token is not configured"},503);
      const supplied=req.headers.get("x-twilio-signature")||"";
      const form=new URLSearchParams(raw),pairs:Array<[string,string]>=[];
      form.forEach((value,key)=>pairs.push([key,value]));
      pairs.sort((a,b)=>a[0].localeCompare(b[0]));
      let signed=url.href;for(const [key,value] of pairs)signed+=key+value;
      const expected=b64(await hmac(secret,signed,"SHA-1"));
      if(!supplied||!equal(supplied,expected))return json({error:"Invalid Twilio webhook signature"},401);
      const sid=form.get("MessageSid")||"",state=(form.get("MessageStatus")||"").toLowerCase();
      const map:Record<string,"queued"|"sent"|"delivered"|"failed"|"undelivered">={
        accepted:"queued",scheduled:"queued",queued:"queued",sending:"sent",sent:"sent",
        delivered:"delivered",undelivered:"undelivered",failed:"failed",canceled:"failed",
      };
      const status=map[state];
      if(sid&&status){
        const errorCode=form.get("ErrorCode")||null;
        events.push({provider:"twilio",eventId:"twilio-"+await digest([sid,state,errorCode||""].join("|")),
          messageId:sid,type:"sms."+state,status,occurredAt:new Date().toISOString(),errorCode,
          metadata:{to:form.get("To")||"",from:form.get("From")||""}});
      }
    }else return json({error:"Unsupported provider. Use resend, meta_whatsapp or twilio."},400);

    let matched=0,duplicates=0;
    for(const event of events){const result=await saveEvent(admin,event);if(result.duplicate)duplicates++;else if(result.matched)matched++;}
    return json({ok:true,received:events.length,matched,duplicates,unlinked:events.length-matched-duplicates});
  }catch(error){console.error("Provider delivery webhook processing error",error);return json({error:"Webhook event could not be processed"},500);}
});