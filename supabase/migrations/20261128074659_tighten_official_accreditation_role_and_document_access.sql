drop policy if exists "officials submit own accreditation" on public.official_accreditations;
create policy "officials submit own accreditation"
on public.official_accreditations for insert to authenticated
with check (
 official_user_id=(select auth.uid())
 and exists (
  select 1 from public.user_memberships m
  where m.user_id=(select auth.uid()) and m.is_active=true
    and (
      (m.role='referee' and official_accreditations.official_role in ('referee','assistant_referee','fourth_official'))
      or (m.role='match_commissioner' and official_accreditations.official_role='match_commissioner')
    )
    and (m.competition_id is null or m.competition_id=official_accreditations.competition_id)
 )
 and status='pending' and reviewed_by is null and reviewed_at is null
);
drop policy if exists "officials and admins read accreditation documents" on storage.objects;
create policy "officials and admins read accreditation documents"
on storage.objects for select to authenticated
using (
 bucket_id='slfa-official-documents'
 and (
  (storage.foldername(name))[1]=(select auth.uid())::text
  or private.is_slfa_developer()
  or exists (
   select 1 from public.official_accreditations a
   where a.document_path=name
    and private.has_slfa_role(a.competition_id,array['super_admin','slfa_admin','competition_admin','read_only_auditor'])
  )
 )
);
