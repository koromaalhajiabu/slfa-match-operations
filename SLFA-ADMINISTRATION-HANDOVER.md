# SLFA Administration Handover Framework

## Purpose and authority

This framework separates SLFA operational administration from Koroma Leone Tech technical ownership and maintenance. It does not transfer GitHub repository ownership, Supabase organization ownership, database credentials, signing secrets, or the protected Koroma Leone Tech Platform Owner identity.

## Governance model

### SLFA institutional leadership
The SLFA appoints accountable business owners for each application, approves staff appointments and access, sets operational procedures, and accepts the handover after training and user-acceptance testing.

### SLFA National Teams System Administrator
Role: `NT_SYSTEM_ADMIN`.

Responsible for national-team operational users, team and player records, staff, events/camps, call-ups, travel, medical clearance workflows, equipment records, user access requests, and operational audit review. Access to clinical notes remains subject to the dedicated medical-role controls and applicable privacy rules.

### SLFA Finance System Administrator
Role: `FINANCE_ADMIN`.

Responsible for finance staff access, chart of accounts, budgets, procurement workflow, suppliers, projects, milestones, journal operations, and financial audit review. Financial maker-checker controls must remain in force: a user must not approve their own submitted transaction where the workflow requires separation.

### Koroma Leone Tech Platform Owner
Role: `DEVELOPER`, held by the protected developer identity.

Responsible for application code, deployment, database architecture, security controls, technical maintenance, backups/recovery engineering, incident response support, and approved upgrades. This role is not an SLFA operational approval role and should not be used to approve routine SLFA financial transactions.

## Separation of duties

- SLFA administrators manage operational users and day-to-day data within their application.
- Only the Platform Owner may appoint or replace the top-level SLFA System Administrator / Finance Administrator role through the application invitation workflow.
- SLFA administrators may invite operational staff in their own application, but cannot appoint another top-level administrator.
- Each staff member must use an individual account. Shared accounts are prohibited.
- Access must be removed or suspended promptly when a staff member leaves or changes duties.
- The Platform Owner must not routinely create, edit, or approve SLFA operational records except for documented support or recovery work.

## Appointment and onboarding procedure

1. SLFA provides a signed appointment/authorization naming the primary and backup administrator for each application.
2. The Platform Owner verifies each nominee's official work email and identity through an SLFA-authorized contact.
3. Each nominee registers or is invited using their own email and sets their own password. Passwords and recovery codes are never sent to Koroma Leone Tech.
4. The Platform Owner grants `NT_SYSTEM_ADMIN` in the National Teams project and `FINANCE_ADMIN` in the Finance project only to the formally approved nominees.
5. Each administrator signs in, confirms access, completes training, and tests the operational workflows.
6. SLFA and Koroma Leone Tech sign the handover acceptance record.

## Technical boundaries

The applications use separate Supabase projects and independent authentication/data stores:
- National Teams project: `bixmywzrxunoaukavndh`
- Finance project: `wjgbifrzbepoylsesovg`

The Platform Owner's technical credentials, Supabase secret/service-role keys, database connection strings, GitHub tokens, and deployment secrets must never be shared with SLFA users. Frontend publishable keys are not administrator credentials.

## Minimum handover acceptance tests

- Confirm the SLFA administrator can sign in to the correct application.
- Confirm administrator access to its approved modules and user-access functions.
- Confirm an operational user can access only their assigned role and modules.
- Confirm National Teams medical data is restricted to authorized medical roles.
- Confirm Finance approval and posting separation is enforced.
- Confirm audit records identify the acting user and time.
- Confirm suspended/revoked users lose application access after their session is refreshed or revoked.
- Complete a backup and restore test before live institutional use.
- Record known limitations, support contacts, escalation route, and maintenance windows.

## Operational support and change control

SLFA submits support requests and change requests through its designated institutional contact. Koroma Leone Tech assesses impact, schedules approved changes, tests them, deploys them, and records release notes. Emergency security work may be prioritized, with the SLFA notified as soon as practical.

## Handover record — pending SLFA nominations

The following details must be completed before access is assigned:

| Appointment | Full name | Official SLFA email | Appointment authorization | Status |
|---|---|---|---|---|
| National Teams System Administrator | Pending | Pending | Pending | Not appointed |
| National Teams Deputy Administrator | Pending | Pending | Pending | Not appointed |
| Finance System Administrator | Pending | Pending | Pending | Not appointed |
| Finance Deputy Administrator | Pending | Pending | Pending | Not appointed |

**Handover status:** Governance framework and database protections prepared. Operational administrator accounts have not been assigned because SLFA has not yet supplied authorized nominees. This is not a completed institutional handover until the nominees are appointed, tested, trained, and accepted by SLFA.
