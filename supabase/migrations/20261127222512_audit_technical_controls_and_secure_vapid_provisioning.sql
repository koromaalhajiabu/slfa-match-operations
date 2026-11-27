-- Record changes to developer control-plane data in the central audit log.
create or replace function public.store_slfa_notification_secret_service(p_name text,p_secret text)
returns void language plpgsql security definer
set search_path=public,vault,pg_temp
as $function$
declare v_id uuid;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then raise exception 'Service role required.'; end if;
  if p_name not in ('VAPID_PUBLIC_KEY','VAPID_PRIVATE_KEY','VAPID_SUBJECT') then
    raise exception 'Only VAPID secrets may be written by this service endpoint.';
  end if;
  if p_secret is null or length(trim(p_secret))=0 or length(p_secret)>4000 then
    raise exception 'A non-empty VAPID value is required.';
  end if;
  select id into v_id from vault.secrets where name=p_name order by created_at desc limit 1;
  if v_id is null then perform vault.create_secret(p_secret,p_name,'Koroma Leone Tech SLFA browser push VAPID configuration');
  else perform vault.update_secret(v_id,p_secret,p_name,'Koroma Leone Tech SLFA browser push VAPID configuration'); end if;
end;
$function$;
revoke all on function public.store_slfa_notification_secret_service(text,text) from public,anon,authenticated;
grant execute on function public.store_slfa_notification_secret_service(text,text) to service_role;

create or replace function public.audit_slfa_technical_controls()
returns trigger language plpgsql security definer
set search_path=public,pg_temp
as $function$
declare v_old jsonb;v_new jsonb;v_id text;
begin
  if tg_op='INSERT' then v_new:=to_jsonb(new);v_id:=coalesce(v_new->>'id',v_new->>'user_id');
  elsif tg_op='UPDATE' then v_old:=to_jsonb(old);v_new:=to_jsonb(new);v_id:=coalesce(v_new->>'id',v_new->>'user_id');
  else v_old:=to_jsonb(old);v_id:=coalesce(v_old->>'id',v_old->>'user_id');end if;
  insert into public.audit_logs(actor_user_id,competition_id,action,entity_table,entity_id,old_data,new_data)
  values(auth.uid(),null,tg_op,tg_table_name,v_id,v_old,v_new);
  if tg_op='DELETE' then return old; else return new; end if;
end;
$function$;

do $audit$
declare t text;
begin
  foreach t in array array['system_controls','system_releases','notification_outbox','user_notification_preferences','notification_push_subscriptions'] loop
    execute format('drop trigger if exists audit_technical_controls on public.%I',t);
    execute format('create trigger audit_technical_controls after insert or update or delete on public.%I for each row execute function public.audit_slfa_technical_controls()',t);
  end loop;
end
$audit$;
