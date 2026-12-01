
-- Finance transactional workflow email notifications.
-- Includes RLS-protected staff invitation delivery ledger (see companion migration),
-- a private outbox for workflow email, retry-safe claiming, and scheduled dispatch.

create extension if not exists pg_net;
create extension if not exists pg_cron;

create table if not exists public.finance_email_notification_outbox (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null unique references public.slfa_notifications(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  body text not null,
  status text not null default 'pending'
    check (status in ('pending','processing','sent','failed','delivered','delivery_delayed','bounced','complained')),
  attempts integer not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  provider_message_id text,
  provider_event_id text,
  provider_event_type text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_at timestamptz,
  delivery_updated_at timestamptz
);

create unique index if not exists finance_email_notification_provider_message_uidx
  on public.finance_email_notification_outbox(provider_message_id)
  where provider_message_id is not null;
create index if not exists finance_email_notification_pending_idx
  on public.finance_email_notification_outbox(status,next_attempt_at,created_at);

alter table public.finance_email_notification_outbox enable row level security;
revoke all on public.finance_email_notification_outbox from anon,authenticated;
grant select on public.finance_email_notification_outbox to authenticated;
grant all on public.finance_email_notification_outbox to service_role;

drop policy if exists "Finance administrators can view workflow email delivery"
  on public.finance_email_notification_outbox;
create policy "Finance administrators can view workflow email delivery"
  on public.finance_email_notification_outbox for select to authenticated
  using (
    (select public.app_role()) in ('DEVELOPER','SUPER_ADMIN')
    or (select public.has_active_slfa_module_role('FINANCE',array['FINANCE_ADMIN']::text[]))
  );

create or replace function private.enqueue_finance_workflow_email()
returns trigger language plpgsql security definer set search_path=''
as $function$
begin
  if coalesce(new.metadata->>'module','')='finance'
     and new.recipient_id is not null and coalesce(new.category,'')='workflow' then
    insert into public.finance_email_notification_outbox(notification_id,recipient_id,title,body)
    values(new.id,new.recipient_id,new.title,new.body) on conflict(notification_id) do nothing;
  end if;
  return new;
end;
$function$;

drop trigger if exists enqueue_finance_workflow_email on public.slfa_notifications;
create trigger enqueue_finance_workflow_email after insert on public.slfa_notifications
for each row execute function private.enqueue_finance_workflow_email();

create or replace function private.finance_notify_project_milestone()
returns trigger language plpgsql security definer set search_path=''
as $function$
declare v_manager uuid; v_project_title text; v_title text; v_body text;
begin
  if tg_op='UPDATE' and old.milestone_status is distinct from new.milestone_status then
    select p.project_manager,p.project_title into v_manager,v_project_title
    from public.finance_projects p where p.id=new.project_id;
    if v_manager is not null then
      v_title:=case new.milestone_status
        when 'COMPLETED' then 'Project milestone completed'
        when 'DELAYED' then 'Project milestone delayed'
        when 'CANCELLED' then 'Project milestone cancelled'
        when 'IN_PROGRESS' then 'Project milestone started'
        else 'Project milestone status updated' end;
      v_body:=coalesce(new.milestone_title,'A project milestone')||' for '||
        coalesce(v_project_title,'your project')||' is now '||
        lower(replace(new.milestone_status,'_',' '))||'.';
      insert into public.slfa_notifications(recipient_id,title,body,category,metadata)
      values(v_manager,v_title,v_body,'workflow',jsonb_build_object(
        'module','finance','workflow','project_milestone','record_id',new.id,
        'project_id',new.project_id,'status',new.milestone_status));
    end if;
  end if;
  return new;
end;
$function$;

drop trigger if exists finance_project_milestone_notify on public.finance_project_milestones;
create trigger finance_project_milestone_notify after update of milestone_status
on public.finance_project_milestones
for each row execute function private.finance_notify_project_milestone();

create or replace function public.claim_finance_email_notifications(p_batch_size integer default 10)
returns table(id uuid,recipient_id uuid,title text,body text,attempts integer)
language plpgsql security definer set search_path=''
as $function$
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'')<>'service_role' then
    raise exception 'Service role required.' using errcode='42501';
  end if;
  return query
  with picked as (
    select q.id from public.finance_email_notification_outbox q
    where q.status in ('pending','failed') and q.next_attempt_at<=now() and q.attempts<5
    order by q.created_at for update skip locked
    limit least(greatest(coalesce(p_batch_size,10),1),50)
  )
  update public.finance_email_notification_outbox q
  set status='processing',attempts=q.attempts+1,updated_at=now()
  from picked where q.id=picked.id
  returning q.id,q.recipient_id,q.title,q.body,q.attempts;
end;
$function$;
revoke all on function public.claim_finance_email_notifications(integer) from public,anon,authenticated;
grant execute on function public.claim_finance_email_notifications(integer) to service_role;

create or replace function public.finance_is_notification_dispatch_authorized(p_secret text)
returns boolean language sql stable security definer set search_path=''
as $function$
  select coalesce(current_setting('request.jwt.claim.role',true),'')='service_role'
    and exists(select 1 from vault.decrypted_secrets
      where name='finance_notification_dispatch_secret' and decrypted_secret=p_secret);
$function$;
revoke all on function public.finance_is_notification_dispatch_authorized(text) from public,anon,authenticated;
grant execute on function public.finance_is_notification_dispatch_authorized(text) to service_role;

do $vault$
begin
  if not exists(select 1 from vault.decrypted_secrets where name='finance_notification_dispatch_secret') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32),'hex'),
      'finance_notification_dispatch_secret',
      'Private token for the Finance workflow email dispatcher cron job'
    );
  end if;
end;
$vault$;

select cron.schedule(
  'finance-email-notification-dispatch',
  '* * * * *',
  $job$
    select net.http_post(
      url := 'https://wjgbifrzbepoylsesovg.supabase.co/functions/v1/finance-notification-dispatch',
      headers := jsonb_build_object(
        'Content-Type','application/json',
        'x-finance-dispatch-secret',
        (select decrypted_secret from vault.decrypted_secrets where name='finance_notification_dispatch_secret')
      ),
      body := jsonb_build_object('source','cron')
    );
  $job$
);

comment on table public.finance_email_notification_outbox is
  'Private queue for transactional Finance workflow email alerts. Recipient and status are recorded without financial document attachments or credentials.';


-- Recover an abandoned dispatch lease without sending duplicates; the stable
-- provider idempotency key is based on the outbox row ID.
create or replace function public.claim_finance_email_notifications(p_batch_size integer default 10)
returns table(id uuid,recipient_id uuid,title text,body text,attempts integer)
language plpgsql security definer set search_path=''
as $function$
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role' then
    raise exception 'Service role required.' using errcode='42501';
  end if;
  update public.finance_email_notification_outbox q
  set status='failed',last_error='Dispatcher lease expired after the maximum delivery attempts.',updated_at=now()
  where q.status='processing' and q.updated_at < now()-interval '10 minutes' and q.attempts>=5;
  return query
  with picked as (
    select q.id from public.finance_email_notification_outbox q
    where ((q.status in ('pending','failed') and q.next_attempt_at<=now())
       or (q.status='processing' and q.updated_at < now()-interval '10 minutes'))
      and q.attempts<5
    order by q.created_at for update skip locked
    limit least(greatest(coalesce(p_batch_size,10),1),50)
  )
  update public.finance_email_notification_outbox q
  set status='processing',attempts=q.attempts+1,updated_at=now()
  from picked where q.id=picked.id
  returning q.id,q.recipient_id,q.title,q.body,q.attempts;
end;
$function$;
revoke all on function public.claim_finance_email_notifications(integer) from public,anon,authenticated;
grant execute on function public.claim_finance_email_notifications(integer) to service_role;
