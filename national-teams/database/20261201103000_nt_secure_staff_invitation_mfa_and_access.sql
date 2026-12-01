alter table public.slfa_module_invitations
  add column if not exists token_hash text,
  add column if not exists expires_at timestamptz,
  add column if not exists accepted_user_id uuid references auth.users(id) on delete set null,
  add column if not exists revoked_at timestamptz,
  add column if not exists revoked_by uuid references auth.users(id) on delete set null,
  add column if not exists last_sent_at timestamptz;

create unique index if not exists slfa_module_invitations_token_hash_uidx
  on public.slfa_module_invitations(token_hash) where token_hash is not null;
create index if not exists slfa_module_invitations_expiry_idx
  on public.slfa_module_invitations(expires_at) where invitation_status = 'PENDING';

alter table public.user_profiles add column if not exists last_login_at timestamptz;

drop trigger if exists zz_activate_slfa_module_invitation on auth.users;
revoke all on function public.activate_slfa_module_invitation() from public, anon, authenticated;
drop function if exists public.activate_slfa_module_invitation();

create table if not exists public.nt_auth_login_failures (
  id uuid primary key default gen_random_uuid(),
  email_hash text not null,
  failure_code text not null check (failure_code in ('invalid_credentials','email_not_confirmed','rate_limited','other')),
  attempted_at timestamptz not null default now()
);
create index if not exists nt_auth_login_failures_email_time_idx
  on public.nt_auth_login_failures(email_hash, attempted_at desc);
create index if not exists nt_auth_login_failures_time_idx
  on public.nt_auth_login_failures(attempted_at desc);
alter table public.nt_auth_login_failures enable row level security;
revoke all on public.nt_auth_login_failures from anon, authenticated;
grant select on public.nt_auth_login_failures to authenticated;
grant all on public.nt_auth_login_failures to service_role;
drop policy if exists nt_auth_login_failures_admin_read on public.nt_auth_login_failures;
create policy nt_auth_login_failures_admin_read
  on public.nt_auth_login_failures for select to authenticated
  using (
    (select public.app_role()) in ('DEVELOPER','SUPER_ADMIN')
    or (select public.has_active_slfa_module_role('NATIONAL_TEAMS', array['NT_SYSTEM_ADMIN']::text[]))
  );

drop policy if exists slfa_module_invitations_nt_admin_read on public.slfa_module_invitations;
create policy slfa_module_invitations_nt_admin_read
  on public.slfa_module_invitations for select to authenticated
  using ((select public.has_active_slfa_module_role('NATIONAL_TEAMS', array['NT_SYSTEM_ADMIN']::text[])));
drop policy if exists slfa_module_invitations_nt_admin_insert on public.slfa_module_invitations;
create policy slfa_module_invitations_nt_admin_insert
  on public.slfa_module_invitations for insert to authenticated
  with check (
    (select public.has_active_slfa_module_role('NATIONAL_TEAMS', array['NT_SYSTEM_ADMIN']::text[]))
    and application_key = 'NATIONAL_TEAMS'
    and invited_by = (select auth.uid())
    and invitation_status = 'PENDING'
    and role_key <> 'NT_SYSTEM_ADMIN'
  );

drop policy if exists slfa_module_access_read_nt_admin on public.slfa_module_access;
create policy slfa_module_access_read_nt_admin
  on public.slfa_module_access for select to authenticated
  using ((select public.has_active_slfa_module_role('NATIONAL_TEAMS', array['NT_SYSTEM_ADMIN']::text[])));

drop policy if exists user_profiles_read_nt_admin on public.user_profiles;
create policy user_profiles_read_nt_admin
  on public.user_profiles for select to authenticated
  using ((select public.has_active_slfa_module_role('NATIONAL_TEAMS', array['NT_SYSTEM_ADMIN']::text[])));

create or replace function private.guard_nt_profile_privilege_updates()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if (select auth.uid()) = old.id
     and (
       new.id is distinct from old.id
       or new.email is distinct from old.email
       or new.system_role is distinct from old.system_role
       or new.status is distinct from old.status
       or new.last_login_at is distinct from old.last_login_at
     ) then
    raise exception 'Protected account fields can only be changed by the platform access service.';
  end if;
  return new;
end;
$function$;

drop trigger if exists guard_nt_profile_privilege_updates on public.user_profiles;
create trigger guard_nt_profile_privilege_updates
  before update on public.user_profiles
  for each row execute function private.guard_nt_profile_privilege_updates();

create or replace function public.has_active_slfa_module_role(p_application_key text, p_roles text[])
returns boolean
language sql
stable
set search_path = ''
as $function$
  select exists (
    select 1
    from public.slfa_module_access a
    join public.user_profiles u on u.id = a.user_id
    where a.user_id = (select auth.uid())
      and u.status = 'Active'
      and a.application_key = p_application_key
      and a.access_status = 'ACTIVE'
      and a.role_key = any(p_roles)
      and (
        a.role_key not in ('NT_SYSTEM_ADMIN','NT_MEDICAL_OFFICER','NT_SAFEGUARDING_LEAD')
        or coalesce((select auth.jwt()->>'aal'),'aal1') = 'aal2'
      )
  );
$function$;

create or replace function public.nt_accept_staff_invitation(
  p_token_hash text,
  p_user_id uuid,
  p_verified_email text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_inv public.slfa_module_invitations%rowtype;
  v_access public.slfa_module_access%rowtype;
  v_email text := lower(btrim(coalesce(p_verified_email,'')));
begin
  if p_token_hash is null or length(p_token_hash) <> 64 or p_user_id is null or v_email = '' then
    raise exception using errcode='22023', message='A valid invitation token and verified user identity are required.';
  end if;

  select * into v_inv
  from public.slfa_module_invitations i
  where i.token_hash = p_token_hash
    and i.application_key = 'NATIONAL_TEAMS'
    and i.invitation_status = 'PENDING'
    and i.expires_at > now()
  for update;

  if not found then
    raise exception using errcode='P0001', message='This invitation is invalid, expired, already used, or cancelled. Ask an administrator to resend it.';
  end if;

  if lower(btrim(v_inv.email)) <> v_email then
    raise exception using errcode='42501', message='The signed-in email address does not match the invited email address.';
  end if;

  if exists (
    select 1 from public.user_profiles u
    where u.id = p_user_id and u.system_role in ('DEVELOPER','SUPER_ADMIN')
  ) then
    raise exception using errcode='42501', message='Protected platform accounts cannot accept staff invitations.';
  end if;

  select * into v_access
  from public.slfa_module_access a
  where a.user_id = p_user_id
  for update;

  if found and v_access.role_key <> v_inv.role_key then
    raise exception using errcode='23505', message='This account already has a different National Teams role. An administrator must review the account.';
  end if;

  update public.user_profiles
  set email = v_email,
      full_name = v_inv.full_name,
      status = 'Active',
      updated_at = now()
  where id = p_user_id;

  if not found then
    insert into public.user_profiles(id,email,full_name,status,system_role)
    values(p_user_id,v_email,v_inv.full_name,'Active','NONE');
  end if;

  if v_access.id is null then
    insert into public.slfa_module_access(user_id,application_key,role_key,access_status,assigned_by)
    values(p_user_id,'NATIONAL_TEAMS',v_inv.role_key,'ACTIVE',v_inv.invited_by);
  else
    update public.slfa_module_access
    set access_status='ACTIVE', assigned_by=v_inv.invited_by, updated_at=now()
    where id=v_access.id;
  end if;

  update public.slfa_module_invitations
  set invitation_status='ACCEPTED',
      accepted_at=now(),
      accepted_user_id=p_user_id,
      token_hash=null,
      expires_at=null
  where id=v_inv.id;

  return jsonb_build_object('ok',true,'application_key','NATIONAL_TEAMS','role_key',v_inv.role_key);
end;
$function$;

revoke all on function public.nt_accept_staff_invitation(text,uuid,text) from public, anon, authenticated;
grant execute on function public.nt_accept_staff_invitation(text,uuid,text) to service_role;

comment on table public.nt_auth_login_failures is
  'Privacy-minimised failed sign-in telemetry. Email addresses are stored only as service-keyed HMAC-SHA-256 identifiers; access is restricted to National Teams administrators.';
comment on column public.slfa_module_invitations.token_hash is 'SHA-256 hash of a single-use invitation token. Raw tokens are sent only to the invited mailbox.';
comment on column public.slfa_module_invitations.expires_at is 'Invitation expiry timestamp; invitations expire seven days after the most recent successful send.';
