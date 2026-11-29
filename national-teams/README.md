# SLFA National Teams Operations Management

Separate frontend and Supabase project for SLFA national-team administration.

- Public app path: https://koromaalhajiabu.github.io/slfa-match-operations/national-teams/
- Supabase project: https://supabase.com/dashboard/project/bixmywzrxunoaukavndh
- Database: `bixmywzrxunoaukavndh` (independent of the League App and Finance application)
- Browser uses only the Supabase publishable key.
- RLS and role policies remain the authorization boundary.

## First Super Admin setup

1. Open the app and register with the email address that should own initial administration.
2. Verify the email if Supabase Auth requires it.
3. In the Supabase SQL Editor for this project, run `bootstrap-admin.sql`, replacing the email with the exact registered email.
4. Sign out and back in. The account should have `SUPER_ADMIN` system role and `NT_SYSTEM_ADMIN` module access.

The SQL script is idempotent and only promotes the matching Auth user. Do not run it with an email that is not controlled by the intended administrator.

## Current scope

Teams, player records, staff, camps/events, player call-ups, travel, medical clearance, restricted clinical notes, equipment inventory, staff invitations and audit history. RLS restricts each module by role. Clinical notes are only shown to medical-authorized users and remain protected by database policies.

This is an initial connected operational frontend. Complete role-by-role UAT, file upload/storage tests, invitation email delivery tests, backup/restore drills and independent security review before live SLFA deployment.
