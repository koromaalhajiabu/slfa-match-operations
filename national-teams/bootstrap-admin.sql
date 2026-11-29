-- Run this only after registering and verifying koromaalhajiabu0@gmail.com in this app.
-- This grants the Koroma Leone Tech Platform Owner identity, not an ordinary SLFA role.
do $$
declare
  owner_id uuid;
begin
  select id into owner_id
  from auth.users
  where lower(email)=lower('koromaalhajiabu0@gmail.com')
    and email_confirmed_at is not null;

  if owner_id is null then
    raise exception 'Register and verify koromaalhajiabu0@gmail.com in this application first.';
  end if;

  insert into public.user_profiles(id,email,full_name,system_role,status)
  select id,email,'Koroma Leone Tech Platform Owner','DEVELOPER','Active'
  from auth.users
  where id=owner_id
  on conflict (id) do update
    set email=excluded.email,
        full_name='Koroma Leone Tech Platform Owner',
        system_role='DEVELOPER',
        status='Active',
        updated_at=now();
end $$;

select id,email,full_name,system_role,status
from public.user_profiles
where lower(email)=lower('koromaalhajiabu0@gmail.com');
