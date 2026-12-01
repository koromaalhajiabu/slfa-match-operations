# SLFA Finance & Development Project Management

Independent frontend and Supabase project for SLFA finance controls and development-project tracking.

- Public app: https://koromaalhajiabu.github.io/slfa-match-operations/finance-development/
- Supabase project: https://supabase.com/dashboard/project/wjgbifrzbepoylsesovg
- Database: `wjgbifrzbepoylsesovg`, independent of National Teams and the League App.
- Browser uses only the Supabase publishable key.
- RLS and database workflow policies enforce access and approval boundaries.

## Koroma Leone Tech Platform Owner

The protected developer identity is `koromaalhajiabu0@gmail.com`. It receives the `DEVELOPER` system role, full module access and access to all profiles, invitations, module permissions and audit records. This role is separate from SLFA's operational `FINANCE_ADMIN` role.

1. Register in this app using `koromaalhajiabu0@gmail.com`.
2. Verify the email if Supabase Auth requires it.
3. In this project's Supabase SQL Editor, run the contents of `bootstrap-admin.sql`.
4. Sign out and sign back in. The account should have full Platform Owner access.

The bootstrap script only promotes the exact developer email and is safe to re-run. Do not share passwords or API secrets in chat. Ordinary Finance administrators cannot change the developer's system role through the application.

## Current scope

Chart of accounts, budgets, budget lines, suppliers, procurement requests and items, approval history, development projects, milestones, journal entries and lines, staff invitations and audit history. The Platform Owner can access all modules. Financial maker-checker controls remain in place for ordinary approval workflows; the Platform Owner role does not silently bypass the audit trail.

This is an initial connected operational frontend. Complete role-based UAT, attachment/evidence storage tests, invitation email delivery tests, backup/restore drills and independent security review before live financial operations.


## SLFA administration handover
See the repository-level [SLFA Administration Handover Framework](../SLFA-ADMINISTRATION-HANDOVER.md) for the governance model, administrator responsibilities, access appointment procedure, separation of duties, and acceptance checklist. SLFA administrator accounts must only be assigned to formally authorized nominees.

## Security, Access and Recovery Assurance

The navigation includes a restricted **Security & Recovery Assurance** centre for active `DEVELOPER` and `SUPER_ADMIN` system identities. It provides quarterly role recertification snapshots, a database-generated access/security event queue, and a two-person recovery-evidence submission/verification workflow. It does not automatically inspect or restore Supabase backups, detect all failed sign-ins, or certify security compliance. Refer to the repository-level [SLFA European Assurance Baseline](../SLFA-EUROPEAN-ASSURANCE-BASELINE.md) for the exact scope and remaining acceptance requirements.

Database source: the Assurance Centre's versioned SQL is stored in `finance-development/database/20261129113000_security_access_recovery_assurance.sql`. The live project migration history records the already-applied database changes; the GitHub Pages workflow deploys the frontend only and never executes SQL.

## Resend staff invitation delivery

The Access Management screen now supports sending and resending staff invitation emails. Only the Platform Owner, SUPER_ADMIN or active Finance Administrator can send an invitation. The invitee must register with the exact invited email address; the email does not grant access by itself.

Configure the Finance project's Edge Function Secrets with:
- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL`
- `RESEND_WEBHOOK_SECRET`

Use a verified sender domain in Resend. The sender function is `finance-send-staff-invitation`; the signed delivery webhook is `slfa-invitation-delivery-webhook`.

Webhook endpoint:
`https://wjgbifrzbepoylsesovg.supabase.co/functions/v1/slfa-invitation-delivery-webhook`

Subscribe to `email.sent`, `email.delivered`, `email.delivery_delayed`, `email.bounced`, `email.complained`, `email.failed`, and `email.suppressed`. Do not commit Resend keys or webhook secrets to this repository.
