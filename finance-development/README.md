# SLFA Finance & Development Project Management

Independent frontend and Supabase project for SLFA finance controls and development-project tracking.

- Public app path: https://koromaalhajiabu.github.io/slfa-match-operations/finance-development/
- Supabase project: https://supabase.com/dashboard/project/wjgbifrzbepoylsesovg
- Database: `wjgbifrzbepoylsesovg`, independent of National Teams and the League App.
- The browser uses only the Supabase publishable key.
- RLS and database workflow policies enforce access and approval boundaries.

## First Super Admin setup

1. Register the intended administrator from the app.
2. Verify the email if required by Supabase Auth.
3. Run `bootstrap-admin.sql` in the SQL Editor for this Finance project, replacing the placeholder email with the exact registered email.
4. Sign out and back in. The account should receive `SUPER_ADMIN` system role and `FINANCE_ADMIN` module access.

The SQL script is idempotent. Run it only for the intended administrator's verified Auth account.

## Current scope

Chart of accounts, budgets, suppliers, procurement requests, approval history, development projects, milestones, journal entries, staff invitations and audit history. Budget/procurement/journal workflow transitions are protected by database policies. Journal line entry and balanced posting workflow should be validated with SLFA finance users before financial go-live.

This is an initial connected operational frontend. Complete role-based UAT, attachment/evidence storage tests, invitation email delivery tests, backup/restore drills and independent security review before live financial operations.
