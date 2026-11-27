-- SLFA Match Operations: Matchday Compliance and Evidence Control.
-- Applied to production as migration 20261127215715.

alter table public.competitions
  add column if not exists team_sheet_deadline_minutes integer not null default 60,
  add column if not exists referee_report_deadline_hours integer not null default 24,
  add column if not exists commissioner_report_deadline_hours integer not null default 24;

alter table public.competitions
  drop constraint if exists competitions_team_sheet_deadline_minutes_check,
  add constraint competitions_team_sheet_deadline_minutes_check check (team_sheet_deadline_minutes between 0 and 10080),
  drop constraint if exists competitions_referee_report_deadline_hours_check,
  add constraint competitions_referee_report_deadline_hours_check check (referee_report_deadline_hours between 1 and 720),
  drop constraint if exists competitions_commissioner_report_deadline_hours_check,
  add constraint competitions_commissioner_report_deadline_hours_check check (commissioner_report_deadline_hours between 1 and 720);

alter table public.team_sheets
  add column if not exists is_late boolean not null default false,
  add column if not exists late_reason text,
  add column if not exists amendment_reason text;
alter table public.referee_reports
  add column if not exists is_late boolean not null default false,
  add column if not exists late_reason text;
alter table public.match_commissioner_reports
  add column if not exists is_late boolean not null default false,
  add column if not exists late_reason text;

alter table public.team_sheets
  drop constraint if exists team_sheets_late_reason_length_check,
  add constraint team_sheets_late_reason_length_check check (late_reason is null or char_length(late_reason) <= 1000),
  drop constraint if exists team_sheets_amendment_reason_length_check,
  add constraint team_sheets_amendment_reason_length_check check (amendment_reason is null or char_length(amendment_reason) <= 1000),
  drop constraint if exists team_sheets_status_check,
  add constraint team_sheets_status_check check (status in ('draft','submitted','locked','returned_for_correction','approved','referred','rejected'));

alter table public.referee_reports
  drop constraint if exists referee_reports_late_reason_length_check,
  add constraint referee_reports_late_reason_length_check check (late_reason is null or char_length(late_reason) <= 1000),
  drop constraint if exists referee_reports_status_check,
  add constraint referee_reports_status_check check (status in ('draft','submitted','reviewed','returned','referred','rejected'));

alter table public.match_commissioner_reports
  drop constraint if exists match_commissioner_reports_late_reason_length_check,
  add constraint match_commissioner_reports_late_reason_length_check check (late_reason is null or char_length(late_reason) <= 1000),
  drop constraint if exists match_commissioner_reports_status_check,
  add constraint match_commissioner_reports_status_check check (status in ('draft','submitted','reviewed','returned','referred','rejected'));

create table if not exists public.player_suspensions (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  competition_id uuid not null references public.competitions(id) on delete cascade,
  starts_on date not null,
  ends_on date,
  reason text not null check (char_length(trim(reason)) between 3 and 2000),
  status text not null default 'active' check (status in ('active','lifted','served')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on)
);

create index if not exists player_suspensions_player_dates_idx
  on public.player_suspensions(player_id,starts_on,ends_on) where status='active';
create index if not exists team_sheets_match_club_status_idx on public.team_sheets(match_id,club_id,status);
create index if not exists referee_reports_match_status_idx on public.referee_reports(match_id,status);
create index if not exists commissioner_reports_match_status_idx on public.match_commissioner_reports(match_id,status);

alter table public.player_suspensions enable row level security;
revoke all on table public.player_suspensions from anon,authenticated;
grant select,insert,update on public.player_suspensions to authenticated;
grant select,insert,update,delete on public.player_suspensions to service_role;

drop policy if exists "permitted users read player suspensions" on public.player_suspensions;
create policy "permitted users read player suspensions" on public.player_suspensions
for select to authenticated using (
  private.has_slfa_role(competition_id,array['super_admin','slfa_admin','competition_admin','referee','match_commissioner','read_only_auditor']::text[])
  or exists (
    select 1 from public.players p
    join public.user_memberships m on m.club_id=p.club_id
    where p.id=player_suspensions.player_id
      and m.user_id=(select auth.uid()) and m.is_active
      and m.role='club_manager'
      and (m.competition_id=player_suspensions.competition_id or m.competition_id is null)
  )
);

drop policy if exists "admins create player suspensions" on public.player_suspensions;
create policy "admins create player suspensions" on public.player_suspensions
for insert to authenticated with check (
  created_by=(select auth.uid())
  and private.has_slfa_role(competition_id,array['super_admin','slfa_admin','competition_admin']::text[])
);
drop policy if exists "admins update player suspensions" on public.player_suspensions;
create policy "admins update player suspensions" on public.player_suspensions
for update to authenticated
using (private.has_slfa_role(competition_id,array['super_admin','slfa_admin','competition_admin']::text[]))
with check (private.has_slfa_role(competition_id,array['super_admin','slfa_admin','competition_admin']::text[]));

create or replace function private.validate_player_suspension_competition()
returns trigger language plpgsql set search_path=public,pg_temp as $$
declare player_competition_id uuid;
begin
  select c.competition_id into player_competition_id
  from public.players p join public.clubs c on c.id=p.club_id
  where p.id=new.player_id;
  if player_competition_id is null or player_competition_id<>new.competition_id then
    raise exception 'The selected player is not registered to a club in this competition.';
  end if;
  new.updated_at:=now();
  return new;
end $$;

drop trigger if exists validate_player_suspension_competition on public.player_suspensions;
create trigger validate_player_suspension_competition
before insert or update on public.player_suspensions
for each row execute function private.validate_player_suspension_competition();
drop trigger if exists audit_player_suspensions on public.player_suspensions;
create trigger audit_player_suspensions after insert or update or delete
on public.player_suspensions for each row execute function public.audit_match_operations();

create or replace function private.set_matchday_submission_metadata()
returns trigger language plpgsql set search_path=public,pg_temp as $$
declare
  v_kickoff timestamptz;
  v_deadline_minutes integer;
  v_deadline_hours integer;
begin
  if tg_table_name='team_sheets' then
    select m.kickoff_at,c.team_sheet_deadline_minutes into v_kickoff,v_deadline_minutes
    from public.matches m join public.competitions c on c.id=m.competition_id where m.id=new.match_id;
    if new.status in ('submitted','locked','approved','referred','rejected') then
      new.submitted_at:=coalesce(new.submitted_at,now());
      new.is_late:=new.submitted_at>(v_kickoff-make_interval(mins=>coalesce(v_deadline_minutes,60)));
      if new.is_late and nullif(trim(coalesce(new.late_reason,'')),'') is null then
        raise exception 'This team sheet is late. Enter a reason before submitting it.';
      end if;
    end if;
    if new.status in ('locked','approved','rejected') then new.locked_at:=coalesce(new.locked_at,now()); end if;
  elsif tg_table_name='referee_reports' then
    select m.kickoff_at,c.referee_report_deadline_hours into v_kickoff,v_deadline_hours
    from public.matches m join public.competitions c on c.id=m.competition_id where m.id=new.match_id;
    if new.status in ('submitted','reviewed','returned','referred','rejected') then
      new.submitted_at:=coalesce(new.submitted_at,now());
      new.is_late:=new.submitted_at>(v_kickoff+make_interval(hours=>coalesce(v_deadline_hours,24)));
      if new.is_late and nullif(trim(coalesce(new.late_reason,'')),'') is null then
        raise exception 'This referee report is late. Enter a reason before submitting it.';
      end if;
    end if;
  elsif tg_table_name='match_commissioner_reports' then
    select m.kickoff_at,c.commissioner_report_deadline_hours into v_kickoff,v_deadline_hours
    from public.matches m join public.competitions c on c.id=m.competition_id where m.id=new.match_id;
    if new.status in ('submitted','reviewed','returned','referred','rejected') then
      new.submitted_at:=coalesce(new.submitted_at,now());
      new.is_late:=new.submitted_at>(v_kickoff+make_interval(hours=>coalesce(v_deadline_hours,24)));
      if new.is_late and nullif(trim(coalesce(new.late_reason,'')),'') is null then
        raise exception 'This commissioner report is late. Enter a reason before submitting it.';
      end if;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists a_matchday_submission_metadata on public.team_sheets;
create trigger a_matchday_submission_metadata before insert or update on public.team_sheets
for each row execute function private.set_matchday_submission_metadata();
drop trigger if exists a_matchday_submission_metadata on public.referee_reports;
create trigger a_matchday_submission_metadata before insert or update on public.referee_reports
for each row execute function private.set_matchday_submission_metadata();
drop trigger if exists a_matchday_submission_metadata on public.match_commissioner_reports;
create trigger a_matchday_submission_metadata before insert or update on public.match_commissioner_reports
for each row execute function private.set_matchday_submission_metadata();

create or replace function private.validate_submitted_team_sheet()
returns trigger language plpgsql set search_path=public,pg_temp as $$
declare
  starters integer; substitutes integer; max_named integer; match_kickoff timestamptz; competition_key uuid;
begin
  if new.status in ('submitted','locked','approved','referred','rejected') then
    select count(*) filter(where selection_type='starting_xi'),
           count(*) filter(where selection_type='substitute')
    into starters,substitutes from public.team_sheet_players where team_sheet_id=new.id;
    select c.max_named_substitutes,m.kickoff_at,m.competition_id
    into max_named,match_kickoff,competition_key
    from public.matches m join public.competitions c on c.id=m.competition_id where m.id=new.match_id;
    if starters<7 or starters>11 then raise exception 'A submitted team sheet must contain between 7 and 11 starting players.'; end if;
    if starters<11 and nullif(trim(coalesce(new.short_lineup_reason,'')),'') is null then raise exception 'A reason is required when fewer than 11 starting players are listed.'; end if;
    if substitutes>coalesce(max_named,12) then raise exception 'The number of named substitutes exceeds the competition limit (%).',coalesce(max_named,12); end if;
    if new.captain_player_id is null or not exists (
      select 1 from public.team_sheet_players tsp where tsp.team_sheet_id=new.id and tsp.player_id=new.captain_player_id and tsp.selection_type='starting_xi'
    ) then raise exception 'Select the team captain from the starting line-up.'; end if;
    if new.goalkeeper_player_id is null or not exists (
      select 1 from public.team_sheet_players tsp where tsp.team_sheet_id=new.id and tsp.player_id=new.goalkeeper_player_id and tsp.selection_type='starting_xi'
    ) then raise exception 'Select the goalkeeper from the starting line-up.'; end if;
    if exists (
      select 1 from public.team_sheet_players tsp join public.players p on p.id=tsp.player_id
      where tsp.team_sheet_id=new.id and tsp.selection_type in ('starting_xi','substitute')
        and (p.club_id<>new.club_id or p.is_active is not true
          or nullif(trim(coalesce(p.registration_number,'')),'') is null
          or p.shirt_number is null or tsp.shirt_number is distinct from p.shirt_number)
    ) then raise exception 'Every selected player must be active, registered to this club, have a registration number and a valid shirt number.'; end if;
    if exists (
      select tsp.shirt_number from public.team_sheet_players tsp
      where tsp.team_sheet_id=new.id and tsp.selection_type in ('starting_xi','substitute')
      group by tsp.shirt_number having count(*)>1
    ) then raise exception 'Duplicate shirt numbers are not permitted on a team sheet.'; end if;
    if exists (
      select 1 from public.team_sheet_players tsp
      join public.player_suspensions ps on ps.player_id=tsp.player_id
       and ps.competition_id=competition_key and ps.status='active'
      where tsp.team_sheet_id=new.id and tsp.selection_type in ('starting_xi','substitute')
        and ps.starts_on<=timezone('Africa/Freetown',match_kickoff)::date
        and (ps.ends_on is null or ps.ends_on>=timezone('Africa/Freetown',match_kickoff)::date)
    ) then raise exception 'A selected player is suspended for the scheduled match date.'; end if;
  end if;
  return new;
end $$;

create or replace function private.protect_approved_team_sheet()
returns trigger language plpgsql set search_path=public,pg_temp as $$
declare v_competition_id uuid;
begin
  if old.status in ('approved','locked') and
     row(new.match_id,new.club_id,new.submitted_by,new.captain_player_id,new.goalkeeper_player_id,new.submitted_at,new.notes,new.short_lineup_reason,new.status)
       is distinct from
     row(old.match_id,old.club_id,old.submitted_by,old.captain_player_id,old.goalkeeper_player_id,old.submitted_at,old.notes,old.short_lineup_reason,old.status) then
    select competition_id into v_competition_id from public.matches where id=old.match_id;
    if not private.has_slfa_role(v_competition_id,array['super_admin']::text[])
       or nullif(trim(coalesce(new.amendment_reason,'')),'') is null
       or new.amendment_reason is not distinct from old.amendment_reason then
      raise exception 'Approved team sheets are locked. A Super Admin must provide a new amendment reason for a controlled correction.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists protect_approved_team_sheet on public.team_sheets;
create trigger protect_approved_team_sheet before update on public.team_sheets
for each row execute function private.protect_approved_team_sheet();

create or replace function private.protect_locked_team_sheet_players()
returns trigger language plpgsql set search_path=public,pg_temp as $$
declare v_sheet_id uuid; v_status text;
begin
  if tg_op='DELETE' then v_sheet_id:=old.team_sheet_id; else v_sheet_id:=new.team_sheet_id; end if;
  select status into v_status from public.team_sheets where id=v_sheet_id;
  if v_status in ('approved','locked') then raise exception 'Players on an approved team sheet are locked. Return the sheet for correction through the review workflow.'; end if;
  if tg_op='DELETE' then return old; else return new; end if;
end $$;

drop trigger if exists protect_locked_team_sheet_players on public.team_sheet_players;
create trigger protect_locked_team_sheet_players before insert or update or delete on public.team_sheet_players
for each row execute function private.protect_locked_team_sheet_players();

create or replace function private.protect_finalised_match_report()
returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  if old.status in ('reviewed','rejected') then
    raise exception 'This report has been finalised. Create a documented follow-up record rather than overwriting the reviewed evidence.';
  end if;
  return new;
end $$;

drop trigger if exists protect_finalised_referee_report on public.referee_reports;
create trigger protect_finalised_referee_report before update on public.referee_reports
for each row execute function private.protect_finalised_match_report();
drop trigger if exists protect_finalised_commissioner_report on public.match_commissioner_reports;
create trigger protect_finalised_commissioner_report before update on public.match_commissioner_reports
for each row execute function private.protect_finalised_match_report();

create or replace function private.protect_report_review_history()
returns trigger language plpgsql set search_path=public,pg_temp as $$
begin raise exception 'Review history is append-only and cannot be altered or deleted.'; end $$;
drop trigger if exists protect_report_review_history on public.report_reviews;
create trigger protect_report_review_history before update or delete on public.report_reviews
for each row execute function private.protect_report_review_history();

drop policy if exists "members read attachments" on public.report_attachments;
create policy "members read attachments" on public.report_attachments for select to authenticated using (
  uploaded_by=(select auth.uid())
  or exists (
    select 1 from public.matches x where x.id=report_attachments.match_id and (
      private.has_slfa_role(x.competition_id,array['super_admin','slfa_admin','competition_admin','referee','match_commissioner','read_only_auditor']::text[])
      or x.referee_user_id=(select auth.uid()) or x.commissioner_user_id=(select auth.uid())
      or (report_attachments.report_type='team_sheet' and exists (
        select 1 from public.team_sheets ts join public.user_memberships m on m.club_id=ts.club_id
        where ts.match_id=report_attachments.match_id and m.user_id=(select auth.uid())
          and m.is_active and m.role='club_manager'
          and (m.competition_id=x.competition_id or m.competition_id is null)
      ))
    )
  )
);

drop policy if exists "officials upload attachments" on public.report_attachments;
create policy "authorised users upload match evidence" on public.report_attachments for insert to authenticated with check (
  uploaded_by=(select auth.uid())
  and exists (
    select 1 from public.matches x where x.id=report_attachments.match_id and (
      x.referee_user_id=(select auth.uid()) or x.commissioner_user_id=(select auth.uid())
      or private.has_slfa_role(x.competition_id,array['super_admin','slfa_admin','competition_admin']::text[])
      or (report_attachments.report_type='team_sheet' and exists (
        select 1 from public.team_sheets ts join public.user_memberships m on m.club_id=ts.club_id
        where ts.match_id=report_attachments.match_id and ts.status in ('submitted','returned_for_correction')
          and m.user_id=(select auth.uid()) and m.is_active and m.role='club_manager'
          and (m.competition_id=x.competition_id or m.competition_id is null)
      ))
    )
  )
);

drop policy if exists "authorised match users read report files" on storage.objects;
create policy "authorised match users read report files" on storage.objects for select to authenticated using (
  bucket_id='slfa-match-reports' and exists (
    select 1 from public.matches x
    where x.id::text=(storage.foldername(objects.name))[2]
      and x.competition_id::text=(storage.foldername(objects.name))[1]
      and (
        private.has_slfa_role(x.competition_id,array['super_admin','slfa_admin','competition_admin','read_only_auditor']::text[])
        or x.referee_user_id=(select auth.uid()) or x.commissioner_user_id=(select auth.uid())
        or ((storage.foldername(objects.name))[4]='team_sheet' and exists (
          select 1 from public.user_memberships m
          where m.user_id=(select auth.uid()) and m.is_active and m.role='club_manager'
            and m.club_id::text=(storage.foldername(objects.name))[3]
            and (m.competition_id=x.competition_id or m.competition_id is null)
        ))
      )
  )
);

drop policy if exists "authorised match officials upload report files" on storage.objects;
create policy "authorised match officials upload report files" on storage.objects for insert to authenticated with check (
  bucket_id='slfa-match-reports' and exists (
    select 1 from public.matches x
    where x.id::text=(storage.foldername(objects.name))[2]
      and x.competition_id::text=(storage.foldername(objects.name))[1]
      and (
        private.has_slfa_role(x.competition_id,array['super_admin','slfa_admin','competition_admin']::text[])
        or x.referee_user_id=(select auth.uid()) or x.commissioner_user_id=(select auth.uid())
        or ((storage.foldername(objects.name))[4]='team_sheet' and exists (
          select 1 from public.team_sheets ts join public.user_memberships m on m.club_id=ts.club_id
          where ts.match_id=x.id and ts.status in ('submitted','returned_for_correction')
            and ts.club_id::text=(storage.foldername(objects.name))[3]
            and m.user_id=(select auth.uid()) and m.is_active and m.role='club_manager'
            and (m.competition_id=x.competition_id or m.competition_id is null)
        ))
      )
  )
);

grant select,insert,update on public.player_suspensions to authenticated;
grant select,insert,update,delete on public.player_suspensions to service_role;
grant select,insert on public.report_attachments to authenticated;
grant select on public.team_sheets,public.players,public.competitions,public.matches to authenticated;
notify pgrst,'reload schema';
