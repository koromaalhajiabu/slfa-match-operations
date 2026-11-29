alter table public.nt_callup_communications drop constraint if exists nt_callup_communications_provider_key_check;
alter table public.nt_callup_communications add constraint nt_callup_communications_provider_key_check check (provider_key is null or provider_key in ('resend','meta_whatsapp','twilio'));
alter table public.nt_callup_delivery_events drop constraint if exists nt_callup_delivery_events_provider_key_check;
alter table public.nt_callup_delivery_events add constraint nt_callup_delivery_events_provider_key_check check (provider_key in ('resend','meta_whatsapp','twilio'));
-- The nt_link_callup_provider_message and nt_apply_callup_delivery_event SECURITY DEFINER RPCs were updated
-- in the same deployment to accept Twilio IDs and status events. Execute their current definitions from the
-- corresponding deployed Supabase migrations when restoring this project from source control.