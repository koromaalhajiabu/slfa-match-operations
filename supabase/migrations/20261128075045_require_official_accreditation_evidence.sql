alter table public.official_accreditations
 add constraint official_accreditations_document_required
 check (document_path is not null) not valid;
alter table public.official_accreditations
 validate constraint official_accreditations_document_required;
