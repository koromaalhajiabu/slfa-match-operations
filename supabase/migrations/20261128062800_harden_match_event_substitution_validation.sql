create index if not exists match_events_club_idx on public.match_events(club_id);
create index if not exists match_events_player_idx on public.match_events(player_id);
create index if not exists match_events_related_player_idx on public.match_events(related_player_id);
create index if not exists match_events_corrects_event_idx on public.match_events(corrects_event_id);
create index if not exists match_events_recorded_by_idx on public.match_events(recorded_by);
create or replace function public.validate_match_event()
returns trigger language plpgsql security invoker set search_path=public,pg_temp as $$
declare v_match public.matches%rowtype; v_comp public.competitions%rowtype; v_sub_count integer; v_opportunities integer; v_outgoing_type text; v_incoming_type text;
begin
 select * into v_match from public.matches where id=new.match_id for update;
 if not found then raise exception 'Match not found'; end if;
 select * into v_comp from public.competitions where id=v_match.competition_id;
 if new.club_id is not null and new.club_id not in (v_match.home_club_id,v_match.away_club_id) then raise exception 'Event club must be one of the participating clubs'; end if;
 if new.event_type='substitution' then
   if not exists(select 1 from public.match_events e where e.match_id=new.match_id and e.event_type='kickoff') then raise exception 'Record kickoff before recording substitutions'; end if;
   if exists(select 1 from public.match_events e where e.match_id=new.match_id and e.event_type='full_time') then raise exception 'The match has ended; no further substitutions are allowed'; end if;
   select tsp.selection_type into v_outgoing_type from public.team_sheet_players tsp join public.team_sheets ts on ts.id=tsp.team_sheet_id where ts.match_id=new.match_id and ts.club_id=new.club_id and ts.status in ('submitted','under_review','approved','locked') and tsp.player_id=new.player_id limit 1;
   select tsp.selection_type into v_incoming_type from public.team_sheet_players tsp join public.team_sheets ts on ts.id=tsp.team_sheet_id where ts.match_id=new.match_id and ts.club_id=new.club_id and ts.status in ('submitted','under_review','approved','locked') and tsp.player_id=new.related_player_id limit 1;
   if v_outgoing_type is distinct from 'starting_xi' or v_incoming_type is distinct from 'substitute' then raise exception 'The player leaving must be a named starter and the player entering must be a named substitute'; end if;
   if exists(select 1 from public.match_events e where e.match_id=new.match_id and e.event_type='substitution' and e.player_id=new.related_player_id) then raise exception 'The substitute has already entered this match'; end if;
   select count(*) into v_sub_count from public.match_events e where e.match_id=new.match_id and e.club_id=new.club_id and e.event_type='substitution';
   if v_sub_count >= coalesce(v_comp.max_substitutions,5) then raise exception 'Competition substitution limit reached for this club'; end if;
   select count(distinct (e.period,e.minute)) into v_opportunities from public.match_events e where e.match_id=new.match_id and e.club_id=new.club_id and e.event_type='substitution';
   if not exists(select 1 from public.match_events e where e.match_id=new.match_id and e.club_id=new.club_id and e.event_type='substitution' and e.period=new.period and e.minute=new.minute) and v_opportunities >= coalesce(v_comp.substitution_opportunities,3) and new.period not in ('half_time','extra_time_half_time') then raise exception 'Competition substitution opportunities limit reached for this club'; end if;
 end if;
 if new.event_type in ('goal','own_goal','penalty_scored','penalty_missed','yellow_card','second_yellow','red_card') and new.player_id is not null and not exists(select 1 from public.players p where p.id=new.player_id and p.club_id=new.club_id) then raise exception 'Selected player does not belong to the selected club'; end if;
 if new.event_type='correction' and (new.corrects_event_id is null or not exists(select 1 from public.match_events e where e.id=new.corrects_event_id and e.match_id=new.match_id) or exists(select 1 from public.match_events e where e.corrects_event_id=new.corrects_event_id)) then raise exception 'Correction must reference an uncorrected event from this same match'; end if;
 return new;
end; $$;