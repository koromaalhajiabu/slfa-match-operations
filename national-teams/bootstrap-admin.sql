-- Run only in the National Teams Supabase project's SQL Editor.
-- Register the intended administrator in the application first, then replace the email below.
do $$
declare
  target_user uuid;
  target_email text := lower('REPLACE_WITH_REGISTERED_ADMIN_EMAIL');
begin
  select id into target_user from auth.users where lower(email)=target_email;
  if target_user is null then
    raise exception 'No Auth user found for %. Register and verify the account first.', target_email;
  end if;

  update public.user_profiles
     set full_name = coalesce(nullif(full_name,''),'SLFA National Teams Administrator'),
         system_role = 'SUPER_ADMIN',
         status = 'Active',
         updated_at = now()
   where id = target_user;

  if not found then
    insert into public.user_profiles(id,email,full_name,system_role,status)
    select id,email,'SLFA National Teams Administrator','SUPER_ADMIN','Active'
      from auth.users where id=target_user
    on conflict (id) do update
      set system_role='SUPER_ADMIN', status='Active', updated_at=now();
  end if;

  insert into public.slfa_module_access(user_id,application_key,role_key,access_status,assigned_by)
  values(target_user,'NATIONAL_TEAMS','NT_SYSTEM_ADMIN','ACTIVE',target_user)
  on conflict (user_id,application_key) do update
    set role_key='NT_SYSTEM_ADMIN', access_status='ACTIVE', assigned_by=target_user, updated_at=now();
end $$;

select id,email,system_role,status from public.user_profiles
where lower(email)=lower('REPLACE_WITH_REGISTERED_ADMIN_EMAIL');
