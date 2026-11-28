alter table public.team_sheets
  add column if not exists referee_verified_by uuid references auth.users(id),
  add column if not exists referee_verified_at timestamptz,
  add column if not exists referee_verification_notes text,
  add column if not exists commissioner_checked_by uuid references auth.users(id),
  add column if not exists commissioner_checked_at timestamptz,
  add column if not exists commissioner_check_notes text;

create or replace function public.record_team_sheet_verification(
  p_team_sheet_id uuid,
  p_stage text,
  p_decision text,
  p_notes text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_sheet public.team_sheets%rowtype;
  v_match public.matches%rowtype;
  v_allowed boolean := false;
  v_old_status text;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_stage not in ('referee','commissioner') then raise exception 'Invalid verification stage'; end if;
  if p_decision not in ('verified','return') then raise exception 'Invalid decision'; end if;
  select * into v_sheet from public.team_sheets where id=p_team_sheet_id for update;
  if not found then raise exception 'Team sheet not found'; end if;
  select * into v_match from public.matches where id=v_sheet.match_id;
  if not found then raise exception 'Fixture not found'; end if;
  v_old_status := v_sheet.status;

  if private.has_slfa_role(v_match.competition_id, array['super_admin','slfa_admin','competition_admin']) then
    v_allowed := true;
  elsif p_stage='referee' then
    v_allowed := v_match.referee_user_id=v_user or exists (
      select 1 from public.match_officials o
      where o.match_id=v_match.id and o.official_user_id=v_user
        and o.appointment_status in ('appointed','accepted')
        and lower(replace(o.official_role,' ','_')) in ('referee','main_referee','match_referee')
    );
  else
    v_allowed := v_match.commissioner_user_id=v_user or exists (
      select 1 from public.match_officials o
      where o.match_id=v_match.id and o.official_user_id=v_user
        and o.appointment_status in ('appointed','accepted')
        and lower(replace(o.official_role,' ','_')) in ('match_commissioner','commissioner')
    );
  end if;
  if not v_allowed then raise exception 'Your account is not appointed to verify this fixture'; end if;
  if v_sheet.status not in ('submitted','under_review','approved','locked','returned_for_correction') then
    raise exception 'This team sheet is not in a verifiable state';
  end if;
  if p_stage='referee' then
    if p_decision='verified' then
      update public.team_sheets set status='approved', locked_at=coalesce(locked_at,now()),
        referee_verified_by=v_user, referee_verified_at=now(),
        referee_verification_notes=nullif(trim(coalesce(p_notes,'')),''),
        updated_at=now()
      where id=p_team_sheet_id;
    else
      if nullif(trim(coalesce(p_notes,'')),'') is null then raise exception 'A reason is required when returning a team sheet'; end if;
      update public.team_sheets set status='returned_for_correction', locked_at=null,
        referee_verified_by=v_user, referee_verified_at=now(),
        referee_verification_notes=trim(p_notes), updated_at=now()
      where id=p_team_sheet_id;
    end if;
  else
    if p_decision='return' and nullif(trim(coalesce(p_notes,'')),'') is null then
      raise exception 'A reason is required when raising a commissioner exception';
    end if;
    update public.team_sheets set commissioner_checked_by=v_user, commissioner_checked_at=now(),
      commissioner_check_notes=case when p_decision='return' then trim(p_notes) else nullif(trim(coalesce(p_notes,'')),'') end,
      updated_at=now()
    where id=p_team_sheet_id;
  end if;
  insert into public.audit_logs(actor_user_id,competition_id,action,entity_table,entity_id,old_data,new_data)
  values(v_user,v_match.competition_id,
    case when p_stage='referee' then 'team_sheet_referee_'||p_decision else 'team_sheet_commissioner_'||p_decision end,
    'team_sheets',p_team_sheet_id::text,
    jsonb_build_object('status',v_old_status),
    jsonb_build_object('stage',p_stage,'decision',p_decision,'notes',nullif(trim(coalesce(p_notes,'')),''),'recorded_at',now()));
  return jsonb_build_object('ok',true,'team_sheet_id',p_team_sheet_id,'stage',p_stage,'decision',p_decision);
end;
$$;
revoke all on function public.record_team_sheet_verification(uuid,text,text,text) from public, anon;
grant execute on function public.record_team_sheet_verification(uuid,text,text,text) to authenticated;