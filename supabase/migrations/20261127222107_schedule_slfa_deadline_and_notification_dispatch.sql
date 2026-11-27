-- Queue matchday deadline alerts every five minutes and dispatch notifications every minute.
do $jobs$
declare j record;
begin
  for j in
    select jobid from cron.job
    where jobname in ('slfa-matchday-deadline-queue','slfa-notification-dispatch')
  loop
    perform cron.unschedule(j.jobid);
  end loop;
end
$jobs$;

select cron.schedule(
  'slfa-matchday-deadline-queue',
  '*/5 * * * *',
  'select private.queue_matchday_deadline_notifications();'
);

select cron.schedule(
  'slfa-notification-dispatch',
  '* * * * *',
  'select private.invoke_notification_dispatcher();'
);
