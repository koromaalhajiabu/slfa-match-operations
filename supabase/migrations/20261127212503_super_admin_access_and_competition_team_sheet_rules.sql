-- SLFA Match Operations: controlled access administration and competition-specific team-sheet rules.

alter table public.competitions
  add column if not exists max_named_substitutes integer not null default 12,
  add column if not exists max_substitutions integer not null default 5,
  add column if not exists substitution_opportunities integer not null default 3,
  add column if not exists allow_extra_time_substitute boolean not null default false,
  add column if not exists allow_return_substitutions boolean not null default false;

alter table public.competitions
  drop constraint if exists competitions_max_named_substitutes_check,
  add constraint competitions_max_named_substitutes_check check (max_named_substitutes between 3 and 15),
  drop constraint if exists competitions_max_substitutions_check,
  add constraint competitions_max_substitutions_check check (max_substitutions between 0 and 5),
  drop constraint if exists competitions_substitution_opportunities_check,
  add constraint competitions_substitution_opportunities_check check (substitution_opportunities between 0 and 5);

alter table public.user_memberships
  add constraint user_memberships_unique_scope
    unique nulls not distinct (user_id, role, competition_id, club_id),
  add constraint user_memberships_role_scope_check
    check (
      (role <> 'competition_admin' or competition_id is not null)
      and (role <> 'club_manager' or club_id is not null)
      and (role not in ('super_admin','slfa_admin') or (competition_id is null and club_id is null))
    );

create table public.access_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  email text not null,
  display_name text,
  status text not null default 'pending'
    check (status in ('pending','approved','rejected')),
  requested_at timestamptz not null default now(),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  assigned_role text,
  admin_notes text
);

create index access_requests_status_requested_idx
  on public.access_requests(status, requested_at desc);

alter table public.access_requests enable row level security;
revoke all on table public.access_requests from anon, authenticated;
grant select on table public.access_requests to authenticated;
grant update (status, reviewed_by, reviewed_at, assigned_role, admin_notes)
  on table public.access_requests to authenticated;

create policy "users and super admins read access requests"
  on public.access_requests for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.has_slfa_role(null::uuid, array['super_admin']::text[])
  );

create policy "super admins update access requests"
  on public.access_requests for update to authenticated
  using (private.has_slfa_role(null::uuid, array['super_admin']::text[]))
  with check (private.has_slfa_role(null::uuid, array['super_admin']::text[]));

create or replace function private.create_access_request_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  if new.email is not null then
    insert into public.access_requests(user_id, email, display_name)
    values (
      new.id,
      lower(new.email),
      nullif(coalesce(new.raw_user_meta_data ->> 'display_name',
                      new.raw_user_meta_data ->> 'full_name',
                      ''), '')
    )
    on conflict (user_id) do update
      set email = excluded.email;
  end if;
  return new;
end;
$function$;

revoke execute on function private.create_access_request_for_new_user() from public, anon, authenticated;
create trigger create_slfa_access_request_after_signup
  after insert on auth.users
  for each row execute function private.create_access_request_for_new_user();

insert into public.access_requests(user_id, email)
select id, lower(email)
from auth.users
where email is not null
on conflict (user_id) do nothing;

create policy "super admins read all memberships"
  on public.user_memberships for select to authenticated
  using (private.has_slfa_role(null::uuid, array['super_admin']::text[]));

create policy "super admins insert memberships"
  on public.user_memberships for insert to authenticated
  with check (
    private.has_slfa_role(null::uuid, array['super_admin']::text[])
    and (role <> 'competition_admin' or competition_id is not null)
    and (role <> 'club_manager' or club_id is not null)
    and (role not in ('super_admin','slfa_admin') or (competition_id is null and club_id is null))
  );

create policy "super admins update memberships"
  on public.user_memberships for update to authenticated
  using (private.has_slfa_role(null::uuid, array['super_admin']::text[]))
  with check (
    private.has_slfa_role(null::uuid, array['super_admin']::text[])
    and (role <> 'competition_admin' or competition_id is not null)
    and (role <> 'club_manager' or club_id is not null)
    and (role not in ('super_admin','slfa_admin') or (competition_id is null and club_id is null))
  );

revoke delete, truncate, references, trigger
  on table public.user_memberships from anon, authenticated;

create or replace function private.protect_last_slfa_super_admin()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  remaining_admins integer;
begin
  perform pg_advisory_xact_lock(731240991::bigint);

  if tg_op in ('UPDATE','DELETE')
     and old.role = 'super_admin'
     and old.is_active
     and old.competition_id is null
     and (
       tg_op = 'DELETE'
       or new.role is distinct from 'super_admin'
       or not new.is_active
       or new.competition_id is not null
     ) then
    select count(*) into remaining_admins
    from public.user_memberships m
    where m.id <> old.id
      and m.role = 'super_admin'
      and m.is_active = true
      and m.competition_id is null;

    if remaining_admins < 1 then
      raise exception 'The final active Super Admin cannot be disabled, demoted, or deleted. Assign another Super Admin first.';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$function$;

revoke execute on function private.protect_last_slfa_super_admin() from public, anon, authenticated;
create trigger protect_last_slfa_super_admin
  before insert or update or delete on public.user_memberships
  for each row execute function private.protect_last_slfa_super_admin();

create trigger audit_user_memberships
  after insert or update or delete on public.user_memberships
  for each row execute function public.audit_match_operations();

create trigger audit_access_requests
  after update on public.access_requests
  for each row execute function public.audit_match_operations();

create or replace function public.assign_slfa_membership(
  p_user_id uuid,
  p_role text,
  p_display_name text default null,
  p_competition_id uuid default null,
  p_club_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = public, pg_temp
as $function$
declare
  v_membership_id uuid;
  v_club_competition_id uuid;
begin
  if auth.uid() is null
     or not private.has_slfa_role(null::uuid, array['super_admin']::text[]) then
    raise exception 'Only an active SLFA Super Admin can assign operational roles.';
  end if;

  if p_role not in (
    'super_admin','slfa_admin','competition_admin','club_manager',
    'referee','match_commissioner','read_only_auditor'
  ) then
    raise exception 'The requested role is not permitted.';
  end if;

  if not exists (select 1 from public.access_requests ar where ar.user_id = p_user_id) then
    raise exception 'No registered account request was found for this user.';
  end if;

  if p_club_id is not null then
    select c.competition_id into v_club_competition_id
    from public.clubs c where c.id = p_club_id;

    if v_club_competition_id is null then
      raise exception 'The selected club does not exist.';
    end if;

    if p_competition_id is null then
      p_competition_id := v_club_competition_id;
    elsif p_competition_id <> v_club_competition_id then
      raise exception 'The selected club does not belong to the selected competition.';
    end if;
  end if;

  if p_competition_id is not null
     and not exists (select 1 from public.competitions c where c.id = p_competition_id) then
    raise exception 'The selected competition does not exist.';
  end if;

  if p_role = 'competition_admin' and p_competition_id is null then
    raise exception 'A Competition Administrator must be assigned to a competition.';
  end if;

  if p_role = 'club_manager' and p_club_id is null then
    raise exception 'A Club Manager must be assigned to a club.';
  end if;

  if p_role in ('super_admin','slfa_admin')
     and (p_competition_id is not null or p_club_id is not null) then
    raise exception 'This administrative role must be global, not competition- or club-scoped.';
  end if;

  insert into public.user_memberships(
    user_id, role, display_name, is_active, competition_id, club_id
  )
  values (
    p_user_id, p_role, nullif(trim(coalesce(p_display_name,'')), ''),
    true, p_competition_id, p_club_id
  )
  on conflict on constraint user_memberships_unique_scope
  do update set
    display_name = excluded.display_name,
    is_active = true
  returning id into v_membership_id;

  update public.access_requests
  set status = 'approved',
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      assigned_role = p_role
  where user_id = p_user_id;

  return v_membership_id;
end;
$function$;

revoke all on function public.assign_slfa_membership(uuid,text,text,uuid,uuid) from public, anon;
grant execute on function public.assign_slfa_membership(uuid,text,text,uuid,uuid) to authenticated;

create or replace function public.disable_slfa_membership(p_membership_id uuid)
returns boolean
language plpgsql
security invoker
set search_path = public, pg_temp
as $function$
declare
  v_user_id uuid;
begin
  if auth.uid() is null
     or not private.has_slfa_role(null::uuid, array['super_admin']::text[]) then
    raise exception 'Only an active SLFA Super Admin can disable operational roles.';
  end if;

  update public.user_memberships
  set is_active = false
  where id = p_membership_id
    and is_active = true
  returning user_id into v_user_id;

  if v_user_id is null then
    raise exception 'The active membership was not found.';
  end if;

  if not exists (
    select 1 from public.user_memberships m
    where m.user_id = v_user_id and m.is_active = true
  ) then
    update public.access_requests
    set status = 'pending',
        reviewed_by = auth.uid(),
        reviewed_at = now(),
        assigned_role = null
    where user_id = v_user_id;
  end if;

  return true;
end;
$function$;

revoke all on function public.disable_slfa_membership(uuid) from public, anon;
grant execute on function public.disable_slfa_membership(uuid) to authenticated;

create unique index if not exists team_sheet_players_sheet_player_uq
  on public.team_sheet_players(team_sheet_id, player_id);

create or replace function private.validate_submitted_team_sheet()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $function$
declare
  starters integer;
  substitutes integer;
  max_named integer;
begin
  if new.status in ('submitted','locked','approved') then
    select
      count(*) filter (where selection_type = 'starting_xi'),
      count(*) filter (where selection_type = 'substitute')
    into starters, substitutes
    from public.team_sheet_players
    where team_sheet_id = new.id;

    select c.max_named_substitutes into max_named
    from public.matches m
    join public.competitions c on c.id = m.competition_id
    where m.id = new.match_id;

    if starters < 7 or starters > 11 then
      raise exception 'A submitted team sheet must contain between 7 and 11 starting players.';
    end if;
    if substitutes > coalesce(max_named, 12) then
      raise exception 'The number of named substitutes exceeds the competition limit (%).', coalesce(max_named, 12);
    end if;
  end if;
  return new;
end;
$function$;
