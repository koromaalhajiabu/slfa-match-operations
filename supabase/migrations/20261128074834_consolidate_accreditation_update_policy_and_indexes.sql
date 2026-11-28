drop policy if exists "officials update own pending accreditation" on public.official_accreditations;
drop policy if exists "admins review accreditation" on public.official_accreditations;
create policy "officials and admins update accreditation"
on public.official_accreditations for update to authenticated
using (
 (official_user_id=(select auth.uid()) and status in ('pending','rejected'))
 or private.has_slfa_role(competition_id,array['super_admin','slfa_admin','competition_admin'])
 or private.is_slfa_developer()
)
with check (
 (official_user_id=(select auth.uid()) and status in ('pending','rejected') and reviewed_by is null and reviewed_at is null)
 or private.has_slfa_role(competition_id,array['super_admin','slfa_admin','competition_admin'])
 or private.is_slfa_developer()
);
create index if not exists official_accreditations_competition_idx on public.official_accreditations(competition_id);
create index if not exists official_accreditations_reviewed_by_idx on public.official_accreditations(reviewed_by);
