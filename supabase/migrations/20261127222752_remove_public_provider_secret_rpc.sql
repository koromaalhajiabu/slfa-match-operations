-- Provider credentials now pass through the authenticated Edge Function,
-- which enforces the Developer role before using a service-only Vault RPC.
revoke all on function public.store_slfa_notification_secret(text,text) from public,anon,authenticated;
drop function if exists public.store_slfa_notification_secret(text,text);
