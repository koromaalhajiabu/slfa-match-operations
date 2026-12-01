
create table if not exists public.slfa_invitation_delivery_attempts (
  id uuid primary key default gen_random_uuid(),
  invitation_id uuid not null references public.slfa_module_invitations(id) on delete cascade,
  application_key text not null check (application_key = 'NATIONAL_TEAMS'),
  provider_key text not null default 'resend' check (provider_key = 'resend'),
  provider_message_id text,
  provider_event_id text,
  provider_event_type text,
  delivery_status text not null default 'initiated'
    check (delivery_status in ('initiated','sent','delivered','delivery_delayed','bounced','complained','failed')),
  failure_code text,
  sent_by uuid references auth.users(id) on delete set null,
  attempted_at timestamptz not null default now(),
  delivery_updated_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists slfa_invitation_delivery_provider_message_uidx
  on public.slfa_invitation_delivery_attempts(provider_message_id)
  where provider_message_id is not null;

create index if not exists slfa_invitation_delivery_invitation_idx
  on public.slfa_invitation_delivery_attempts(invitation_id, attempted_at desc);

alter table public.slfa_invitation_delivery_attempts enable row level security;

revoke all on public.slfa_invitation_delivery_attempts from anon, authenticated;
grant select on public.slfa_invitation_delivery_attempts to authenticated;
grant all on public.slfa_invitation_delivery_attempts to service_role;

drop policy if exists "Invitation delivery attempts are visible to application administrators"
  on public.slfa_invitation_delivery_attempts;

create policy "Invitation delivery attempts are visible to application administrators"
  on public.slfa_invitation_delivery_attempts
  for select to authenticated
  using (
    (select public.app_role()) in ('DEVELOPER','SUPER_ADMIN')
    or (
      application_key = 'NATIONAL_TEAMS'
      and (select public.has_active_slfa_module_role(
        'NATIONAL_TEAMS', array['NT_SYSTEM_ADMIN']::text[]
      ))
    )
  );

comment on table public.slfa_invitation_delivery_attempts is
  'Restricted audit trail for staff invitation email sends and verified Resend delivery receipts. Only service role may create or change attempts.';
