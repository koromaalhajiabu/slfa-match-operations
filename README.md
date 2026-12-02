# SLFA Match Operations

Independent electronic match-operations workspace for the Sierra Leone Football Association (SLFA). The official SLFA crest is used for the workspace identity, browser icon and installable app icons.

This repository is separate from the Koroma Leone Tech SME Business OS and the existing SLFA League App. It provides competition administration, electronic team sheets, official appointments, referee reports, match commissioner reports, incidents, report review and audit history.

## Separate SLFA applications

This GitHub Pages deployment also serves two independent application frontends, each connected to its own Supabase project and database:

- [SLFA National Teams Operations Management](https://koromaalhajiabu.github.io/slfa-match-operations/national-teams/)
- [SLFA Finance & Development Project Management](https://koromaalhajiabu.github.io/slfa-match-operations/finance-development/)

Both applications now include a role-restricted **Security, Access & Recovery Assurance Centre** for quarterly access reviews, database-generated security events, and independently verified recovery-exercise evidence. Open the application and use **Security & Recovery Assurance** in the navigation when signed in as the protected developer or an active SLFA Super Admin. See the [European Assurance Baseline](SLFA-EUROPEAN-ASSURANCE-BASELINE.md) for its scope and limitations.

## Login screen visual

The National Teams and Finance & Development login screens use a low-opacity Sierra Leone Coat of Arms watermark behind the sign-in form. The watermark is a visual treatment only; it does not change authentication, account permissions or data access. The in-card layer keeps the crest visible on narrow mobile screens.

## European assurance baseline

A scope-limited engineering and governance baseline, current gaps, and production acceptance evidence are documented in [SLFA European Assurance Baseline](SLFA-EUROPEAN-ASSURANCE-BASELINE.md). This is not a declaration of legal compliance or certification. The current security work restricts medical, safeguarding, travel-document and independent audit records by role; remaining legal, security, recovery, accessibility and operational acceptance tasks are listed in the baseline.

Their databases are separate from this Match Operations database and from each other. Each application has its own publishable key, role model, RLS policies, invitation records and audit log. Initial administrator bootstrap instructions are in each application's directory.

## Developer Control Centre

Sign in to either SLFA application with the protected Koroma Leone Tech developer account. The **Developer Control Centre** appears near the top of the application's navigation and is available only to the `DEVELOPER` identity.

The control centre lists registered profiles and the role assigned in that application. For a registered SLFA user, choose **Assign role** or **Manage access**, select the least-privileged role required, and set access to `ACTIVE`. Use `SUSPENDED` for a temporary hold or `REVOKED` to remove application access. Protected developer and top-level system identities cannot be altered from this screen.

For a new staff member, open **Access Management → Invite staff**, enter their email, name and role, then ask them to create an account using that same email address. On registration, the database invitation trigger matches the email and provisions the invited application role. Never ask staff to share passwords.

Because the two applications use separate Supabase databases, access must be managed separately in each application's Developer Control Centre.

## Ownership and authority

The system deliberately separates technical ownership from SLFA operations.

**Developer / platform maintainer — Koroma Leone Tech**
- Retains GitHub repository ownership and controls source code, releases and deployment.
- Retains Supabase project owner access and controls schema migrations, API secrets, backup configuration, monitoring and technical recovery.
- Maintains the application, resolves defects and introduces approved technical changes.
- Is not an assignable operational role in the SLFA workspace.

**SLFA Super Admin**
- Controls day-to-day SLFA operations inside the application.
- Reviews new account registrations and assigns or disables operational roles.
- Manages competitions, clubs, fixtures, match officials, player registrations, team-sheet review, report review and operational audit history.
- Configures competition-level squad and substitution settings.
- Cannot change GitHub ownership, deploy application code, view or rotate server secrets, or administer the Supabase project itself.

Other accounts are restricted to role and competition/club scope. Grant only the minimum role needed. A Super Admin cannot disable the final active Super Admin account.

## Technology

- Static frontend hosted on GitHub Pages. Deployment artifacts are uniquely named per workflow run and retry attempt to prevent ambiguous artifact selection.
- Supabase Auth and Postgres for identity and records.
- Supabase Row Level Security (RLS) for database-enforced authorization.
- Supabase Storage bucket `slfa-match-reports` for private supporting files.
- Device-local IndexedDB drafts for team sheets and official reports; drafts require manual resume and online submission.
- No service-role key or secret API key is included in browser code or this repository.

## First-time setup: register the initial Super Admin

The database has no pre-created user. The first administrator must be bootstrapped once by the Supabase project owner.

1. Open the application: https://koromaalhajiabu.github.io/slfa-match-operations/
2. Register using your own developer/administrator email and a strong unique password. Complete the email verification step if it is enabled.
3. Open the Supabase project: https://supabase.com/dashboard/project/ecjserfriprkmzediqtx
4. In **SQL Editor**, run this statement after replacing the email with the exact email used for registration:

```sql
insert into public.user_memberships
  (user_id, role, display_name, is_active)
select
  u.id,
  'super_admin',
  'SLFA System Administrator',
  true
from auth.users u
where lower(u.email) = lower('YOUR_REGISTERED_EMAIL')
on conflict on constraint user_memberships_unique_scope
do update set
  display_name = excluded.display_name,
  is_active = true;

update public.access_requests ar
set status = 'approved',
    reviewed_by = u.id,
    reviewed_at = now(),
    assigned_role = 'super_admin'
from auth.users u
where ar.user_id = u.id
  and lower(u.email) = lower('YOUR_REGISTERED_EMAIL');
```

5. Confirm the first statement inserted or updated one membership and the second updated the matching access request. If neither statement affects a row, confirm that you registered and verified the exact email.
6. Sign out of the application and sign in again. The **Access management** section should appear in the left menu.

This is a one-time owner-controlled bootstrap. Thereafter, the Super Admin uses **Access management** in the application to grant operational roles. Never give routine operators the Supabase project owner account.

## Managing SLFA accounts

Every new Auth registration is automatically placed in the access-request queue. Until a role is approved, the account sees the pending-access screen.

From **Access management**, the Super Admin can:
- Assign a Super Admin or SLFA Administrator (global operational scope).
- Assign a Competition Administrator to a specific competition.
- Assign a Club Manager to a specific club.
- Assign a Referee, Match Commissioner or Read-only Auditor, optionally scoped to a competition.
- Disable an operational membership without deleting the user or erasing the history.

Role assignments and changes are recorded in the database audit trail. The system does not expose a Developer role to the Super Admin. Technical access remains controlled by repository and Supabase project ownership.

## Supported operational roles

- `super_admin` — full SLFA operational administration and access management.
- `slfa_admin` — broad operational administration, without account-role management.
- `competition_admin` — competition-scoped administration and review.
- `club_manager` — club-scoped player and electronic team-sheet submission.
- `referee` — reporting for assigned matches.
- `match_commissioner` — operational reporting for assigned matches.
- `read_only_auditor` — read-only oversight.

For referees and commissioners, provision the account and role first, then appoint the user's Auth UID to the relevant match. Team sheets are associated with a participating club and match; the database checks the match/club relationship and the registered players.

## Competition regulations and team sheets

Each competition stores its own named-substitute limit (3–15), maximum substitutions, substitution opportunities, extra-time additional-substitute setting and return-substitution setting. These values must be set to the approved competition regulations before fixtures are operated.

A submitted electronic team sheet must list between seven and eleven starting players, with a captain and goalkeeper chosen from that starting group. If fewer than eleven starters are listed, a reason is required. This reflects IFAB Law 3: a match may not start or continue with fewer than seven players; where a team starts with fewer than eleven under the competition's team-list rules, only players and substitutes named on the list may participate when they arrive. Named substitutes cannot exceed the competition's configured limit. The database enforces these rules; the browser checks are not the security boundary.

For 2026/27, configure every competition from its approved regulations and the current IFAB Law 3. Official competitions may permit up to five used substitutes; competition rules state the number of named substitutes (three to fifteen) and applicable substitution opportunities. For the specified senior 'A' international friendly category, the 2026/27 Law permits up to eight used substitutes, or up to eleven where both teams agree and inform the referee in advance. Return substitutions are limited to youth, veterans, disability and grassroots football when authorised by the relevant football authority. The database validates named line-ups, player eligibility, configured substitute limits and configured substitution-opportunity limits against the append-only match-event timeline. The separate extra-time additional-substitute setting is retained as a competition rule, but its extra allowance still requires explicit database-side validation before it should be relied on in a live competition. Concussion-substitution protocols are not implemented as a dedicated workflow. See the [IFAB 2026/27 Law 3](https://www.theifab.com/laws/latest/the-players/) and [latest Law changes](https://theifab.com/law-changes/latest/).

## Offline draft handling

When a signed-in user is filling an electronic team sheet, referee report or Match Commissioner report, the form can be saved as a local draft in that browser's IndexedDB store. If the connection drops while one of those forms is open, submitting the form saves it locally instead of pretending that the server accepted it. Drafts are partitioned by the authenticated user ID.

Local drafts are not official submissions, do not trigger SLFA review or notifications, and are not automatically uploaded in the background. Reconnect, sign in with the same account, open **Offline drafts**, resume the record and use the normal submit action. The server rechecks current permissions, match assignment, competition rules and deadlines. Attachments are deliberately excluded from local storage and must be selected again before submitting.

Local browser storage is not encrypted by this application. Use this function only on a personal, screen-locked device; do not save player or match information on a shared/public device. The app still requires connectivity to sign in and submit records. Offline draft support is not a claim of full offline operation or FIFA certification.

## Deploy with GitHub Pages

1. Repository **Settings → Pages**.
2. Under **Build and deployment**, set the source to **GitHub Actions**.
3. The `.github/workflows/pages.yml` workflow checks JavaScript and required site files, then deploys after pushes to `main`.
4. Public site: https://koromaalhajiabu.github.io/slfa-match-operations/

The project uses GitHub Pages and Supabase. No Vercel or Bolt.new service is required.

## Security and operation

- The publishable key in `config.js` is intended for browser use. It is not a secret.
- Never add a Supabase service-role key or secret API key to this repository, browser code or GitHub Pages.
- RLS must remain enabled on every exposed table. Frontend role checks control navigation only; database policies and RPC checks enforce authorization.
- Require MFA for all developer, Supabase owner and Super Admin accounts where available.
- Protect the GitHub default branch and require code review for production changes.
- Take and test backups before schema changes or production rollout. Define recovery objectives and a documented incident contact.
- Use real approved SLFA data only. No demo competition, club, match, player or score records are preloaded.
- Do not treat this as a replacement for FIFA Connect or other official systems without SLFA approval and a formal integration plan.
- This implementation is designed around established access-control, audit and football match-operation practices. It is not certified to ISO/IEC 27001, OWASP ASVS or any FIFA/IFAB product certification. Complete UAT, legal/privacy review and an independent security assessment before live competition use.

## Database migrations

Database schema changes are applied to the Supabase project and tracked as SQL migration files under `supabase/migrations/`. Keep the migration file in GitHub for every production database change so the schema can be reviewed and rebuilt consistently.

## Project references

- Supabase project: https://supabase.com/dashboard/project/ecjserfriprkmzediqtx
- Repository: https://github.com/koromaalhajiabu/slfa-match-operations
