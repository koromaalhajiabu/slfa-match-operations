-- Player call-up communications centre
-- Keeps direct contact details separate from the general player profile.
-- Only active National Teams System Administrators and Team Managers can read/write these records.

create table if not exists public.nt_player_contacts (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null unique references public.nt_players(id) on delete restrict,
  player_email text,
  player_phone text,
  whatsapp_phone text,
  preferred_channel text not null default 'phone'
    check (preferred_channel in ('email','whatsapp','sms','phone')),
  club_contact_name text,
  club_email text,
  club_phone text,
  contact_verified boolean not null default false,
  contact_verified_at timestamptz,
  contact_verified_by uuid references auth.users(id) on delete set null,
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint nt_player_contacts_at_least_one_channel
    check (num_nonnulls(player_email, player_phone, whatsapp_phone) > 0),
  constraint nt_player_contacts_verification_consistent
    check (
      (contact_verified = false and contact_verified_at is null and contact_verified_by is null)
      or
      (contact_verified = true and contact_verified_at is not null and contact_verified_by is not null)
    )
);

create table if not exists public.nt_callup_communications (
  id uuid primary key default gen_random_uuid(),
  callup_id uuid not null references public.nt_callups(id) on delete restrict,
  player_id uuid not null references public.nt_players(id) on delete restrict,
  recipient_type text not null check (recipient_type in ('player','club')),
  channel text not null check (channel in ('email','whatsapp','sms','phone','letter')),
  attempt_status text not null default 'initiated'
    check (attempt_status in ('initiated','sent_confirmed','delivery_confirmed','no_answer','failed','follow_up_required','completed')),
  recipient_name text,
  recipient_address text not null,
  message_subject text,
  message_body text not null,
  outcome_note text,
  recorded_by uuid not null references auth.users(id) on delete restrict,
  attempted_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  outcome_updated_at timestamptz
);

create index if not exists nt_player_contacts_player_idx
  on public.nt_player_contacts(player_id);
create index if not exists nt_callup_communications_callup_time_idx
  on public.nt_callup_communications(callup_id, attempted_at desc);
create index if not exists nt_callup_communications_player_time_idx
  on public.nt_callup_communications(player_id, attempted_at desc);
create index if not exists nt_callup_communications_status_idx
  on public.nt_callup_communications(attempt_status, attempted_at desc);

alter table public.nt_player_contacts enable row level security;
alter table public.nt_callup_communications enable row level security;

revoke all on public.nt_player_contacts, public.nt_callup_communications from public, anon, authenticated;
grant select, insert, update on public.nt_player_contacts to authenticated;
grant select, insert, update on public.nt_callup_communications to authenticated;

drop policy if exists nt_player_contacts_manager_read on public.nt_player_contacts;
create policy nt_player_contacts_manager_read
on public.nt_player_contacts for select to authenticated
using (
  public.has_active_slfa_module_role('NATIONAL_TEAMS', array['NT_SYSTEM_ADMIN','NT_TEAM_MANAGER'])
);

drop policy if exists nt_player_contacts_manager_insert on public.nt_player_contacts;
create policy nt_player_contacts_manager_insert
on public.nt_player_contacts for insert to authenticated
with check (
  public.has_active_slfa_module_role('NATIONAL_TEAMS', array['NT_SYSTEM_ADMIN','NT_TEAM_MANAGER'])
  and created_by = (select auth.uid())
  and updated_by = (select auth.uid())
  and (not contact_verified or contact_verified_by = (select auth.uid()))
);

drop policy if exists nt_player_contacts_manager_update on public.nt_player_contacts;
create policy nt_player_contacts_manager_update
on public.nt_player_contacts for update to authenticated
using (
  public.has_active_slfa_module_role('NATIONAL_TEAMS', array['NT_SYSTEM_ADMIN','NT_TEAM_MANAGER'])
)
with check (
  public.has_active_slfa_module_role('NATIONAL_TEAMS', array['NT_SYSTEM_ADMIN','NT_TEAM_MANAGER'])
  and updated_by = (select auth.uid())
  and (not contact_verified or contact_verified_by = (select auth.uid()))
);

drop policy if exists nt_callup_communications_manager_read on public.nt_callup_communications;
create policy nt_callup_communications_manager_read
on public.nt_callup_communications for select to authenticated
using (
  public.has_active_slfa_module_role('NATIONAL_TEAMS', array['NT_SYSTEM_ADMIN','NT_TEAM_MANAGER'])
);

drop policy if exists nt_callup_communications_manager_insert on public.nt_callup_communications;
create policy nt_callup_communications_manager_insert
on public.nt_callup_communications for insert to authenticated
with check (
  public.has_active_slfa_module_role('NATIONAL_TEAMS', array['NT_SYSTEM_ADMIN','NT_TEAM_MANAGER'])
  and recorded_by = (select auth.uid())
  and attempt_status = 'initiated'
);

drop policy if exists nt_callup_communications_manager_update on public.nt_callup_communications;
create policy nt_callup_communications_manager_update
on public.nt_callup_communications for update to authenticated
using (
  public.has_active_slfa_module_role('NATIONAL_TEAMS', array['NT_SYSTEM_ADMIN','NT_TEAM_MANAGER'])
  and recorded_by = (select auth.uid())
  and attempt_status = 'initiated'
)
with check (
  public.has_active_slfa_module_role('NATIONAL_TEAMS', array['NT_SYSTEM_ADMIN','NT_TEAM_MANAGER'])
  and recorded_by = (select auth.uid())
  and updated_by = (select auth.uid())
  and attempt_status in ('sent_confirmed','delivery_confirmed','no_answer','failed','follow_up_required','completed')
);

create or replace function private.guard_nt_callup_communication_outcome()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if row(
      new.id,new.callup_id,new.player_id,new.recipient_type,new.channel,
      new.recipient_name,new.recipient_address,new.message_subject,new.message_body,
      new.recorded_by,new.attempted_at
    ) is distinct from row(
      old.id,old.callup_id,old.player_id,old.recipient_type,old.channel,
      old.recipient_name,old.recipient_address,old.message_subject,old.message_body,
      old.recorded_by,old.attempted_at
    ) then
    raise exception 'Communication attempt details are immutable';
  end if;

  if old.attempt_status <> 'initiated'
     or new.attempt_status not in ('sent_confirmed','delivery_confirmed','no_answer','failed','follow_up_required','completed')
     or new.updated_by is distinct from auth.uid()
     or new.outcome_updated_at is null then
    raise exception 'Only the original officer may record an outcome once for an initiated communication attempt';
  end if;

  return new;
end;
$$;
revoke all on function private.guard_nt_callup_communication_outcome() from public, anon, authenticated;

drop trigger if exists guard_nt_callup_communication_outcome on public.nt_callup_communications;
create trigger guard_nt_callup_communication_outcome
before update on public.nt_callup_communications
for each row execute function private.guard_nt_callup_communication_outcome();

comment on table public.nt_player_contacts is
  'Restricted player and current-club contact directory for formal National Teams call-ups. Contact data is separate from general player records.';
comment on table public.nt_callup_communications is
  'Append-once communication attempt records for player/club call-ups. initiated means a contact app/composer was opened; it does not prove delivery.';
