create table if not exists public.match_events (
 id uuid primary key default gen_random_uuid(),
 match_id uuid not null references public.matches(id) on delete restrict,
 event_type text not null check (event_type in ('kickoff','half_time','second_half','full_time','goal','own_goal','penalty_scored','penalty_missed','yellow_card','second_yellow','red_card','substitution','injury','stoppage','added_time','abandoned','postponed','correction')),
 period text not null default 'first_half' check (period in ('first_half','half_time','second_half','extra_time_first','extra_time_half_time','extra_time_second','penalties')),
 minute integer check (minute between 0 and 150),
 added_minute integer check (added_minute between 0 and 30),
 club_id uuid references public.clubs(id) on delete restrict,
 player_id uuid references public.players(id) on delete restrict,
 related_player_id uuid references public.players(id) on delete restrict,
 corrects_event_id uuid references public.match_events(id) on delete restrict,
 correction_reason text, description text,
 recorded_by uuid not null references auth.users(id),
 recorded_at timestamptz not null default now(), created_at timestamptz not null default now(),
 constraint match_events_correction_reason_check check (event_type <> 'correction' or (corrects_event_id is not null and length(trim(coalesce(correction_reason,''))) >= 10)),
 constraint match_events_substitution_players_check check (event_type <> 'substitution' or (player_id is not null and related_player_id is not null and player_id <> related_player_id)),
 constraint match_events_club_required check (event_type not in ('goal','own_goal','penalty_scored','penalty_missed','yellow_card','second_yellow','red_card','substitution') or club_id is not null)
);
create index if not exists match_events_match_timeline_idx on public.match_events(match_id, recorded_at, minute, added_minute);
create index if not exists match_events_match_club_type_idx on public.match_events(match_id, club_id, event_type);
alter table public.match_events enable row level security;
grant select, insert on public.match_events to authenticated;
revoke update, delete, truncate on public.match_events from anon, authenticated;
create policy "permitted users read match events" on public.match_events for select to authenticated using (
 exists(select 1 from public.matches m where m.id=match_events.match_id and (
 private.has_slfa_role(m.competition_id,array['super_admin','slfa_admin','competition_admin','referee','match_commissioner','read_only_auditor'])
 or private.is_slfa_developer() or m.referee_user_id=(select auth.uid()) or m.commissioner_user_id=(select auth.uid())
 )));
create policy "assigned officials and admins record match events" on public.match_events for insert to authenticated with check (
 recorded_by=(select auth.uid()) and exists(select 1 from public.matches m where m.id=match_events.match_id and (
 private.has_slfa_role(m.competition_id,array['super_admin','slfa_admin','competition_admin']) or m.referee_user_id=(select auth.uid())
 or exists(select 1 from public.match_officials mo where mo.match_id=m.id and mo.official_user_id=(select auth.uid()) and mo.appointment_status in ('appointed','accepted') and lower(mo.official_role) in ('referee','main_referee','match_referee')))));
create or replace function public.validate_match_event()
returns trigger language plpgsql security invoker set search_path=public,pg_temp as $$
declare v_match public.matches%rowtype; v_comp public.competitions%rowtype; v_sub_count integer; v_opportunities integer; v_sheet_count integer;
begin
 select * into v_match from public.matches where id=new.match_id for update;
 if not found then raise exception 'Match not found'; end if;
 select * into v_comp from public.competitions where id=v_match.competition_id;
 if new.club_id is not null and new.club_id not in (v_match.home_club_id,v_match.away_club_id) then raise exception 'Event club must be one of the participating clubs'; end if;
 if new.event_type='substitution' then
   if not exists(select 1 from public.match_events e where e.match_id=new.match_id and e.event_type='kickoff') then raise exception 'Record kickoff before recording substitutions'; end if;
   if exists(select 1 from public.match_events e where e.match_id=new.match_id and e.event_type='full_time') then raise exception 'The match has ended; no further substitutions are allowed'; end if;
   select count(*) into v_sheet_count from public.team_sheet_players tsp join public.team_sheets ts on ts.id=tsp.team_sheet_id
   where ts.match_id=new.match_id and ts.club_id=new.club_id and ts.status in ('submitted','under_review','approved','locked') and tsp.player_id in (new.player_id,new.related_player_id);
   if v_sheet_count < 2 then raise exception 'Both substitution players must appear on the club''s submitted team sheet'; end if;
   select count(*) into v_sub_count from public.match_events e where e.match_id=new.match_id and e.club_id=new.club_id and e.event_type='substitution';
   if v_sub_count >= coalesce(v_comp.max_substitutions,5) then raise exception 'Competition substitution limit reached for this club'; end if;
   select count(distinct (e.period,e.minute)) into v_opportunities from public.match_events e where e.match_id=new.match_id and e.club_id=new.club_id and e.event_type='substitution';
   if not exists(select 1 from public.match_events e where e.match_id=new.match_id and e.club_id=new.club_id and e.event_type='substitution' and e.period=new.period and e.minute=new.minute)
      and v_opportunities >= coalesce(v_comp.substitution_opportunities,3) and new.period not in ('half_time','extra_time_half_time') then
      raise exception 'Competition substitution opportunities limit reached for this club'; end if;
 end if;
 if new.event_type in ('goal','own_goal','penalty_scored','penalty_missed','yellow_card','second_yellow','red_card') and new.player_id is not null
 and not exists(select 1 from public.players p where p.id=new.player_id and p.club_id=new.club_id) then raise exception 'Selected player does not belong to the selected club'; end if;
 if new.event_type='correction' and new.corrects_event_id is null then raise exception 'A correction must reference the original event'; end if;
 return new;
end; $$;
create trigger trg_validate_match_event before insert on public.match_events for each row execute function public.validate_match_event();
create or replace function public.prevent_match_event_mutation()
returns trigger language plpgsql set search_path=public,pg_temp as $$ begin raise exception 'Match events are append-only. Record a correction event with a reason instead of editing or deleting history.'; end; $$;
create trigger trg_prevent_match_event_mutation before update or delete on public.match_events for each row execute function public.prevent_match_event_mutation();