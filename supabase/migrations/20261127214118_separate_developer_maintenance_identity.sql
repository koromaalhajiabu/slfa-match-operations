-- Keep platform maintenance identity separate from SLFA operational administration.
-- The developer role is provisioned directly by the Supabase project owner, never by an in-app SLFA Super Admin.

alter table public.user_memberships
  drop constraint if exists user_memberships_role_check;

alter table public.user_memberships
  add constraint user_memberships_role_check
  check (role = any (array[
    'super_admin',
    'slfa_admin',
    'competition_admin',
    'club_manager',
    'referee',
    'match_commissioner',
    'read_only_auditor',
    'developer'
  ]::text[]));

alter table public.user_memberships
  drop constraint if exists user_memberships_role_scope_check;

alter table public.user_memberships
  add constraint user_memberships_role_scope_check
  check (
    ((role <> 'competition_admin') or (competition_id is not null))
    and ((role <> 'club_manager') or (club_id is not null))
    and ((role <> all (array['super_admin','slfa_admin']::text[]))
         or (competition_id is null and club_id is null))
    and ((role <> 'developer')
         or (competition_id is null and club_id is null))
  );

drop policy if exists "super admins insert memberships" on public.user_memberships;
create policy "super admins insert memberships"
on public.user_memberships
for insert
to authenticated
with check (
  private.has_slfa_role(null::uuid, array['super_admin']::text[])
  and role <> 'developer'
  and ((role <> 'competition_admin') or competition_id is not null)
  and ((role <> 'club_manager') or club_id is not null)
  and ((role <> all (array['super_admin','slfa_admin']::text[]))
       or (competition_id is null and club_id is null))
);

drop policy if exists "super admins update memberships" on public.user_memberships;
create policy "super admins update memberships"
on public.user_memberships
for update
to authenticated
using (
  private.has_slfa_role(null::uuid, array['super_admin']::text[])
)
with check (
  private.has_slfa_role(null::uuid, array['super_admin']::text[])
  and role <> 'developer'
  and ((role <> 'competition_admin') or competition_id is not null)
  and ((role <> 'club_manager') or club_id is not null)
  and ((role <> all (array['super_admin','slfa_admin']::text[]))
       or (competition_id is null and club_id is null))
);

comment on constraint user_memberships_role_check on public.user_memberships
  is 'Includes a separate developer identity; app Super Admin cannot assign it via RLS or the role-assignment RPC.';
