-- Supabase scheduler and asynchronous HTTP delivery for notification jobs.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net;
