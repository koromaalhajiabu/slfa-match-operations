-- Consolidate developer read access into existing SELECT policies and enforce
-- global operating state on private evidence file operations.

do $merge$
declare p record;
begin
  for p in
    select tablename,policyname,qual
    from pg_policies
    where schemaname='public'
      and cmd='SELECT'
      and policyname<>'developer may inspect all operations'
      and tablename in (
        'access_requests','audit_logs','clubs','competitions','match_commissioner_reports',
        'match_incidents','match_officials','matches','player_suspensions','players',
        'referee_reports','report_attachments','report_reviews','team_sheet_players',
        'team_sheets','user_memberships','venues'
      )
  loop
    execute format(
      'alter policy %I on public.%I using ((%s) or private.is_slfa_developer())',
      p.policyname,p.tablename,coalesce(p.qual,'true')
    );
  end loop;
end
$merge$;

do $remove$
declare t text;
begin
  foreach t in array array[
    'access_requests','audit_logs','clubs','competitions','match_commissioner_reports',
    'match_incidents','match_officials','matches','player_suspensions','players',
    'referee_reports','report_attachments','report_reviews','team_sheet_players',
    'team_sheets','user_memberships','venues'
  ] loop
    execute format('drop policy if exists %I on public.%I','developer may inspect all operations',t);
  end loop;
end
$remove$;

-- Frozen mode remains read-only. Suspended mode hides private match evidence.
drop policy if exists "authorised match users read report files" on storage.objects;
create policy "authorised match users read report files"
on storage.objects for select to authenticated
using (
  bucket_id='slfa-match-reports'
  and exists(select 1 from public.system_controls sc
    where sc.id=1 and (sc.operating_state<>'suspended' or private.is_slfa_developer()))
  and exists(
    select 1 from public.matches x
    where x.id::text=(storage.foldername(objects.name))[2]
      and x.competition_id::text=(storage.foldername(objects.name))[1]
      and (
        private.has_slfa_role(x.competition_id,array['super_admin','slfa_admin','competition_admin','read_only_auditor']::text[])
        or x.referee_user_id=(select auth.uid())
        or x.commissioner_user_id=(select auth.uid())
        or ((storage.foldername(objects.name))[4]='team_sheet' and exists(
          select 1 from public.user_memberships m
          where m.user_id=(select auth.uid()) and m.is_active and m.role='club_manager'
            and m.club_id::text=(storage.foldername(objects.name))[3]
            and (m.competition_id=x.competition_id or m.competition_id is null)
        ))
      )
  )
);

drop policy if exists "authorised match officials upload report files" on storage.objects;
create policy "authorised match officials upload report files"
on storage.objects for insert to authenticated
with check (
  bucket_id='slfa-match-reports'
  and exists(select 1 from public.system_controls sc where sc.id=1 and sc.operating_state='active')
  and exists(
    select 1 from public.matches x
    where x.id::text=(storage.foldername(objects.name))[2]
      and x.competition_id::text=(storage.foldername(objects.name))[1]
      and (
        private.has_slfa_role(x.competition_id,array['super_admin','slfa_admin','competition_admin']::text[])
        or x.referee_user_id=(select auth.uid())
        or x.commissioner_user_id=(select auth.uid())
        or ((storage.foldername(objects.name))[4]='team_sheet' and exists(
          select 1 from public.team_sheets ts join public.user_memberships m on m.club_id=ts.club_id
          where ts.match_id=x.id
            and ts.status in ('submitted','returned_for_correction')
            and ts.club_id::text=(storage.foldername(objects.name))[3]
            and m.user_id=(select auth.uid()) and m.is_active
            and m.role='club_manager'
            and (m.competition_id=x.competition_id or m.competition_id is null)
        ))
      )
  )
);

drop policy if exists "authorised match officials update report files" on storage.objects;
create policy "authorised match officials update report files"
on storage.objects for update to authenticated
using (
  bucket_id='slfa-match-reports'
  and exists(select 1 from public.system_controls sc where sc.id=1 and sc.operating_state='active')
  and exists(
    select 1 from public.matches x
    where x.id::text=(storage.foldername(objects.name))[2]
      and x.competition_id::text=(storage.foldername(objects.name))[1]
      and (private.has_slfa_role(x.competition_id,array['super_admin','slfa_admin','competition_admin']::text[])
        or x.referee_user_id=(select auth.uid()) or x.commissioner_user_id=(select auth.uid()))
  )
)
with check (
  bucket_id='slfa-match-reports'
  and exists(select 1 from public.system_controls sc where sc.id=1 and sc.operating_state='active')
  and exists(
    select 1 from public.matches x
    where x.id::text=(storage.foldername(objects.name))[2]
      and x.competition_id::text=(storage.foldername(objects.name))[1]
      and (private.has_slfa_role(x.competition_id,array['super_admin','slfa_admin','competition_admin']::text[])
        or x.referee_user_id=(select auth.uid()) or x.commissioner_user_id=(select auth.uid()))
  )
);

drop policy if exists "admins delete report files" on storage.objects;
create policy "admins delete report files"
on storage.objects for delete to authenticated
using (
  bucket_id='slfa-match-reports'
  and exists(select 1 from public.system_controls sc where sc.id=1 and sc.operating_state='active')
  and exists(
    select 1 from public.matches x
    where x.id::text=(storage.foldername(objects.name))[2]
      and x.competition_id::text=(storage.foldername(objects.name))[1]
      and private.has_slfa_role(x.competition_id,array['super_admin','slfa_admin','competition_admin']::text[])
  )
);

notify pgrst,'reload schema';
