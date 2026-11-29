alter table public.nt_callup_communications drop constraint if exists nt_callup_communications_provider_key_check;
alter table public.nt_callup_communications add constraint nt_callup_communications_provider_key_check check (provider_key is null or provider_key in ('resend','meta_whatsapp','twilio'));
alter table public.nt_callup_delivery_events drop constraint if exists nt_callup_delivery_events_provider_key_check;
alter table public.nt_callup_delivery_events add constraint nt_callup_delivery_events_provider_key_check check (provider_key in ('resend','meta_whatsapp','twilio'));

create or replace function public.nt_link_callup_provider_message(p_communication_id uuid,p_provider_key text,p_provider_message_id text)
returns jsonb language plpgsql security definer set search_path='' as $function$
declare v_latest public.nt_callup_delivery_events%rowtype;
begin
 if p_provider_key not in ('resend','meta_whatsapp','twilio') or p_provider_message_id is null or pg_catalog.length(p_provider_message_id)>300 then raise exception 'Invalid provider message reference'; end if;
 update public.nt_callup_communications set provider_key=p_provider_key,provider_message_id=p_provider_message_id where id=p_communication_id;
 if not found then raise exception 'Communication record not found'; end if;
 update public.nt_callup_delivery_events set communication_id=p_communication_id where provider_key=p_provider_key and provider_message_id=p_provider_message_id and communication_id is null;
 select * into v_latest from public.nt_callup_delivery_events e where e.communication_id=p_communication_id order by coalesce(e.provider_occurred_at,e.received_at) desc,e.received_at desc limit 1;
 if v_latest.id is not null then update public.nt_callup_communications set provider_delivery_status=v_latest.delivery_status,provider_last_event_at=coalesce(v_latest.provider_occurred_at,v_latest.received_at),provider_error_code=v_latest.error_code where id=p_communication_id; end if;
 return pg_catalog.jsonb_build_object('linked',true,'provider_key',p_provider_key,'provider_message_id',p_provider_message_id,'receipt_events_linked',(select pg_catalog.count(*) from public.nt_callup_delivery_events e where e.communication_id=p_communication_id));
end;$function$;

create or replace function public.nt_apply_callup_delivery_event(p_provider_key text,p_provider_event_id text,p_provider_message_id text,p_event_type text,p_delivery_status text,p_provider_occurred_at timestamptz default null,p_error_code text default null,p_metadata jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $function$
declare v_communication_id uuid; v_event_id uuid; v_occurred_at timestamptz:=coalesce(p_provider_occurred_at,pg_catalog.now());
begin
 if p_provider_key not in ('resend','meta_whatsapp','twilio') or p_delivery_status not in ('queued','sent','delayed','delivered','read','bounced','complained','undelivered','failed') or p_provider_event_id is null or p_provider_message_id is null then raise exception 'Invalid provider delivery event'; end if;
 select c.id into v_communication_id from public.nt_callup_communications c where c.provider_key=p_provider_key and c.provider_message_id=p_provider_message_id limit 1;
 insert into public.nt_callup_delivery_events(communication_id,provider_key,provider_event_id,provider_message_id,event_type,delivery_status,provider_occurred_at,error_code,metadata)
 values(v_communication_id,p_provider_key,p_provider_event_id,p_provider_message_id,pg_catalog.left(p_event_type,120),p_delivery_status,p_provider_occurred_at,nullif(pg_catalog.left(coalesce(p_error_code,''),120),''),coalesce(p_metadata,'{}'::jsonb))
 on conflict(provider_key,provider_event_id) do nothing returning id into v_event_id;
 if v_event_id is null then return pg_catalog.jsonb_build_object('duplicate',true,'matched',v_communication_id is not null); end if;
 if v_communication_id is not null then update public.nt_callup_communications set provider_delivery_status=p_delivery_status,provider_last_event_at=v_occurred_at,provider_error_code=nullif(pg_catalog.left(coalesce(p_error_code,''),120),'') where id=v_communication_id and (provider_last_event_at is null or provider_last_event_at<=v_occurred_at); end if;
 return pg_catalog.jsonb_build_object('duplicate',false,'matched',v_communication_id is not null,'communication_id',v_communication_id);
end;$function$;