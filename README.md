# SLFA Match Operations

Independent electronic match operations workspace for the Sierra Leone Football Association (SLFA).

This repository is separate from the Koroma Leone Tech SME Business OS and the existing SLFA League App. It provides workflows for competition administrators, club managers, referees, match commissioners, and read-only auditors.

## Technology

- Static frontend hosted on GitHub Pages.
- Supabase Auth and Postgres for accounts and records.
- Supabase Row Level Security (RLS) for server-enforced access controls.
- Supabase Storage bucket `slfa-match-reports` for private supporting files.
- No service-role key is included in this repository.

## Deploy with GitHub Pages

1. Open **Settings → Pages** in this repository.
2. Under **Build and deployment**, set the source to **GitHub Actions**.
3. The `.github/workflows/pages.yml` workflow checks the JavaScript and deploys the static site after each push to `main`.
4. The public site will be available at:
   `https://koromaalhajiabu.github.io/slfa-match-operations/`

The Pages URL becomes active after GitHub completes its deployment.

## First administrator setup

The app deliberately does not let users assign their own roles. A Supabase project administrator must provision the first SLFA administrator.

1. Open the Supabase project at https://supabase.com/dashboard/project/ecjserfriprkmzediqtx.
2. Under Authentication → Users, create/invite the first administrator account or let the approved administrator register from the app.
3. Copy that account's **User UID**.
4. Open SQL Editor and run the following after replacing the UUID and display name:

```sql
insert into public.user_memberships
  (user_id, role, display_name, is_active)
values
  ('REPLACE_WITH_AUTH_USER_UUID', 'super_admin', 'SLFA System Administrator', true);
```

A global membership (no competition_id) grants the super_admin role across competitions. Do not create duplicate memberships for the same person and role.

## Add additional users

Create/invite users through Supabase Authentication. Then a trusted project administrator inserts a membership row for that user's Auth UID.

Supported roles:
- `super_admin`
- `slfa_admin`
- `competition_admin`
- `club_manager` (requires `club_id`; competition_id may also be set)
- `referee`
- `match_commissioner`
- `read_only_auditor`

Example for a club manager:

```sql
insert into public.user_memberships
  (user_id, competition_id, role, display_name, club_id, is_active)
values
  ('REPLACE_WITH_AUTH_USER_UUID',
   'REPLACE_WITH_COMPETITION_UUID',
   'club_manager',
   'Club Manager Name',
   'REPLACE_WITH_CLUB_UUID',
   true);
```

For referees and commissioners, provision the user membership and assign their Auth UID to the match in the relevant official field. Match report submission is checked against the assigned match official.

## Important security notes

- The publishable Supabase key in `config.js` is intended for browser use. It is not a secret.
- Never add a Supabase service-role key or secret API key to this repository, browser code, or GitHub Pages.
- RLS must remain enabled. The frontend role checks are for navigation only; database policies enforce actual authorization.
- No real competition, club, match, player, or score records are preloaded. Add only verified SLFA information.
- Do not use this app as a replacement for FIFA Connect or other official systems without SLFA approval and a formal integration plan.
- This is an initial operational release. Complete user acceptance, workflow, security, backup, and operational testing before a live competition rollout.

## Project references

- Supabase project: https://supabase.com/dashboard/project/ecjserfriprkmzediqtx
- Repository: https://github.com/koromaalhajiabu/slfa-match-operations
