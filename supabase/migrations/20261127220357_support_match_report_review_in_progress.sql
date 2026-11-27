-- Add an explicit in-review state to the matchday approval workflow.

alter table public.team_sheets
  drop constraint if exists team_sheets_status_check,
  add constraint team_sheets_status_check
    check (status in ('draft','submitted','under_review','locked','returned_for_correction','approved','referred','rejected'));

alter table public.referee_reports
  drop constraint if exists referee_reports_status_check,
  add constraint referee_reports_status_check
    check (status in ('draft','submitted','under_review','reviewed','returned','referred','rejected'));

alter table public.match_commissioner_reports
  drop constraint if exists match_commissioner_reports_status_check,
  add constraint match_commissioner_reports_status_check
    check (status in ('draft','submitted','under_review','reviewed','returned','referred','rejected'));

alter table public.report_reviews
  drop constraint if exists report_reviews_decision_check,
  add constraint report_reviews_decision_check
    check (decision in ('in_review','accepted','returned','referred','rejected'));
