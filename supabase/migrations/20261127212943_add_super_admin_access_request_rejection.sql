create or replace function public.reject_slfa_access_request(
  p_user_id uuid,
  p_admin_notes text default null
)
returns boolean
language plpgsql
security invoker
set search_path = public, pg_temp
as $function$
begin
  if auth.uid() is null
     or not private.has_slfa_role(null::uuid, array['super_admin']::text[]) then
    raise exception 'Only an active SLFA Super Admin can reject access requests.';
  end if;

  if exists (
    select 1 from public.user_memberships m
    where m.user_id = p_user_id and m.is_active = true
  ) then
    raise exception 'Disable active memberships before rejecting an account access request.';
  end if;

  update public.access_requests
  set status = 'rejected',
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      assigned_role = null,
      admin_notes = left(nullif(trim(coalesce(p_admin_notes,'')),''),1000)
  where user_id = p_user_id
    and status = 'pending';

  if not found then
    raise exception 'No pending access request exists for this account.';
  end if;

  return true;
end;
$function$;

revoke all on function public.reject_slfa_access_request(uuid,text) from public, anon;
grant execute on function public.reject_slfa_access_request(uuid,text) to authenticated;
