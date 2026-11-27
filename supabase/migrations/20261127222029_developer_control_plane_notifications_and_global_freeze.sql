-- SLFA Match Operations — developer control plane, global freeze/suspension,
-- application activity logging and multi-channel notification outbox.

create schema if not exists private;

create or replace function private.is_slfa_developer()
returns boolean
language sql
stable
security definer
set search_path=public,pg_temp
as $function$
  select exists(
    select 1 from public.user_memberships
    where user_id=(select auth.uid())
      and role='developer'
      and is_active=true
  );
$function$;
revoke all on function private.is_slfa_developer() from public,anon;
grant execute on function private.is_slfa_developer() to authenticated,service_role;

create table if not exists public.system_controls(
  id smallint primary key default 1 check(id=1),
  operating_state text not null default 'active'
    check(operating_state in ('active','frozen','suspended')),
  maintenance_message text,
  current_version text not null default '1.0.0',
  updated_by uuid,
  updated_at timestamptz not null default now()
);
insert into public.system_controls(id,operating_state,current_version)
values(1,'active','1.0.0')
on conflict(id) do nothing;

create table if not exists public.system_releases(
  id uuid primary key default gen_random_uuid(),
  version text not null unique check(version ~ '^[0-9]+\.[0-9]+\.[0-9]+([+-][A-Za-z0-9.-]+)?$'),
  title text not null check(char_length(trim(title)) between 3 and 160),
  release_notes text not null default '',
  commit_sha text,
  release_status text not null default 'recorded'
    check(release_status in ('recorded','deployed','rolled_back')),
  is_current boolean not null default false,
  deployed_by uuid,
  created_at timestamptz not null default now()
);
create unique index if not exists system_releases_one_current_idx
  on public.system_releases(is_current) where is_current;
insert into public.system_releases(version,title,release_notes,release_status,is_current)
values('1.0.0','Initial SLFA Match Operations release','Initial production baseline.','deployed',true)
on conflict(version) do nothing;

create table if not exists public.system_control_events(
  id bigserial primary key,
  previous_state text not null,
  new_state text not null,
  reason text,
  changed_by uuid,
  occurred_at timestamptz not null default now()
);

create table if not exists public.system_activity_logs(
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete restrict,
  event_type text not null check(char_length(event_type) between 2 and 80),
  page text,
  details jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now()
);
create index if not exists system_activity_logs_user_time_idx
  on public.system_activity_logs(user_id,occurred_at desc);
create index if not exists system_activity_logs_time_idx
  on public.system_activity_logs(occurred_at desc);

create table if not exists public.user_notification_preferences(
  user_id uuid primary key references auth.users(id) on delete cascade,
  email_enabled boolean not null default true,
  sms_enabled boolean not null default false,
  push_enabled boolean not null default false,
  phone_e164 text,
  updated_at timestamptz not null default now(),
  constraint notification_phone_e164_check
    check(phone_e164 is null or phone_e164 ~ '^\+[1-9][0-9]{7,14}$')
);

create table if not exists public.notification_push_subscriptions(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth_key text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists notification_push_subscriptions_user_idx
  on public.notification_push_subscriptions(user_id);

create table if not exists public.notification_outbox(
  id uuid primary key default gen_random_uuid(),
  target_user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null,
  title text not null,
  message text not null,
  entity_table text,
  entity_id text,
  dedupe_key text not null unique,
  overall_status text not null default 'pending'
    check(overall_status in ('pending','partial','sent','failed')),
  email_status text not null default 'pending'
    check(email_status in ('pending','sent','failed','disabled','not_configured')),
  sms_status text not null default 'pending'
    check(sms_status in ('pending','sent','failed','disabled','not_configured')),
  push_status text not null default 'pending'
    check(push_status in ('pending','sent','failed','disabled','not_configured')),
  attempt_count integer not null default 0,
  last_error text,
  last_attempt_at timestamptz,
  dispatched_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notification_outbox_pending_idx
  on public.notification_outbox(overall_status,created_at)
  where overall_status in ('pending','partial','failed');
create index if not exists notification_outbox_user_idx
  on public.notification_outbox(target_user_id,created_at desc);

alter table public.system_controls enable row level security;
alter table public.system_releases enable row level security;
alter table public.system_control_events enable row level security;
alter table public.system_activity_logs enable row level security;
alter table public.user_notification_preferences enable row level security;
alter table public.notification_push_subscriptions enable row level security;
alter table public.notification_outbox enable row level security;

drop policy if exists "authenticated users read system state" on public.system_controls;
create policy "authenticated users read system state" on public.system_controls
for select to authenticated using(true);
drop policy if exists "developer controls system state" on public.system_controls;
create policy "developer controls system state" on public.system_controls
for update to authenticated using(private.is_slfa_developer())
with check(private.is_slfa_developer());

drop policy if exists "developer reads releases" on public.system_releases;
create policy "developer reads releases" on public.system_releases
for select to authenticated using(private.is_slfa_developer());
drop policy if exists "developer records releases" on public.system_releases;
create policy "developer records releases" on public.system_releases
for insert to authenticated with check(private.is_slfa_developer());
drop policy if exists "developer updates releases" on public.system_releases;
create policy "developer updates releases" on public.system_releases
for update to authenticated using(private.is_slfa_developer())
with check(private.is_slfa_developer());

drop policy if exists "developer reads control events" on public.system_control_events;
create policy "developer reads control events" on public.system_control_events
for select to authenticated using(private.is_slfa_developer());

drop policy if exists "users insert own activity" on public.system_activity_logs;
create policy "users insert own activity" on public.system_activity_logs
for insert to authenticated with check(user_id=(select auth.uid()));
drop policy if exists "users and developer read activity" on public.system_activity_logs;
create policy "users and developer read activity" on public.system_activity_logs
for select to authenticated using(user_id=(select auth.uid()) or private.is_slfa_developer());

drop policy if exists "users read own notification preferences" on public.user_notification_preferences;
create policy "users read own notification preferences" on public.user_notification_preferences
for select to authenticated using(user_id=(select auth.uid()) or private.is_slfa_developer());
drop policy if exists "users insert own notification preferences" on public.user_notification_preferences;
create policy "users insert own notification preferences" on public.user_notification_preferences
for insert to authenticated with check(user_id=(select auth.uid()));
drop policy if exists "users update own notification preferences" on public.user_notification_preferences;
create policy "users update own notification preferences" on public.user_notification_preferences
for update to authenticated using(user_id=(select auth.uid()))
with check(user_id=(select auth.uid()));

drop policy if exists "users manage own push subscriptions" on public.notification_push_subscriptions;
create policy "users manage own push subscriptions" on public.notification_push_subscriptions
for all to authenticated using(user_id=(select auth.uid()))
with check(user_id=(select auth.uid()));

drop policy if exists "users and developer read notification inbox" on public.notification_outbox;
create policy "users and developer read notification inbox" on public.notification_outbox
for select to authenticated using(target_user_id=(select auth.uid()) or private.is_slfa_developer());

grant select on public.system_controls to authenticated;
grant select,insert,update on public.system_releases to authenticated;
grant select on public.system_control_events to authenticated;
grant select,insert on public.system_activity_logs to authenticated;
grant select,insert,update on public.user_notification_preferences to authenticated;
grant select,insert,update,delete on public.notification_push_subscriptions to authenticated;
grant select on public.notification_outbox to authenticated;
grant all on public.system_controls,public.system_releases,public.system_control_events,
  public.system_activity_logs,public.user_notification_preferences,
  public.notification_push_subscriptions,public.notification_outbox to service_role;
grant usage,select on sequence public.system_control_events_id_seq,
  public.system_activity_logs_id_seq to service_role;

-- Developer-only read policy across every operational table.
do $policies$
declare t text;
begin
  foreach t in array array[
    'access_requests','audit_logs','clubs','competitions','match_commissioner_reports',
    'match_incidents','match_officials','matches','player_suspensions','players',
    'referee_reports','report_attachments','report_reviews','team_sheet_players',
    'team_sheets','user_memberships','venues'
  ] loop
    execute format('drop policy if exists %I on public.%I','developer may inspect all operations',t);
    execute format('create policy %I on public.%I for select to authenticated using(private.is_slfa_developer())',
      'developer may inspect all operations',t);
  end loop;
end
$policies$;

create or replace function private.guard_slfa_system_writes()
returns trigger
language plpgsql
set search_path=public,pg_temp
as $function$
declare v_state text;
begin
  if current_user in ('postgres','service_role') or private.is_slfa_developer() then
    if tg_op='DELETE' then return old; else return new; end if;
  end if;
  select operating_state into v_state from public.system_controls where id=1;
  if coalesce(v_state,'active')<>'active' then
    raise exception 'SLFA Match Operations is %. All operational writes are currently disabled by the technical maintainer.',v_state
      using errcode='55000';
  end if;
  if tg_op='DELETE' then return old; else return new; end if;
end;
$function$;

do $guards$
declare t text;
begin
  foreach t in array array[
    'access_requests','user_memberships','competitions','clubs','venues','matches',
    'players','team_sheets','team_sheet_players','referee_reports',
    'match_commissioner_reports','match_incidents','match_officials',
    'report_attachments','report_reviews','player_suspensions'
  ] loop
    execute format('drop trigger if exists enforce_global_system_state on public.%I',t);
    execute format('create trigger enforce_global_system_state before insert or update or delete on public.%I for each row execute function private.guard_slfa_system_writes()',t);
  end loop;
end
$guards$;

create or replace function private.log_system_control_change()
returns trigger language plpgsql security definer
set search_path=public,pg_temp
as $function$
begin
  insert into public.system_control_events(previous_state,new_state,reason,changed_by)
  values(old.operating_state,new.operating_state,new.maintenance_message,new.updated_by);
  return new;
end;
$function$;
drop trigger if exists log_system_control_change on public.system_controls;
create trigger log_system_control_change after update of operating_state,maintenance_message
on public.system_controls for each row
when(old.operating_state is distinct from new.operating_state
  or old.maintenance_message is distinct from new.maintenance_message)
execute function private.log_system_control_change();

create or replace function private.prevent_activity_log_mutation()
returns trigger language plpgsql
set search_path=public,pg_temp
as $function$
begin raise exception 'Activity history is append-only.'; end;
$function$;
drop trigger if exists prevent_activity_log_mutation on public.system_activity_logs;
create trigger prevent_activity_log_mutation before update or delete
on public.system_activity_logs for each row execute function private.prevent_activity_log_mutation();

-- Provider credentials are written by the developer only and remain encrypted in Vault.
create or replace function public.store_slfa_notification_secret(p_name text,p_secret text)
returns void language plpgsql security definer
set search_path=public,private,vault,pg_temp
as $function$
declare v_id uuid;
begin
  if not private.is_slfa_developer() then raise exception 'Only the technical developer can configure notification providers.'; end if;
  if p_name not in ('RESEND_API_KEY','RESEND_FROM_EMAIL','TWILIO_ACCOUNT_SID','TWILIO_AUTH_TOKEN',
    'TWILIO_FROM_NUMBER','VAPID_PUBLIC_KEY','VAPID_PRIVATE_KEY','VAPID_SUBJECT','GITHUB_DEPLOY_TOKEN') then
    raise exception 'Unsupported secret name.';
  end if;
  if p_secret is null or length(trim(p_secret))=0 or length(p_secret)>4000 then raise exception 'Invalid provider value.'; end if;
  select id into v_id from vault.secrets where name=p_name order by created_at desc limit 1;
  if v_id is null then perform vault.create_secret(p_secret,p_name,'Koroma Leone Tech SLFA Match Operations provider credential');
  else perform vault.update_secret(v_id,p_secret,p_name,'Koroma Leone Tech SLFA Match Operations provider credential'); end if;
end;
$function$;
revoke all on function public.store_slfa_notification_secret(text,text) from public,anon;
grant execute on function public.store_slfa_notification_secret(text,text) to authenticated;

create or replace function public.get_slfa_notification_secrets()
returns table(name text,secret_value text)
language plpgsql security definer
set search_path=public,vault,pg_temp
as $function$
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception 'Service role required.'; end if;
  return query select s.name,s.decrypted_secret from vault.decrypted_secrets s
  where s.name=any(array['RESEND_API_KEY','RESEND_FROM_EMAIL','TWILIO_ACCOUNT_SID','TWILIO_AUTH_TOKEN',
    'TWILIO_FROM_NUMBER','VAPID_PUBLIC_KEY','VAPID_PRIVATE_KEY','VAPID_SUBJECT',
    'GITHUB_DEPLOY_TOKEN','SLFA_CRON_SECRET']);
end;
$function$;
revoke all on function public.get_slfa_notification_secrets() from public,anon,authenticated;
grant execute on function public.get_slfa_notification_secrets() to service_role;

do $cron_secret$
begin
  if not exists(select 1 from vault.secrets where name='SLFA_CRON_SECRET') then
    perform vault.create_secret(gen_random_uuid()::text||gen_random_uuid()::text,
      'SLFA_CRON_SECRET','Internal secret for SLFA notification scheduler');
  end if;
end
$cron_secret$;

create or replace function private.enqueue_slfa_notification(
  p_user_id uuid,p_event_type text,p_title text,p_message text,
  p_entity_table text,p_entity_id text,p_dedupe_key text
)
returns void language plpgsql security definer
set search_path=public,pg_temp
as $function$
begin
  if p_user_id is null then return; end if;
  insert into public.notification_outbox(target_user_id,event_type,title,message,entity_table,entity_id,dedupe_key)
  values(p_user_id,p_event_type,left(p_title,160),left(p_message,2000),p_entity_table,p_entity_id,p_dedupe_key)
  on conflict(dedupe_key) do nothing;
end;
$function$;
revoke all on function private.enqueue_slfa_notification(uuid,text,text,text,text,text,text) from public,anon,authenticated;

create or replace function private.enqueue_matchday_event_notifications()
returns trigger language plpgsql security definer
set search_path=public,pg_temp
as $function$
declare
  v_competition_id uuid;
  v_status text;
  v_entity_id text;
  v_target uuid;
  v_rec record;
  v_type text;
  v_title text;
  v_message text;
begin
  if tg_table_name='system_controls' then
    if old.operating_state is not distinct from new.operating_state
       and old.maintenance_message is not distinct from new.maintenance_message then return new; end if;
    for v_rec in select distinct user_id from public.user_memberships where is_active loop
      perform private.enqueue_slfa_notification(v_rec.user_id,'system_status',
        case new.operating_state when 'active' then 'System reactivated' when 'frozen' then 'System access frozen' else 'System suspended' end,
        coalesce(nullif(new.maintenance_message,''),'The system operating state has changed.'),
        'system_controls','1','system:'||new.id::text||':'||new.updated_at::text||':'||v_rec.user_id::text);
    end loop;
    return new;
  end if;
  if tg_table_name='access_requests' then
    if tg_op<>'INSERT' then return new; end if;
    for v_rec in select distinct user_id from public.user_memberships where is_active and role='super_admin' loop
      perform private.enqueue_slfa_notification(v_rec.user_id,'access_request','New SLFA access request',
        coalesce(new.display_name,new.email)||' has requested access.','access_requests',new.id::text,
        'access:'||new.id::text||':'||v_rec.user_id::text);
    end loop;
    return new;
  end if;
  if tg_table_name='report_reviews' then
    if new.report_type='team_sheet' then select submitted_by into v_target from public.team_sheets where id=new.report_id;
    elsif new.report_type='referee' then select submitted_by into v_target from public.referee_reports where id=new.report_id;
    elsif new.report_type='commissioner' then select submitted_by into v_target from public.match_commissioner_reports where id=new.report_id;
    end if;
    perform private.enqueue_slfa_notification(v_target,'report_review_'||new.decision,'Match record review update',
      coalesce(new.comments,'A match record review decision has been recorded.'),
      new.report_type,new.report_id::text,'review:'||new.id::text||':'||coalesce(v_target::text,'none'));
    return new;
  end if;
  if tg_table_name='team_sheets' then
    v_status:=new.status;v_entity_id:=new.id::text;
    select competition_id into v_competition_id from public.matches where id=new.match_id;
    if v_status='submitted' and (tg_op='INSERT' or old.status is distinct from new.status) then
      for v_rec in select distinct user_id from public.user_memberships
        where is_active and role in ('super_admin','slfa_admin','competition_admin')
          and (competition_id is null or competition_id=v_competition_id) loop
        perform private.enqueue_slfa_notification(v_rec.user_id,'team_sheet_submitted','Electronic team sheet submitted',
          'A club has submitted an electronic team sheet for a match.','team_sheets',v_entity_id,
          'team_sheet_submitted:'||v_entity_id||':'||v_rec.user_id::text);
      end loop;
    elsif v_status in ('returned_for_correction','approved','rejected','referred')
       and (tg_op='INSERT' or old.status is distinct from new.status) then
      perform private.enqueue_slfa_notification(new.submitted_by,'team_sheet_'||v_status,'Team sheet status updated',
        'Your electronic team sheet status is now '||replace(v_status,'_',' ')||'.',
        'team_sheets',v_entity_id,'team_sheet_status:'||v_entity_id||':'||v_status||':'||new.updated_at::text);
    end if;
    return new;
  end if;
  if tg_table_name in ('referee_reports','match_commissioner_reports') then
    v_status:=new.status;v_entity_id:=new.id::text;
    select competition_id into v_competition_id from public.matches where id=new.match_id;
    if v_status='submitted' and (tg_op='INSERT' or old.status is distinct from new.status) then
      v_type:=case when tg_table_name='referee_reports' then 'referee_report_submitted' else 'commissioner_report_submitted' end;
      v_title:=case when tg_table_name='referee_reports' then 'Referee report submitted' else 'Commissioner report submitted' end;
      for v_rec in select distinct user_id from public.user_memberships
        where is_active and role in ('super_admin','slfa_admin','competition_admin')
          and (competition_id is null or competition_id=v_competition_id) loop
        perform private.enqueue_slfa_notification(v_rec.user_id,v_type,v_title,
          'A match official submitted a report for a match.',tg_table_name,v_entity_id,
          v_type||':'||v_entity_id||':'||v_rec.user_id::text);
      end loop;
    elsif v_status in ('returned','reviewed','referred','rejected') and old.status is distinct from new.status then
      perform private.enqueue_slfa_notification(new.submitted_by,tg_table_name||'_'||v_status,
        'Match report status updated','Your report status is now '||v_status||'.',
        tg_table_name,v_entity_id,tg_table_name||':'||v_entity_id||':'||v_status||':'||new.updated_at::text);
    end if;
    return new;
  end if;
  if tg_table_name='match_incidents' and tg_op='INSERT' then
    select competition_id into v_competition_id from public.matches where id=new.match_id;
    for v_rec in select distinct user_id from public.user_memberships
      where is_active and role in ('super_admin','slfa_admin','competition_admin')
        and (competition_id is null or competition_id=v_competition_id) loop
      perform private.enqueue_slfa_notification(v_rec.user_id,'match_incident','New match incident logged',
        'A new match incident requires attention: '||new.incident_type||'.',
        'match_incidents',new.id::text,'incident:'||new.id::text||':'||v_rec.user_id::text);
    end loop;
  end if;
  return new;
end;
$function$;
revoke all on function private.enqueue_matchday_event_notifications() from public,anon,authenticated;

drop trigger if exists notify_team_sheet_events on public.team_sheets;
create trigger notify_team_sheet_events after insert or update of status on public.team_sheets
for each row execute function private.enqueue_matchday_event_notifications();
drop trigger if exists notify_referee_report_events on public.referee_reports;
create trigger notify_referee_report_events after insert or update of status on public.referee_reports
for each row execute function private.enqueue_matchday_event_notifications();
drop trigger if exists notify_commissioner_report_events on public.match_commissioner_reports;
create trigger notify_commissioner_report_events after insert or update of status on public.match_commissioner_reports
for each row execute function private.enqueue_matchday_event_notifications();
drop trigger if exists notify_incident_events on public.match_incidents;
create trigger notify_incident_events after insert on public.match_incidents
for each row execute function private.enqueue_matchday_event_notifications();
drop trigger if exists notify_review_events on public.report_reviews;
create trigger notify_review_events after insert on public.report_reviews
for each row execute function private.enqueue_matchday_event_notifications();
drop trigger if exists notify_access_request_events on public.access_requests;
create trigger notify_access_request_events after insert on public.access_requests
for each row execute function private.enqueue_matchday_event_notifications();
drop trigger if exists notify_system_control_events on public.system_controls;
create trigger notify_system_control_events after update of operating_state,maintenance_message on public.system_controls
for each row execute function private.enqueue_matchday_event_notifications();

create or replace function private.queue_matchday_deadline_notifications()
returns void language plpgsql security definer
set search_path=public,pg_temp
as $function$
declare m record;club uuid;target record;deadline_at timestamptz;event_key text;
begin
  for m in select x.*,c.team_sheet_deadline_minutes,c.referee_report_deadline_hours,c.commissioner_report_deadline_hours
    from public.matches x join public.competitions c on c.id=x.competition_id
    where x.status not in ('cancelled','abandoned') loop
    foreach club in array array[m.home_club_id,m.away_club_id] loop
      deadline_at:=m.kickoff_at-make_interval(mins=>coalesce(m.team_sheet_deadline_minutes,60));
      if deadline_at<=now()+interval '24 hours' and not exists(
        select 1 from public.team_sheets s where s.match_id=m.id and s.club_id=club
          and s.status in ('submitted','under_review','locked','approved')) then
        for target in select distinct user_id from public.user_memberships
          where is_active and role='club_manager' and club_id=club
            and (competition_id is null or competition_id=m.competition_id) loop
          event_key:='deadline:team_sheet:'||m.id::text||':'||club::text||':'||target.user_id::text||':'||deadline_at::text;
          perform private.enqueue_slfa_notification(target.user_id,'team_sheet_deadline',
            case when deadline_at<now() then 'Team sheet overdue' else 'Team sheet deadline approaching' end,
            'A team sheet is missing for a match. Deadline: '||to_char(deadline_at at time zone 'Africa/Freetown','DD Mon YYYY HH24:MI')||' Freetown time.',
            'matches',m.id::text,event_key);
        end loop;
      end if;
    end loop;
    if m.referee_user_id is not null and not exists(
      select 1 from public.referee_reports r where r.match_id=m.id and r.status in ('submitted','under_review','reviewed')) then
      deadline_at:=m.kickoff_at+make_interval(hours=>coalesce(m.referee_report_deadline_hours,24));
      if deadline_at<=now()+interval '24 hours' then
        event_key:='deadline:referee:'||m.id::text||':'||m.referee_user_id::text||':'||deadline_at::text;
        perform private.enqueue_slfa_notification(m.referee_user_id,'referee_report_deadline',
          case when deadline_at<now() then 'Referee report overdue' else 'Referee report deadline approaching' end,
          'Your referee report is missing. Deadline: '||to_char(deadline_at at time zone 'Africa/Freetown','DD Mon YYYY HH24:MI')||' Freetown time.',
          'matches',m.id::text,event_key);
      end if;
    end if;
    if m.commissioner_user_id is not null and not exists(
      select 1 from public.match_commissioner_reports r where r.match_id=m.id and r.status in ('submitted','under_review','reviewed')) then
      deadline_at:=m.kickoff_at+make_interval(hours=>coalesce(m.commissioner_report_deadline_hours,24));
      if deadline_at<=now()+interval '24 hours' then
        event_key:='deadline:commissioner:'||m.id::text||':'||m.commissioner_user_id::text||':'||deadline_at::text;
        perform private.enqueue_slfa_notification(m.commissioner_user_id,'commissioner_report_deadline',
          case when deadline_at<now() then 'Commissioner report overdue' else 'Commissioner report deadline approaching' end,
          'Your commissioner report is missing. Deadline: '||to_char(deadline_at at time zone 'Africa/Freetown','DD Mon YYYY HH24:MI')||' Freetown time.',
          'matches',m.id::text,event_key);
      end if;
    end if;
  end loop;
end;
$function$;
revoke all on function private.queue_matchday_deadline_notifications() from public,anon,authenticated;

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

notify pgrst,'reload schema';
