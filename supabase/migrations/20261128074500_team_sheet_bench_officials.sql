alter table public.team_sheets
  add column if not exists head_coach_name text,
  add column if not exists team_manager_name text,
  add column if not exists assistant_coach_name text,
  add column if not exists team_doctor_name text,
  add column if not exists physiotherapist_name text;
alter table public.team_sheets
  add constraint team_sheets_staff_names_length_check
  check (
    (head_coach_name is null or char_length(head_coach_name)<=150) and
    (team_manager_name is null or char_length(team_manager_name)<=150) and
    (assistant_coach_name is null or char_length(assistant_coach_name)<=150) and
    (team_doctor_name is null or char_length(team_doctor_name)<=150) and
    (physiotherapist_name is null or char_length(physiotherapist_name)<=150)
  );