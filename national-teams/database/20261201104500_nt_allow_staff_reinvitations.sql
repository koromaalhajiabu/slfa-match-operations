alter table public.slfa_module_invitations
  drop constraint if exists slfa_module_invitations_email_key;

create unique index if not exists slfa_module_invitations_one_pending_email_uidx
  on public.slfa_module_invitations(email)
  where invitation_status = 'PENDING';

comment on index public.slfa_module_invitations_one_pending_email_uidx is
  'Prevents duplicate concurrent pending invitations while allowing a former staff member to be invited again after acceptance or cancellation.';