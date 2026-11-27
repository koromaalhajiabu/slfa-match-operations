create or replace function private.prevent_activity_log_mutation()
returns trigger language plpgsql
set search_path=public,pg_temp
as $function$
begin raise exception 'Activity history is append-only.'; end;
$function$;

revoke all on function public.audit_slfa_technical_controls() from public,anon,authenticated;

create or replace function public.store_slfa_notification_secret_service(p_name text,p_secret text)
returns void language plpgsql security definer
set search_path=public,vault,pg_temp
as $function$
declare v_id uuid;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then raise exception 'Service role required.'; end if;
  if p_name not in ('RESEND_API_KEY','RESEND_FROM_EMAIL','TWILIO_ACCOUNT_SID','TWILIO_AUTH_TOKEN','TWILIO_FROM_NUMBER',
    'VAPID_PUBLIC_KEY','VAPID_PRIVATE_KEY','VAPID_SUBJECT','GITHUB_DEPLOY_TOKEN') then
    raise exception 'Unsupported secret name.';
  end if;
  if p_secret is null or length(trim(p_secret))=0 or length(p_secret)>4000 then
    raise exception 'A non-empty provider value of at most 4,000 characters is required.';
  end if;
  select id into v_id from vault.secrets where name=p_name order by created_at desc limit 1;
  if v_id is null then perform vault.create_secret(p_secret,p_name,'Koroma Leone Tech SLFA Match Operations integration credential');
  else perform vault.update_secret(v_id,p_secret,p_name,'Koroma Leone Tech SLFA Match Operations integration credential'); end if;
end;
$function$;
revoke all on function public.store_slfa_notification_secret_service(text,text) from public,anon,authenticated;
grant execute on function public.store_slfa_notification_secret_service(text,text) to service_role;

create or replace function private.invoke_notification_dispatcher()
returns void language plpgsql security definer
set search_path=public,vault,net,pg_temp
as $function$
declare v_secret text;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where name='SLFA_CRON_SECRET' limit 1;
  if v_secret is null then return; end if;
  perform net.http_post(
    url:='https://ecjserfriprkmzediqtx.supabase.co/functions/v1/slfa-notification-dispatch',
    headers:=jsonb_build_object('Content-Type','application/json','x-slfa-cron-secret',v_secret),
    body:=jsonb_build_object('source','cron'));
end;
$function$;
revoke all on function private.invoke_notification_dispatcher() from public,anon,authenticated;
