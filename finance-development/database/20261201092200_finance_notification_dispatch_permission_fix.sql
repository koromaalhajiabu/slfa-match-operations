
-- The SECURITY DEFINER routines are executable only by service_role.
-- Supabase's EXECUTE privilege is the caller gate; the dispatcher-specific
-- high-entropy Vault token is then verified by the webhook handler.

create or replace function public.claim_finance_email_notifications(p_batch_size integer default 10)
returns table(id uuid,recipient_id uuid,title text,body text,attempts integer)
language plpgsql security definer set search_path=''
as $function$
begin
  update public.finance_email_notification_outbox q
  set status='failed',
      last_error='Dispatcher lease expired after the maximum delivery attempts.',
      updated_at=now()
  where q.status='processing'
    and q.updated_at < now()-interval '10 minutes'
    and q.attempts>=5;

  return query
  with picked as (
    select q.id from public.finance_email_notification_outbox q
    where (
      (q.status in ('pending','failed') and q.next_attempt_at<=now())
      or (q.status='processing' and q.updated_at < now()-interval '10 minutes')
    )
      and q.attempts<5
    order by q.created_at
    for update skip locked
    limit least(greatest(coalesce(p_batch_size,10),1),50)
  )
  update public.finance_email_notification_outbox q
  set status='processing',attempts=q.attempts+1,updated_at=now()
  from picked where q.id=picked.id
  returning q.id,q.recipient_id,q.title,q.body,q.attempts;
end;
$function$;
revoke all on function public.claim_finance_email_notifications(integer) from public,anon,authenticated;
grant execute on function public.claim_finance_email_notifications(integer) to service_role;

create or replace function public.finance_is_notification_dispatch_authorized(p_secret text)
returns boolean
language sql stable security definer set search_path=''
as $function$
  select exists(
    select 1 from vault.decrypted_secrets
    where name='finance_notification_dispatch_secret'
      and decrypted_secret=p_secret
  );
$function$;
revoke all on function public.finance_is_notification_dispatch_authorized(text) from public,anon,authenticated;
grant execute on function public.finance_is_notification_dispatch_authorized(text) to service_role;
