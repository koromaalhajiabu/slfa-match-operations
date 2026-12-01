-- National Teams in-app broadcast notifications.
-- The existing per-user slfa_notifications inbox remains the delivery/read-receipt store.
-- Push, email and WhatsApp are not triggered by this migration.

begin;

create table if not exists public.nt_platform_broadcasts (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 4 and 120),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  audience_role text not null check (audience_role in (
    'ALL_STAFF','NT_SYSTEM_ADMIN','NT_TEAM_MANAGER','NT_COACH',
    'NT_MEDICAL_OFFICER','NT_SAFEGUARDING_LEAD',
    'NT_LOGISTICS_OFFICER','NT_EQUIPMENT_OFFICER'
  )),
  action_url text not null default './index.html',
  created_by uuid not null references auth.users(id) on delete restrict,
  recipient_count integer not null default 0 check (recipient_count >= 0),
  created_at timestamptz not null default now()
);

alter table public.slfa_notifications
  add column if not exists broadcast_id uuid
    references public.nt_platform_broadcasts(id) on delete set null,
  add column if not exists action_url text;

create index if not exists nt_platform_broadcasts_created_idx
  on public.nt_platform_broadcasts(created_at desc);
create index if not exists slfa_notifications_broadcast_idx
  on public.slfa_notifications(broadcast_id, recipient_id);
create index if not exists slfa_notifications_recipient_unread_idx
  on public.slfa_notifications(recipient_id, created_at desc)
  where read_at is null;

alter table public.nt_platform_broadcasts enable row level security;
revoke all on public.nt_platform_broadcasts from public, anon, authenticated;
grant select on public.nt_platform_broadcasts to authenticated;

drop policy if exists nt_platform_broadcasts_read_recipient_or_admin
  on public.nt_platform_broadcasts;
create policy nt_platform_broadcasts_read_recipient_or_admin
on public.nt_platform_broadcasts
for select to authenticated
using (
  public.app_role() in ('DEVELOPER','SUPER_ADMIN')
  or public.has_active_slfa_module_role(
       'NATIONAL_TEAMS',
       array['NT_SYSTEM_ADMIN']::text[]
     )
  or exists (
    select 1
    from public.slfa_notifications n
    where n.broadcast_id = nt_platform_broadcasts.id
      and n.recipient_id = (select auth.uid())
  )
);

create or replace function public.publish_nt_platform_broadcast(
  p_title text,
  p_body text,
  p_audience_role text,
  p_action_url text default './index.html'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_app_role text := public.app_role();
  v_title text := btrim(coalesce(p_title, ''));
  v_body text := btrim(coalesce(p_body, ''));
  v_audience text := upper(btrim(coalesce(p_audience_role, '')));
  v_url text := btrim(coalesce(p_action_url, ''));
  v_broadcast_id uuid;
  v_recipient_count integer := 0;
begin
  if v_uid is null or not (
    coalesce(v_app_role, '') in ('DEVELOPER','SUPER_ADMIN')
    or public.has_active_slfa_module_role(
      'NATIONAL_TEAMS',
      array['NT_SYSTEM_ADMIN']::text[]
    )
  ) then
    raise exception 'Only the Platform Owner or an MFA-verified National Teams System Administrator can publish broadcasts.'
      using errcode = '42501';
  end if;

  if char_length(v_title) < 4 or char_length(v_title) > 120 then
    raise exception 'Notification title must be between 4 and 120 characters.';
  end if;
  if char_length(v_body) < 1 or char_length(v_body) > 2000 then
    raise exception 'Notification message must be between 1 and 2000 characters.';
  end if;

  if v_audience not in (
    'ALL_STAFF','NT_SYSTEM_ADMIN','NT_TEAM_MANAGER','NT_COACH',
    'NT_MEDICAL_OFFICER','NT_SAFEGUARDING_LEAD',
    'NT_LOGISTICS_OFFICER','NT_EQUIPMENT_OFFICER'
  ) then
    raise exception 'The selected National Teams audience is not supported.';
  end if;

  if v_url = '' then v_url := './index.html'; end if;
  if v_url like '//%'
     or v_url ~* '^[a-z][a-z0-9+.-]*:'
     or v_url !~ '^(\.\/|\/|#)?[A-Za-z0-9_./?&=%#-]*$' then
    raise exception 'Action link must be a safe relative link inside the National Teams app.';
  end if;

  insert into public.nt_platform_broadcasts
    (title, body, audience_role, action_url, created_by)
  values
    (v_title, v_body, v_audience, v_url, v_uid)
  returning id into v_broadcast_id;

  insert into public.slfa_notifications
    (recipient_id, title, body, category, metadata, broadcast_id, action_url)
  select
    recipients.user_id,
    v_title,
    v_body,
    'broadcast',
    jsonb_build_object(
      'broadcast_id', v_broadcast_id,
      'audience_role', v_audience,
      'action_url', v_url,
      'application_key', 'NATIONAL_TEAMS'
    ),
    v_broadcast_id,
    v_url
  from (
    select distinct p.id as user_id
    from public.user_profiles p
    where p.status = 'Active'
      and (
        (
          v_audience = 'ALL_STAFF'
          and (
            p.system_role in ('DEVELOPER','SUPER_ADMIN')
            or exists (
              select 1
              from public.slfa_module_access a
              where a.user_id = p.id
                and a.application_key = 'NATIONAL_TEAMS'
                and a.access_status = 'ACTIVE'
            )
          )
        )
        or (
          v_audience = 'NT_SYSTEM_ADMIN'
          and (
            p.system_role = 'SUPER_ADMIN'
            or exists (
              select 1
              from public.slfa_module_access a
              where a.user_id = p.id
                and a.application_key = 'NATIONAL_TEAMS'
                and a.access_status = 'ACTIVE'
                and a.role_key = 'NT_SYSTEM_ADMIN'
            )
          )
        )
        or (
          v_audience not in ('ALL_STAFF','NT_SYSTEM_ADMIN')
          and exists (
            select 1
            from public.slfa_module_access a
            where a.user_id = p.id
              and a.application_key = 'NATIONAL_TEAMS'
              and a.access_status = 'ACTIVE'
              and a.role_key = v_audience
          )
        )
      )
  ) recipients;

  get diagnostics v_recipient_count = row_count;

  update public.nt_platform_broadcasts
     set recipient_count = v_recipient_count
   where id = v_broadcast_id;

  return jsonb_build_object(
    'broadcast_id', v_broadcast_id,
    'in_app_recipients', v_recipient_count,
    'delivery_status', case when v_recipient_count > 0 then 'DELIVERED_IN_APP' else 'NO_ACTIVE_RECIPIENTS' end
  );
end;
$function$;

create or replace function public.mark_nt_notification_read(
  p_notification_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null then
    raise exception 'Sign in to update your notifications.'
      using errcode = '42501';
  end if;

  update public.slfa_notifications
     set read_at = coalesce(read_at, now())
   where id = p_notification_id
     and recipient_id = auth.uid();

  return found;
end;
$function$;

create or replace function public.get_nt_platform_broadcast_history()
returns table (
  broadcast_id uuid,
  title text,
  body text,
  audience_role text,
  action_url text,
  recipient_count integer,
  read_count integer,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_role text := public.app_role();
begin
  if auth.uid() is null or not (
    coalesce(v_role, '') in ('DEVELOPER','SUPER_ADMIN')
    or public.has_active_slfa_module_role(
      'NATIONAL_TEAMS',
      array['NT_SYSTEM_ADMIN']::text[]
    )
  ) then
    raise exception 'Only the Platform Owner or an MFA-verified National Teams System Administrator can view broadcast history.'
      using errcode = '42501';
  end if;

  return query
  select
    b.id,
    b.title,
    b.body,
    b.audience_role,
    b.action_url,
    count(n.id)::integer,
    count(n.id) filter (where n.read_at is not null)::integer,
    b.created_at
  from public.nt_platform_broadcasts b
  left join public.slfa_notifications n on n.broadcast_id = b.id
  group by b.id
  order by b.created_at desc
  limit 30;
end;
$function$;

revoke all on function public.publish_nt_platform_broadcast(text,text,text,text) from public, anon;
grant execute on function public.publish_nt_platform_broadcast(text,text,text,text) to authenticated;

revoke all on function public.mark_nt_notification_read(uuid) from public, anon;
grant execute on function public.mark_nt_notification_read(uuid) to authenticated;

revoke all on function public.get_nt_platform_broadcast_history() from public, anon;
grant execute on function public.get_nt_platform_broadcast_history() to authenticated;

do $publication$
begin
  if exists (
    select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime'
  ) and not exists (
    select 1 from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'slfa_notifications'
  ) then
    execute 'alter publication supabase_realtime add table public.slfa_notifications';
  end if;
end;
$publication$;

commit;
