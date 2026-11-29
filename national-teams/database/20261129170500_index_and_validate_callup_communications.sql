-- Supporting indexes for restricted player call-up contact and communication tables.
create index if not exists nt_player_contacts_verified_by_idx
  on public.nt_player_contacts(contact_verified_by);
create index if not exists nt_player_contacts_created_by_idx
  on public.nt_player_contacts(created_by);
create index if not exists nt_player_contacts_updated_by_idx
  on public.nt_player_contacts(updated_by);
create index if not exists nt_callup_communications_recorded_by_idx
  on public.nt_callup_communications(recorded_by);
create index if not exists nt_callup_communications_updated_by_idx
  on public.nt_callup_communications(updated_by);

create or replace function private.validate_nt_callup_communication_insert()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.nt_callups c
    where c.id = new.callup_id and c.player_id = new.player_id
  ) then
    raise exception 'Communication record must reference the same player as the call-up';
  end if;
  return new;
end;
$$;
revoke all on function private.validate_nt_callup_communication_insert() from public, anon, authenticated;
drop trigger if exists validate_nt_callup_communication_insert on public.nt_callup_communications;
create trigger validate_nt_callup_communication_insert
before insert on public.nt_callup_communications
for each row execute function private.validate_nt_callup_communication_insert();