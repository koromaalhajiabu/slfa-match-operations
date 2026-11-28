create or replace function public.get_slfa_matchday_command_centre(p_days integer default 30)
returns table (
  match_id uuid,
  competition_id uuid,
  competition_name text,
  season_label text,
  match_number text,
  kickoff_at timestamptz,
  match_status text,
  home_club_name text,
  away_club_name text,
  venue_name text,
  referee_assigned boolean,
  commissioner_assigned boolean,
  home_team_sheet_status text,
  away_team_sheet_status text,
  referee_report_status text,
  commissioner_report_status text,
  open_incidents integer,
  pending_reviews integer,
  team_sheet_deadline_at timestamptz,
  referee_report_deadline_at timestamptz,
  commissioner_report_deadline_at timestamptz
)
language sql
stable
security invoker
set search_path = public, pg_temp
as $function$
  select
    m.id,
    m.competition_id,
    c.name,
    c.season_label,
    m.match_number,
    m.kickoff_at,
    m.status,
    home.name,
    away.name,
    v.name,
    (
      m.referee_user_id is not null
      or exists (
        select 1 from public.match_officials mo
        where mo.match_id = m.id
          and lower(trim(mo.official_role)) in ('referee','main_referee','match_referee')
          and mo.appointment_status = 'appointed'
      )
    ),
    (
      m.commissioner_user_id is not null
      or exists (
        select 1 from public.match_officials mo
        where mo.match_id = m.id
          and lower(trim(mo.official_role)) in ('match_commissioner','commissioner')
          and mo.appointment_status = 'appointed'
      )
    ),
    (
      select ts.status from public.team_sheets ts
      where ts.match_id = m.id and ts.club_id = m.home_club_id
      order by ts.updated_at desc, ts.created_at desc
      limit 1
    ),
    (
      select ts.status from public.team_sheets ts
      where ts.match_id = m.id and ts.club_id = m.away_club_id
      order by ts.updated_at desc, ts.created_at desc
      limit 1
    ),
    (
      select rr.status from public.referee_reports rr
      where rr.match_id = m.id
      order by rr.updated_at desc, rr.created_at desc
      limit 1
    ),
    (
      select cr.status from public.match_commissioner_reports cr
      where cr.match_id = m.id
      order by cr.updated_at desc, cr.created_at desc
      limit 1
    ),
    (
      select count(*)::integer from public.match_incidents i
      where i.match_id = m.id
        and i.disciplinary_status in ('open','under_review','referred')
    ),
    (
      (select count(*)::integer from public.team_sheets ts
       where ts.match_id = m.id and ts.status in ('submitted','under_review'))
      +
      (select count(*)::integer from public.referee_reports rr
       where rr.match_id = m.id and rr.status in ('submitted','under_review'))
      +
      (select count(*)::integer from public.match_commissioner_reports cr
       where cr.match_id = m.id and cr.status in ('submitted','under_review'))
    ),
    m.kickoff_at - make_interval(mins => coalesce(c.team_sheet_deadline_minutes, 60)),
    m.kickoff_at + make_interval(hours => coalesce(c.referee_report_deadline_hours, 24)),
    m.kickoff_at + make_interval(hours => coalesce(c.commissioner_report_deadline_hours, 24))
  from public.matches m
  join public.competitions c on c.id = m.competition_id
  join public.clubs home on home.id = m.home_club_id
  join public.clubs away on away.id = m.away_club_id
  left join public.venues v on v.id = m.venue_id
  where m.kickoff_at >= now() - interval '7 days'
    and m.kickoff_at < now() + make_interval(days => least(greatest(coalesce(p_days, 30), 7), 90))
    and m.status not in ('cancelled','abandoned')
    and exists (
      select 1 from public.user_memberships um
      where um.user_id = auth.uid()
        and um.is_active = true
        and um.role in ('super_admin','slfa_admin','competition_admin','read_only_auditor','developer')
    )
  order by m.kickoff_at asc;
$function$;

revoke all on function public.get_slfa_matchday_command_centre(integer) from public, anon;
grant execute on function public.get_slfa_matchday_command_centre(integer) to authenticated;
