create table if not exists public.official_accreditations (
 id uuid primary key default gen_random_uuid(),
 official_user_id uuid not null references auth.users(id) on delete cascade,
 competition_id uuid null references public.competitions(id) on delete set null,
 official_name text not null check(char_length(btrim(official_name)) between 2 and 150),
 official_role text not null check(official_role in ('referee','assistant_referee','fourth_official','match_commissioner')),
 accreditation_number text not null check(char_length(btrim(accreditation_number)) between 2 and 80),
 issuing_authority text not null check(char_length(btrim(issuing_authority)) between 2 and 150),
 issued_on date null, expires_on date not null, document_path text null,
 status text not null default 'pending' check(status in ('pending','verified','rejected','expired')),
 review_notes text null check(review_notes is null or char_length(review_notes)<=1000),
 reviewed_by uuid null references auth.users(id) on delete set null,
 reviewed_at timestamptz null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 constraint official_accreditations_date_order check(issued_on is null or expires_on>=issued_on)
);
create unique index if not exists official_accreditations_number_unique on public.official_accreditations(lower(accreditation_number));
create index if not exists official_accreditations_user_idx on public.official_accreditations(official_user_id,expires_on desc);
create index if not exists official_accreditations_status_expiry_idx on public.official_accreditations(status,expires_on);
alter table public.official_accreditations enable row level security;
drop policy if exists "officials read own accreditation" on public.official_accreditations;
create policy "officials read own accreditation" on public.official_accreditations for select to authenticated
using(official_user_id=(select auth.uid()) or private.has_slfa_role(competition_id,array['super_admin','slfa_admin','competition_admin','read_only_auditor']) or private.is_slfa_developer());
drop policy if exists "officials submit own accreditation" on public.official_accreditations;
create policy "officials submit own accreditation" on public.official_accreditations for insert to authenticated
with check(official_user_id=(select auth.uid()) and exists(select 1 from public.user_memberships m where m.user_id=(select auth.uid()) and m.is_active=true and m.role in ('referee','match_commissioner') and (m.competition_id is null or m.competition_id=official_accreditations.competition_id)) and status='pending' and reviewed_by is null and reviewed_at is null);
drop policy if exists "officials update own pending accreditation" on public.official_accreditations;
create policy "officials update own pending accreditation" on public.official_accreditations for update to authenticated
using(official_user_id=(select auth.uid()) and status in ('pending','rejected'))
with check(official_user_id=(select auth.uid()) and status in ('pending','rejected') and reviewed_by is null and reviewed_at is null);
drop policy if exists "admins review accreditation" on public.official_accreditations;
create policy "admins review accreditation" on public.official_accreditations for update to authenticated
using(private.has_slfa_role(competition_id,array['super_admin','slfa_admin','competition_admin']) or private.is_slfa_developer())
with check(private.has_slfa_role(competition_id,array['super_admin','slfa_admin','competition_admin']) or private.is_slfa_developer());

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
('slfa-club-crests','slfa-club-crests',true,2097152,array['image/png','image/jpeg','image/webp']),
('slfa-official-documents','slfa-official-documents',false,10485760,array['application/pdf','image/jpeg','image/png'])
on conflict(id) do update set public=excluded.public,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "club members view club crests" on storage.objects;
create policy "club members view club crests" on storage.objects for select to authenticated using(bucket_id='slfa-club-crests');
drop policy if exists "club managers and admins upload crests" on storage.objects;
create policy "club managers and admins upload crests" on storage.objects for insert to authenticated with check(bucket_id='slfa-club-crests' and exists(select 1 from public.clubs c where c.id::text=(storage.foldername(name))[1] and (private.has_slfa_role(c.competition_id,array['super_admin','slfa_admin','competition_admin']) or exists(select 1 from public.user_memberships m where m.user_id=(select auth.uid()) and m.is_active=true and m.role='club_manager' and m.club_id=c.id and (m.competition_id is null or m.competition_id=c.competition_id)) or private.is_slfa_developer())));
drop policy if exists "club managers and admins update crests" on storage.objects;
create policy "club managers and admins update crests" on storage.objects for update to authenticated
using(bucket_id='slfa-club-crests' and exists(select 1 from public.clubs c where c.id::text=(storage.foldername(name))[1] and (private.has_slfa_role(c.competition_id,array['super_admin','slfa_admin','competition_admin']) or exists(select 1 from public.user_memberships m where m.user_id=(select auth.uid()) and m.is_active=true and m.role='club_manager' and m.club_id=c.id) or private.is_slfa_developer())))
with check(bucket_id='slfa-club-crests' and exists(select 1 from public.clubs c where c.id::text=(storage.foldername(name))[1] and (private.has_slfa_role(c.competition_id,array['super_admin','slfa_admin','competition_admin']) or exists(select 1 from public.user_memberships m where m.user_id=(select auth.uid()) and m.is_active=true and m.role='club_manager' and m.club_id=c.id) or private.is_slfa_developer())));
drop policy if exists "club managers and admins delete crests" on storage.objects;
create policy "club managers and admins delete crests" on storage.objects for delete to authenticated
using(bucket_id='slfa-club-crests' and exists(select 1 from public.clubs c where c.id::text=(storage.foldername(name))[1] and (private.has_slfa_role(c.competition_id,array['super_admin','slfa_admin','competition_admin']) or exists(select 1 from public.user_memberships m where m.user_id=(select auth.uid()) and m.is_active=true and m.role='club_manager' and m.club_id=c.id) or private.is_slfa_developer())));
drop policy if exists "officials upload own accreditation documents" on storage.objects;
create policy "officials upload own accreditation documents" on storage.objects for insert to authenticated with check(bucket_id='slfa-official-documents' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "officials and admins read accreditation documents" on storage.objects;
create policy "officials and admins read accreditation documents" on storage.objects for select to authenticated using(bucket_id='slfa-official-documents' and ((storage.foldername(name))[1]=(select auth.uid())::text or private.has_slfa_role(null,array['super_admin','slfa_admin','competition_admin','read_only_auditor']) or private.is_slfa_developer()));
drop policy if exists "officials update own accreditation documents" on storage.objects;
create policy "officials update own accreditation documents" on storage.objects for update to authenticated using(bucket_id='slfa-official-documents' and (storage.foldername(name))[1]=(select auth.uid())::text) with check(bucket_id='slfa-official-documents' and (storage.foldername(name))[1]=(select auth.uid())::text);
