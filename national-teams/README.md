# SLFA National Teams Operations Management

Separate frontend and Supabase project for SLFA national-team administration.

- Public app: https://koromaalhajiabu.github.io/slfa-match-operations/national-teams/
- Supabase project: https://supabase.com/dashboard/project/bixmywzrxunoaukavndh
- Database: `bixmywzrxunoaukavndh`, independent of the League App and Finance application.
- Browser uses only the Supabase publishable key.
- Database RLS is the authorization boundary.

## Broadcast notifications

The National Teams Operations Workflow includes a role-restricted Broadcast Centre and a private in-app notification inbox.

- The Platform Owner and an MFA-verified NT_SYSTEM_ADMIN can publish.
- Audiences include all active National Teams staff or individual application roles: System Administrator, Team Manager, Coach, Medical Officer, Safeguarding Lead, Logistics Officer and Equipment Officer.
- Each eligible account receives its own notification row. A recipient can mark only their own notification as read.
- The Broadcast Centre records recipient totals and read receipts.
- New in-app notices use Supabase Realtime when a recipient is online.

This version provides **in-app notifications only**. It does not trigger push notifications, email or WhatsApp broadcasts. Existing player call-up communications remain separate.
## Koroma Leone Tech Platform Owner

The protected developer identity is `koromaalhajiabu0@gmail.com`. It receives the `DEVELOPER` system role, full module access and access to all profiles, invitations, module permissions and audit records. This role is separate from SLFA's operational `NT_SYSTEM_ADMIN` role.

1. Register in this app using `koromaalhajiabu0@gmail.com`.
2. Verify the email if Supabase Auth requires it.
3. In this project's Supabase SQL Editor, run the contents of `bootstrap-admin.sql`.
4. Sign out and sign back in. The header and all modules should identify the account as the Koroma Leone Tech Platform Owner.

The bootstrap script only promotes the exact developer email and is safe to re-run. It does not require sharing a password or API secret. Ordinary SLFA administrators cannot change the developer's system role through the application.

## Current scope

Teams, player records, staff, camps/events, player call-ups, travel, medical clearance, restricted clinical notes, equipment inventory, staff invitations and audit history. The Platform Owner has access to all modules. Medical records remain protected by database policies for ordinary operational users.

This is an initial connected operational frontend. Complete role-by-role UAT, file upload/storage tests, invitation email delivery tests, backup/restore drills and independent security review before live SLFA deployment.


## SLFA administration handover
See the repository-level [SLFA Administration Handover Framework](../SLFA-ADMINISTRATION-HANDOVER.md) for the governance model, administrator responsibilities, access appointment procedure, separation of duties, and acceptance checklist. SLFA administrator accounts must only be assigned to formally authorized nominees.

## Security, Access and Recovery Assurance

The navigation includes a restricted **Security & Recovery Assurance** centre for active `DEVELOPER` and `SUPER_ADMIN` system identities. It provides quarterly role recertification snapshots, a database-generated access/security event queue, and a two-person recovery-evidence submission/verification workflow. It does not automatically inspect or restore Supabase backups, detect all failed sign-ins, or certify security compliance. Refer to the repository-level [SLFA European Assurance Baseline](../SLFA-EUROPEAN-ASSURANCE-BASELINE.md) for the exact scope and remaining acceptance requirements.

Database source: the Assurance Centre's versioned SQL is stored in `national-teams/database/20261129113000_security_access_recovery_assurance.sql`. The live project migration history records the already-applied database changes; the GitHub Pages workflow deploys the frontend only and never executes SQL.