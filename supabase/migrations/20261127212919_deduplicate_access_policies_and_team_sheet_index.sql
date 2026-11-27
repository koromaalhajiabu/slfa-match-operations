drop policy if exists "members read own memberships" on public.user_memberships;
drop policy if exists "super admins read all memberships" on public.user_memberships;

create policy "members and super admins read memberships"
on public.user_memberships
for select to authenticated
using (
  user_id = (select auth.uid())
  or private.has_slfa_role(null::uuid, array['super_admin']::text[])
);

create index if not exists access_requests_reviewed_by_idx
  on public.access_requests(reviewed_by);

drop index if exists public.team_sheet_players_sheet_player_uq;
