-- Supporting indexes for player suspension foreign-key lookups.
create index if not exists player_suspensions_competition_id_idx
  on public.player_suspensions(competition_id);
create index if not exists player_suspensions_created_by_idx
  on public.player_suspensions(created_by);
