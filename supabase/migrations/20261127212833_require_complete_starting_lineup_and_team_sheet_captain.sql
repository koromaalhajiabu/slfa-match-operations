create or replace function private.validate_submitted_team_sheet()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $function$
declare
  starters integer;
  substitutes integer;
  max_named integer;
begin
  if new.status in ('submitted','locked','approved') then
    select
      count(*) filter (where selection_type = 'starting_xi'),
      count(*) filter (where selection_type = 'substitute')
    into starters, substitutes
    from public.team_sheet_players
    where team_sheet_id = new.id;

    select c.max_named_substitutes into max_named
    from public.matches m
    join public.competitions c on c.id = m.competition_id
    where m.id = new.match_id;

    if starters <> 11 then
      raise exception 'An official starting line-up must contain exactly 11 players.';
    end if;

    if substitutes > coalesce(max_named, 12) then
      raise exception 'The number of named substitutes exceeds the competition limit (%).', coalesce(max_named, 12);
    end if;

    if new.captain_player_id is null or not exists (
      select 1 from public.team_sheet_players tsp
      where tsp.team_sheet_id = new.id
        and tsp.player_id = new.captain_player_id
        and tsp.selection_type = 'starting_xi'
    ) then
      raise exception 'Select the team captain from the starting line-up.';
    end if;

    if new.goalkeeper_player_id is null or not exists (
      select 1 from public.team_sheet_players tsp
      where tsp.team_sheet_id = new.id
        and tsp.player_id = new.goalkeeper_player_id
        and tsp.selection_type = 'starting_xi'
    ) then
      raise exception 'Select the goalkeeper from the starting line-up.';
    end if;
  end if;
  return new;
end;
$function$;
