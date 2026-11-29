
-- SLFA Security, Access and Recovery Assurance Centre
-- Deploy after the shared SLFA identity, module-access and invitation tables exist.
-- One copy is kept beside each application because the databases are intentionally separate.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists public.slfa_access_reviews (
  id uuid primary key default gen_random_uuid(),
  application_key text not null check (application_key = 'NATIONAL_TEAMS'),
  access_id uuid not null,
  subject_user_id uuid not null,
  role_key_at_review text not null,
  access_status_at_review text not null,
  profile_status_at_review text not null,
  cycle_label text not null,
  due_date date,
  review_decision text not null default 'pending'
    check (review_decision in ('pending','retain','amend','revoke')),
  review_reason text,
  reviewer_id uuid,
  reviewed_at timestamptz,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (application_key, access_id, cycle_label),
  check (
    (review_decision = 'pending' and reviewer_id is null and reviewed_at is null)
    or
    (review_decision <> 'pending' and reviewer_id is not null
      and reviewed_at is not null and reviewer_id <> subject_user_id)
  ),
  check (review_decision not in ('amend','revoke') or length(trim(coalesce(review_reason,''))) > 0)
);

create table if not exists public.slfa_recovery_exercises (
  id uuid primary key default gen_random_uuid(),
  application_key text not null check (application_key = 'NATIONAL_TEAMS'),
  exercise_type text not null
    check (exercise_type in ('backup_verification','restore_test','disaster_recovery_drill','incident_response_drill')),
  performed_at timestamptz not null,
  data_scope text not null,
  backup_reference text,
  restore_performed boolean not null default false,
  outcome text not null check (outcome in ('passed','partial','failed')),
  target_rpo_minutes integer not null check (target_rpo_minutes >= 0),
  measured_rpo_minutes integer check (measured_rpo_minutes is null or measured_rpo_minutes >= 0),
  target_rto_minutes integer not null check (target_rto_minutes >= 0),
  measured_rto_minutes integer check (measured_rto_minutes is null or measured_rto_minutes >= 0),
  evidence_reference text,
  findings text,
  follow_up_action text,
  follow_up_due date,
  submitted_by uuid not null default auth.uid(),
  verification_status text not null default 'pending'
    check (verification_status in ('pending','verified','rejected')),
  reviewed_by uuid,
  reviewed_at timestamptz,
  verification_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (outcome <> 'passed' or length(trim(coalesce(evidence_reference,''))) > 0),
  check (
    (verification_status = 'pending' and reviewed_by is null and reviewed_at is null)
    or
    (verification_status in ('verified','rejected') and reviewed_by is not null
      and reviewed_at is not null and reviewed_by <> submitted_by)
  )
);

create table if not exists public.slfa_security_events (
  id uuid primary key default gen_random_uuid(),
  event_code text not null,
  category text not null check (category in ('access_control','assurance','resilience')),
  severity text not null check (severity in ('info','low','medium','high','critical')),
  summary text not null,
  actor_id uuid,
  target_user_id uuid,
  resource_table text,
  resource_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  source text not null default 'database_trigger',
  event_status text not null default 'open'
    check (event_status in ('open','acknowledged','resolved')),
  acknowledged_by uuid,
  acknowledged_at timestamptz,
  resolution_note text,
  created_at timestamptz not null default now(),
  check (
    (event_status = 'open' and acknowledged_by is null and acknowledged_at is null)
    or
    (event_status in ('acknowledged','resolved') and acknowledged_by is not null
      and acknowledged_at is not null)
  ),
  check (event_status <> 'resolved' or length(trim(coalesce(resolution_note,''))) > 0)
);

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid='public.slfa_access_reviews'::regclass and conname='slfa_access_reviews_application_key_check') then
    alter table public.slfa_access_reviews add constraint slfa_access_reviews_application_key_check check (application_key='NATIONAL_TEAMS');
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.slfa_recovery_exercises'::regclass and conname='slfa_recovery_exercises_application_key_check') then
    alter table public.slfa_recovery_exercises add constraint slfa_recovery_exercises_application_key_check check (application_key='NATIONAL_TEAMS');
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.slfa_access_reviews'::regclass and conname='slfa_access_reviews_decision_reason_check') then
    alter table public.slfa_access_reviews add constraint slfa_access_reviews_decision_reason_check
      check (review_decision not in ('amend','revoke') or length(trim(coalesce(review_reason,''))) > 0);
  end if;
end $$;

create index if not exists slfa_access_reviews_app_cycle_idx
  on public.slfa_access_reviews (application_key, cycle_label, review_decision);
create index if not exists slfa_access_reviews_subject_idx
  on public.slfa_access_reviews (subject_user_id, created_at desc);
create index if not exists slfa_recovery_exercises_app_date_idx
  on public.slfa_recovery_exercises (application_key, performed_at desc);
create index if not exists slfa_recovery_exercises_verification_idx
  on public.slfa_recovery_exercises (verification_status, performed_at desc);
create index if not exists slfa_security_events_created_idx
  on public.slfa_security_events (created_at desc);
create index if not exists slfa_security_events_open_idx
  on public.slfa_security_events (event_status, severity, created_at desc);

alter table public.slfa_access_reviews enable row level security;
alter table public.slfa_recovery_exercises enable row level security;
alter table public.slfa_security_events enable row level security;
revoke all on public.slfa_access_reviews, public.slfa_recovery_exercises, public.slfa_security_events from public, anon, authenticated;
grant select, insert, update on public.slfa_access_reviews to authenticated;
grant select, insert, update on public.slfa_recovery_exercises to authenticated;
grant select, update on public.slfa_security_events to authenticated;

-- Keep the existing self-profile update policy; merge both SELECT paths into one policy.
drop policy if exists developer_read_all_profiles on public.user_profiles;
drop policy if exists user_profiles_read_self on public.user_profiles;
drop policy if exists user_profiles_read_self_or_assurance_admin on public.user_profiles;
create policy user_profiles_read_self_or_assurance_admin on public.user_profiles
for select to authenticated
using (
  id = (select auth.uid())
  or (select public.app_role()) in ('DEVELOPER','SUPER_ADMIN')
);

drop policy if exists assurance_access_reviews_select on public.slfa_access_reviews;
create policy assurance_access_reviews_select on public.slfa_access_reviews
for select to authenticated
using ((select public.app_role()) in ('DEVELOPER','SUPER_ADMIN'));

drop policy if exists assurance_access_reviews_insert on public.slfa_access_reviews;
create policy assurance_access_reviews_insert on public.slfa_access_reviews
for insert to authenticated
with check (
  (select public.app_role()) in ('DEVELOPER','SUPER_ADMIN')
  and created_by = (select auth.uid())
  and review_decision = 'pending'
  and reviewer_id is null
  and reviewed_at is null
);

drop policy if exists assurance_access_reviews_update on public.slfa_access_reviews;
create policy assurance_access_reviews_update on public.slfa_access_reviews
for update to authenticated
using ((select public.app_role()) in ('DEVELOPER','SUPER_ADMIN'))
with check (
  (select public.app_role()) in ('DEVELOPER','SUPER_ADMIN')
  and review_decision in ('retain','amend','revoke')
  and reviewer_id = (select auth.uid())
  and reviewer_id <> subject_user_id
  and reviewed_at is not null
);

drop policy if exists assurance_recovery_select on public.slfa_recovery_exercises;
create policy assurance_recovery_select on public.slfa_recovery_exercises
for select to authenticated
using ((select public.app_role()) in ('DEVELOPER','SUPER_ADMIN'));

drop policy if exists assurance_recovery_insert on public.slfa_recovery_exercises;
create policy assurance_recovery_insert on public.slfa_recovery_exercises
for insert to authenticated
with check (
  (select public.app_role()) in ('DEVELOPER','SUPER_ADMIN')
  and submitted_by = (select auth.uid())
  and verification_status = 'pending'
  and reviewed_by is null
  and reviewed_at is null
);

drop policy if exists assurance_recovery_update on public.slfa_recovery_exercises;
create policy assurance_recovery_update on public.slfa_recovery_exercises
for update to authenticated
using (
  (select public.app_role()) in ('DEVELOPER','SUPER_ADMIN')
  and verification_status = 'pending'
  and submitted_by <> (select auth.uid())
)
with check (
  (select public.app_role()) in ('DEVELOPER','SUPER_ADMIN')
  and verification_status in ('verified','rejected')
  and submitted_by <> (select auth.uid())
  and reviewed_by = (select auth.uid())
  and reviewed_at is not null
);

drop policy if exists assurance_security_events_select on public.slfa_security_events;
create policy assurance_security_events_select on public.slfa_security_events
for select to authenticated
using ((select public.app_role()) in ('DEVELOPER','SUPER_ADMIN'));

drop policy if exists assurance_security_events_update on public.slfa_security_events;
create policy assurance_security_events_update on public.slfa_security_events
for update to authenticated
using ((select public.app_role()) in ('DEVELOPER','SUPER_ADMIN'))
with check (
  (select public.app_role()) in ('DEVELOPER','SUPER_ADMIN')
  and acknowledged_by = (select auth.uid())
  and acknowledged_at is not null
  and event_status in ('acknowledged','resolved')
);

create or replace function public.get_slfa_assurance_access_roster()
returns table (
  access_id uuid, user_id uuid, email text, full_name text, profile_status text,
  system_role text, application_key text, role_key text, access_status text,
  assigned_by uuid, granted_at timestamptz
)
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is null or coalesce(public.app_role(), '') not in ('DEVELOPER','SUPER_ADMIN') then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  return query
    select ma.id, ma.user_id, up.email, up.full_name, up.status, up.system_role,
           ma.application_key, ma.role_key, ma.access_status, ma.assigned_by, ma.created_at
    from public.slfa_module_access ma
    join public.user_profiles up on up.id = ma.user_id
    where ma.application_key = 'NATIONAL_TEAMS'
    order by lower(coalesce(up.full_name,'')), lower(up.email), ma.role_key;
end;
$$;
revoke all on function public.get_slfa_assurance_access_roster() from public, anon, authenticated;
grant execute on function public.get_slfa_assurance_access_roster() to authenticated;

create or replace function private.validate_slfa_access_review_insert()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if auth.uid() is null or new.created_by is distinct from auth.uid()
     or new.review_decision <> 'pending' or new.reviewer_id is not null or new.reviewed_at is not null then
    raise exception 'A new review must be a pending snapshot created by the signed-in administrator';
  end if;
  if not exists (
    select 1 from public.slfa_module_access ma
    join public.user_profiles up on up.id=ma.user_id
    where ma.id=new.access_id and ma.user_id=new.subject_user_id
      and ma.application_key='NATIONAL_TEAMS' and new.application_key='NATIONAL_TEAMS'
      and ma.role_key=new.role_key_at_review and ma.access_status=new.access_status_at_review
      and up.status=new.profile_status_at_review
  ) then
    raise exception 'Access review snapshot does not match a current application role assignment';
  end if;
  if new.subject_user_id=auth.uid() then raise exception 'Self-review is not permitted'; end if;
  return new;
end;
$$;
revoke all on function private.validate_slfa_access_review_insert() from public, anon, authenticated;

create or replace function private.guard_slfa_assurance_record_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_table_name='slfa_access_reviews' then
    if row(new.id,new.application_key,new.access_id,new.subject_user_id,new.role_key_at_review,new.access_status_at_review,new.profile_status_at_review,new.cycle_label,new.due_date,new.created_by,new.created_at)
       is distinct from
       row(old.id,old.application_key,old.access_id,old.subject_user_id,old.role_key_at_review,old.access_status_at_review,old.profile_status_at_review,old.cycle_label,old.due_date,old.created_by,old.created_at) then
      raise exception 'Access review snapshot fields are immutable';
    end if;
    if old.review_decision<>'pending' or new.review_decision not in ('retain','amend','revoke')
       or new.reviewer_id is distinct from auth.uid() or new.reviewer_id=new.subject_user_id or new.reviewed_at is null then
      raise exception 'A pending review can be decided once by a reviewer other than the account subject';
    end if;
    new.updated_at:=now();
  elsif tg_table_name='slfa_recovery_exercises' then
    if row(new.id,new.application_key,new.exercise_type,new.performed_at,new.data_scope,new.backup_reference,new.restore_performed,new.outcome,new.target_rpo_minutes,new.measured_rpo_minutes,new.target_rto_minutes,new.measured_rto_minutes,new.evidence_reference,new.findings,new.follow_up_action,new.follow_up_due,new.submitted_by,new.created_at)
       is distinct from
       row(old.id,old.application_key,old.exercise_type,old.performed_at,old.data_scope,old.backup_reference,old.restore_performed,old.outcome,old.target_rpo_minutes,old.measured_rpo_minutes,old.target_rto_minutes,old.measured_rto_minutes,old.evidence_reference,old.findings,old.follow_up_action,old.follow_up_due,old.submitted_by,old.created_at) then
      raise exception 'Recovery exercise evidence is immutable; submit a new record';
    end if;
    if old.verification_status<>'pending' or new.verification_status not in ('verified','rejected')
       or new.reviewed_by is distinct from auth.uid() or new.reviewed_by=new.submitted_by or new.reviewed_at is null then
      raise exception 'Recovery verification requires a second authorised reviewer';
    end if;
    new.updated_at:=now();
  elsif tg_table_name='slfa_security_events' then
    if row(new.id,new.event_code,new.category,new.severity,new.summary,new.actor_id,new.target_user_id,new.resource_table,new.resource_id,new.metadata,new.source,new.created_at)
       is distinct from
       row(old.id,old.event_code,old.category,old.severity,old.summary,old.actor_id,old.target_user_id,old.resource_table,old.resource_id,old.metadata,old.source,old.created_at) then
      raise exception 'Security event details are immutable';
    end if;
    if old.event_status='open' then
      if new.event_status<>'acknowledged' then raise exception 'Open events must be acknowledged before resolution'; end if;
    elsif old.event_status='acknowledged' then
      if new.event_status<>'resolved' or length(trim(coalesce(new.resolution_note,'')))=0 then
        raise exception 'Acknowledged events require a resolution note before closure';
      end if;
    else
      raise exception 'Resolved security events are immutable';
    end if;
    if new.acknowledged_by is distinct from auth.uid() or new.acknowledged_at is null then
      raise exception 'The current authorised reviewer must acknowledge the event';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.guard_slfa_assurance_record_update() from public, anon, authenticated;

create or replace function private.capture_slfa_assurance_security_event()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_row jsonb;
  v_old jsonb;
  v_app text;
  v_role text;
  v_status text;
  v_target uuid;
  v_resource uuid;
  v_code text;
  v_category text := 'assurance';
  v_severity text := 'medium';
  v_summary text;
  v_meta jsonb := '{}'::jsonb;
begin
  v_row:=case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_app:=coalesce(v_row->>'application_key','NATIONAL_TEAMS');
  v_resource:=nullif(v_row->>'id','')::uuid;
  if tg_table_name='user_profiles' then
    v_target:=nullif(v_row->>'id','')::uuid;
    v_role:=v_row->>'system_role'; v_status:=v_row->>'status';
    if tg_op='UPDATE' then
      v_old:=to_jsonb(old);
      if v_old->>'system_role' is not distinct from v_role and v_old->>'status' is not distinct from v_status then return new; end if;
    end if;
    v_code:='USER_PROFILE_PRIVILEGE_'||tg_op;
    v_category:='access_control';
    v_severity:=case when v_status='Suspended' or v_role in ('DEVELOPER','SUPER_ADMIN') then 'high' else 'medium' end;
    v_summary:='Account access state or system privilege '||lower(tg_op);
    v_meta:=jsonb_build_object('application_key','NATIONAL_TEAMS','system_role',v_role,'profile_status',v_status);
  elsif tg_table_name='slfa_module_access' then
    v_role:=v_row->>'role_key'; v_status:=v_row->>'access_status';
    v_target:=nullif(v_row->>'user_id','')::uuid;
    v_code:='ACCESS_GRANT_'||tg_op; v_category:='access_control';
    v_severity:=case when v_role in ('NT_SYSTEM_ADMIN','FINANCE_ADMIN') or tg_op='DELETE' then 'high' else 'medium' end;
    v_summary:='Application role '||coalesce(v_role,'unknown')||' '||lower(tg_op);
    v_meta:=jsonb_build_object('application_key',v_app,'role_key',v_role,'access_status',v_status);
  elsif tg_table_name='slfa_module_invitations' then
    v_role:=v_row->>'role_key'; v_status:=v_row->>'invitation_status';
    v_code:='ACCESS_INVITATION_'||tg_op; v_category:='access_control'; v_severity:='low';
    v_summary:='Application access invitation '||lower(tg_op);
    v_meta:=jsonb_build_object('application_key',v_app,'role_key',v_role,'invitation_status',v_status);
  elsif tg_table_name='slfa_access_reviews' then
    v_target:=nullif(v_row->>'subject_user_id','')::uuid;
    v_code:='ACCESS_REVIEW_'||tg_op; v_category:='access_control';
    v_severity:=case when v_row->>'review_decision'='revoke' then 'high' else 'low' end;
    v_summary:='Access recertification record '||lower(tg_op)||': '||coalesce(v_row->>'review_decision','pending');
    v_meta:=jsonb_build_object('application_key',v_app,'role_key',v_row->>'role_key_at_review','decision',v_row->>'review_decision','cycle',v_row->>'cycle_label');
  elsif tg_table_name='slfa_recovery_exercises' then
    v_code:='RECOVERY_EXERCISE_'||tg_op; v_category:='resilience';
    v_severity:=case when v_row->>'outcome'='failed' then 'high' else 'medium' end;
    v_summary:='Recovery exercise recorded: '||coalesce(v_row->>'exercise_type','unknown')||' / '||coalesce(v_row->>'outcome','unknown');
    v_meta:=jsonb_build_object('application_key',v_app,'exercise_type',v_row->>'exercise_type','outcome',v_row->>'outcome','verification_status',v_row->>'verification_status');
  else
    return case when tg_op='DELETE' then old else new end;
  end if;
  insert into public.slfa_security_events(event_code,category,severity,summary,actor_id,target_user_id,resource_table,resource_id,metadata,source)
  values(v_code,v_category,v_severity,v_summary,auth.uid(),v_target,tg_table_name,v_resource,v_meta,'database_trigger');
  return case when tg_op='DELETE' then old else new end;
end;
$$;
revoke all on function private.capture_slfa_assurance_security_event() from public, anon, authenticated;

drop trigger if exists validate_slfa_access_review_insert on public.slfa_access_reviews;
create trigger validate_slfa_access_review_insert before insert on public.slfa_access_reviews
for each row execute function private.validate_slfa_access_review_insert();

drop trigger if exists guard_slfa_access_review_update on public.slfa_access_reviews;
create trigger guard_slfa_access_review_update before update on public.slfa_access_reviews
for each row execute function private.guard_slfa_assurance_record_update();
drop trigger if exists guard_slfa_recovery_update on public.slfa_recovery_exercises;
create trigger guard_slfa_recovery_update before update on public.slfa_recovery_exercises
for each row execute function private.guard_slfa_assurance_record_update();
drop trigger if exists guard_slfa_security_event_update on public.slfa_security_events;
create trigger guard_slfa_security_event_update before update on public.slfa_security_events
for each row execute function private.guard_slfa_assurance_record_update();

drop trigger if exists assurance_capture_profile_privilege on public.user_profiles;
create trigger assurance_capture_profile_privilege after insert or update or delete on public.user_profiles
for each row execute function private.capture_slfa_assurance_security_event();
drop trigger if exists assurance_capture_access_grant on public.slfa_module_access;
create trigger assurance_capture_access_grant after insert or update or delete on public.slfa_module_access
for each row execute function private.capture_slfa_assurance_security_event();
drop trigger if exists assurance_capture_access_invitation on public.slfa_module_invitations;
create trigger assurance_capture_access_invitation after insert or update or delete on public.slfa_module_invitations
for each row execute function private.capture_slfa_assurance_security_event();
drop trigger if exists assurance_capture_access_review on public.slfa_access_reviews;
create trigger assurance_capture_access_review after insert or update on public.slfa_access_reviews
for each row execute function private.capture_slfa_assurance_security_event();
drop trigger if exists assurance_capture_recovery_exercise on public.slfa_recovery_exercises;
create trigger assurance_capture_recovery_exercise after insert on public.slfa_recovery_exercises
for each row execute function private.capture_slfa_assurance_security_event();

comment on table public.slfa_access_reviews is 'Quarterly access recertification snapshots; decisions never auto-change application grants.';
comment on table public.slfa_recovery_exercises is 'Evidence register for backup verification, restore tests and continuity exercises; this table does not report provider backup status automatically.';
comment on table public.slfa_security_events is 'Database-triggered access, assurance and recovery events; authentication-provider failure telemetry is viewed separately in Supabase logs.';
