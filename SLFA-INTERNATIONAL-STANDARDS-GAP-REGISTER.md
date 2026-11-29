# SLFA Applications — International Standards Gap Register

Audit date: 29 November 2026
Scope: National Teams Operations Management and Finance & Development Project Management.
Purpose: Prioritised product and control backlog. This is a gap assessment, not a certification or legal compliance opinion.

## Current verified baseline

### National Teams application
The current interface and database cover teams, player records, staff, camps/events, call-ups, travel/logistics, medical clearances, clinical notes, equipment, access invitations and audit trail. The current screens use a generic record editor and list view. Some relationships are entered as raw UUID values.

### Finance & Development application
The current interface and database cover chart of accounts, budgets and budget lines, suppliers, procurement requests/items/approvals, development projects/milestones, double-entry journal entries/lines, access invitations and audit trail. The current screens use a generic record editor and list view. Some relationships are entered as raw UUID values.

## Priority 0 — Required before live institutional use

### Shared platform controls
- Replace generic CRUD-only experience with role-aware task queues, clear statuses, validation, confirmation and error recovery.
- Add searchable/filterable lists, pagination, exports with access checks, and accessible responsive forms.
- Replace raw UUID inputs with relationship pickers showing human-readable names.
- Add document upload, versioning, access classification, retention and download audit for sensitive evidence.
- Add approval history, reason/comment, timestamps, actor identity and immutable audit evidence for sensitive state changes.
- Add account lifecycle controls: invite, activate, suspend, revoke, role review and periodic access recertification.
- Add notification preferences, in-app alerts, email delivery status and deadline reminders.
- Add operational dashboards and scheduled management reports.
- Add backup/restore evidence, incident register, disaster-recovery runbook and recovery exercises.
- Add security tests for every role, row-level policy tests, session expiry/revocation checks and secret scanning.
- Enable breached-password protection and review MFA requirements for privileged roles.
- Add data export/retention/deletion policies and privacy notices approved by SLFA.

### National Teams — priority football operations
- Player identity and eligibility dossier: verified identity/nationality, date-of-birth evidence, parent/guardian consent for minors, document expiry and eligibility review history.
- Squad management: squad lists by age/gender/team, player availability, injury/return-to-play status, duplicate identity checks and selection history.
- Call-up workflow: issue/acknowledge/decline, deadlines, withdrawal reasons, replacement history and approved final squad list.
- Medical governance: restricted clinician notes, clearance decision and expiry, emergency contacts, allergy/medication alerts, concussion protocol workflow and return-to-play clearance. Never expose diagnoses to non-medical roles.
- Safeguarding: confidential concern intake, restricted case access, designated safeguarding lead, risk assessment, referral/action log, case status and survivor-centred access safeguards.
- Camp/event operations: attendance, accommodation/rooming, transport manifests, training schedule, meal/dietary requirements and incident reporting.
- Travel readiness: passport/visa document checklist, expiry alerts, itinerary, ticket and accommodation references, emergency contact sheet and travel approval.
- Performance and welfare: fitness/physical testing, workload, training attendance and player welfare check-ins, with medical separation.
- Equipment lifecycle: stock receipts/issues, assignment, condition, maintenance, loss and stocktake.
- Team administration reports: squad availability, call-up response, medical clearance summary (minimum necessary data), travel readiness and camp attendance.

### Finance & Development — priority financial governance
- Multi-year and programme budgets with controlled revisions, budget-line ownership, commitments and available-balance calculations.
- End-to-end procurement: requisition, specification, quotations/bids, evaluation scoring, conflict declarations, approval thresholds, purchase order, goods receipt, invoice matching and supplier performance.
- Payments and cash management: payment requests, payment batches, bank/cash accounts, reconciliation, supporting documents and payment status. No direct banking integration until formally approved.
- Fixed assets and inventory: asset register, tagging, custodian, location, depreciation policy, impairment, disposal and stocktake.
- Grants/funding management: donor agreements, restricted funds, conditions, disbursement schedules, eligible expenditure, reporting deadlines and grant balances.
- Project delivery: results framework, indicators, baseline/target/actual, milestones, risks/issues, change requests, evidence and donor reports.
- Accounting controls: period close, journal approval, posting locks, reversal entries, trial balance, general ledger, income/expenditure, balance sheet and cash-flow reporting.
- Tax/statutory reporting configuration for applicable Sierra Leone requirements, subject to review by SLFA finance/legal advisers.
- Vendor due diligence: registration evidence, bank detail verification, beneficial ownership/conflict declarations, sanctions screening where applicable and periodic revalidation.
- Fraud, bribery and conflict-of-interest declarations, exception reporting and whistleblowing referral workflow with restricted access.

## Priority 1 — Institutional maturity
- Board/Executive dashboards and scheduled packs.
- Risk register with owner, inherent/residual rating, treatment and review date.
- Compliance obligations register and policy acknowledgements.
- Internal audit plans, findings, recommendations and remediation tracking.
- Document templates, approval delegations and configurable monetary thresholds.
- Data quality checks, duplicate detection and controlled bulk import.
- Integration readiness for FIFA Connect/FIFA systems, banking, email and accounting exports only after API access, legal basis and data-sharing agreements are confirmed.

## International reference points

This backlog is informed by FIFA's current legal and governance materials, FIFA's compliance programme (risk assessment, policies/controls, monitoring and training), FIFA safeguarding principles, FIFA health and medical guidance, and CAF's General Secretaries' Handbook describing association functions including national-team administration, finance, procurement, governance and football operations.

References:
- FIFA Rules & Reports: https://inside.fifa.com/en/legal/documents
- FIFA Compliance Programme: https://inside.fifa.com/legal/compliance/compliance-program
- FIFA Safeguarding and Child Protection: https://inside.fifa.com/human-rights/fifa-guardians
- FIFA Health & Medical: https://legal.fifa.com/health-and-medical
- CAF General Secretaries' Handbook: https://store.cafonline.com/media/ye3dm51m/caf-gs-handbook-en-v3_compressed.pdf

## Important boundaries

- This project is not FIFA Connect and must not claim official FIFA/CAF certification or replace mandatory FIFA/CAF systems.
- International requirements change; before production adoption, SLFA legal, finance, medical and safeguarding leads must approve policies, data fields, retention periods and approval limits.
- Medical, child-protection, identity and financial data require least-privilege access and documented lawful handling.
- Do not use live player medical, child, identity or bank data in testing. Use synthetic test records.
- No feature should bypass existing row-level security, developer-owner separation, medical confidentiality or finance maker-checker controls.

## Delivery sequence

1. Shared UX, relationship pickers, search, reporting, document/evidence controls and security test harness.
2. National Teams eligibility, squad/call-up workflow, medical governance and safeguarding.
3. Finance procurement-to-payment, grant controls, fixed assets and financial statements.
4. Risk/compliance, internal audit, institutional dashboards, backup/restore and UAT.
5. Formal SLFA acceptance, role training and operational handover.

Each phase requires a reviewed database migration, RLS tests, frontend validation, deployment verification and user-acceptance tests. Do not mark a phase complete until those checks pass.
