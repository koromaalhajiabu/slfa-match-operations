create or replace function public.app_role()
returns text
language sql
stable
set search_path = ''
as $function$
  select case
    when lower(coalesce((select auth.jwt()->>'email'),'')) = lower('koromaalhajiabu0@gmail.com')
      and p.system_role = 'DEVELOPER'
    then 'DEVELOPER'
    when p.system_role = 'SUPER_ADMIN'
      and coalesce((select auth.jwt()->>'aal'),'aal1') = 'aal2'
    then 'SUPER_ADMIN'
    when p.system_role = 'SUPER_ADMIN'
    then 'NONE'
    else p.system_role
  end
  from public.user_profiles p
  where p.id = (select auth.uid()) and p.status = 'Active';
$function$;

comment on function public.app_role() is
  'Returns the developer identity only for the protected Koroma Leone Tech developer email. Legacy SUPER_ADMIN access requires an AAL2 session.';