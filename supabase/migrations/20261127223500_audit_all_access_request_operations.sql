-- Record access-request creation, updates and deletion in the central audit history.
drop trigger if exists audit_access_requests on public.access_requests;
create trigger audit_access_requests
after insert or update or delete on public.access_requests
for each row execute function public.audit_match_operations();
