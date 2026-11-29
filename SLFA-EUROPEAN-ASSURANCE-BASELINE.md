# SLFA National Teams and Finance Systems — European Assurance Baseline

Assessment date: 29 November 2026  
Systems in scope: SLFA National Teams Operations Management and SLFA Finance & Development Project Management  
Delivery owner: Koroma Leone Tech

## Purpose and legal boundary

This is an engineering and governance baseline informed by European and internationally recognised good practice. It is not a legal opinion, independent audit, certification, accreditation, or declaration that either application is compliant with every European law.

The two Supabase projects are deployed separately in the EU West (Ireland) region. EU hosting does not by itself make the Sierra Leone Football Association subject to every EU law. GDPR territorial scope depends on the facts in Article 3, including whether processing is carried out in the context of an EU establishment or relates to offering services to people in the EU or monitoring their behaviour there. The hosting provider's own processor obligations and the SLFA controller's obligations need a documented legal assessment.

## Reference framework

| Framework | How it is used here | Status |
|---|---|---|
| GDPR (Regulation (EU) 2016/679) | Privacy principles, purpose limitation, data minimisation, retention, security, data subject rights and special-category data safeguards where applicable | Design reference; applicability and lawful basis require SLFA legal review |
| ISO/IEC 27001:2022 | Information security management system, risk treatment, accountability, access control, incident management and continual improvement | Not certified; an SLFA-owned ISMS and independent audit are still required |
| OWASP ASVS 5.0 | Verifiable application security requirements and security testing baseline | Partial engineering controls; full requirements-based verification pending |
| WCAG 2.2 AA | Accessibility for keyboard, focus, labels, contrast, forms and assistive technology | Not audited; manual and automated accessibility testing pending |
| NIS2 Directive (EU) 2022/2555 | Scope-based cybersecurity governance reference only | Applicability must be determined by entity type, size, sector and jurisdiction; not assumed |
| EU public-finance control principles | Segregation of duties, documented approvals, conflict-of-interest management and audit trails | Good-practice benchmark; not asserted as legally binding on SLFA |

## Controls implemented and verified on 29 November 2026

### Shared platform and database controls
- The two applications use separate Supabase projects and separate databases.
- Both projects are confirmed ACTIVE_HEALTHY in EU West (Ireland).
- Row-level security is enabled on every public application table: 26 of 26 National Teams tables and 30 of 30 Finance tables.
- All public-schema foreign keys now have a supporting index; a catalog check found zero uncovered foreign keys in either database.
- Redundant SELECT policies that repeated identical ALL-policy conditions were removed. Remaining multiple-permissive-policy notices are intentional: maker-checker update paths and the developer/self profile-read split.
- User permissions are checked against server-side profile and active application-role records. The new role-check helper requires the account profile to be Active and the module grant to be ACTIVE.
- Sensitive permissions are not granted solely because an account is the platform developer or a general system administrator.
- Sensitive audit events now use allow-listed metadata payloads for new events; free-text clinical notes, safeguarding descriptions, travel-document references and evidence paths are not copied into newly generated audit payloads.
- Historical audit rows written before this change may still contain full old/new JSON values. Their access is now restricted by table category and should remain subject to retention review.
- No service-role key is required in the public frontend. Browser clients use publishable credentials and rely on RLS.
- Current performance-advisor results: zero uncovered foreign keys; 41 National Teams and 37 Finance indexes are not yet used (expected on newly created, low-activity databases and retained pending production workload evidence). Remaining multiple-policy warnings are limited to intentional maker-checker/profile-read combinations (2 National Teams and 5 Finance findings).
- Account invitations and access states remain separate for the two applications.

### Security, Access and Recovery Assurance Centre — added 29 November 2026
- Each application now has its own slfa_access_reviews, slfa_recovery_exercises and slfa_security_events tables with RLS enabled. No assurance records are shared between the two databases.
- Only active DEVELOPER and SUPER_ADMIN system identities can access the assurance tables or read the app-specific access roster. The roster RPC is SECURITY INVOKER, and profile-read access for assurance administrators is consolidated into one RLS policy.
- Quarterly access-review snapshots record the subject, assigned role, profile/access state, cycle, decision and rationale. A reviewer cannot review their own access. Decisions are immutable once recorded; amend and revoke are governance recommendations and do not silently change application permissions.
- Database triggers record allow-listed metadata for profile privilege/status changes, application role grants/updates/removals, invitations, access-review decisions and recovery-exercise submissions. Sensitive free text, email addresses, evidence paths and clinical content are not copied into the event metadata.
- Security event details are immutable. Events follow open → acknowledged → resolved, and closure requires a resolution note.
- Recovery exercises record backup verification, restore tests, disaster-recovery drills and incident-response exercises, including evidence references and target/measured RPO/RTO. Submission and verification are separate actions; the submitter cannot verify their own record.
- The feature is an assurance register, not a real-time infrastructure monitoring service. Authentication failures, password-risk checks, Supabase service health, provider backup status and automated recovery are not fed into the page. These must be checked in Supabase project logs and provider settings.
- The dashboard does not create backups, execute restores, prove a successful restoration, revoke user access automatically, or certify an external control framework. It records evidence supplied and independently checked by authorised users.
- Verification after deployment: all 3 new tables have RLS enabled in each database; the access-roster function is SECURITY INVOKER; 5 metadata-capture triggers are installed per database. The Supabase security advisor now reports only the existing leaked-password-protection warning in each project.


### National Teams Operations
- Clinical notes are restricted to an active NT_MEDICAL_OFFICER role.
- Medical-clearance records are restricted to an active NT_MEDICAL_OFFICER role.
- Travel-document records are restricted to active NT_SYSTEM_ADMIN and NT_LOGISTICS_OFFICER roles.
- Safeguarding cases are restricted to an active NT_SAFEGUARDING_LEAD role. This role is supported by both role constraints and the user interface.
- The developer interface does not list those protected record modules.
- Audit-log visibility for medical, safeguarding and travel-document events is separated by record category and approved role.
- Audit triggers for sensitive data use reduced allow-listed metadata rather than copying confidential free text or document references.

### Finance & Development
- Budget, procurement and journal approval policies already enforce separate submitter and approver identities for the protected approval transitions.
- Payment-request policies require a different executive approver from the requester.
- Internal audit findings are visible to Finance Admin, Internal Auditor and Executive Approver roles. Create and update permissions are limited to the active INTERNAL_AUDITOR role; there is no delete policy.
- The user interface makes audit findings read-only for roles other than Internal Auditor and hides them from the platform developer view.
- New audit events for internal audit findings store a restricted metadata subset, not the full finding or recommendation text.

## Outstanding work — required before institutional production acceptance

### Priority 0 — security, privacy and resilience
1. Security advisors still report leaked-password protection disabled in both Auth projects. Supabase currently documents this feature as Pro plan and above; when either project is on the Free plan, it cannot be enabled until upgrade. Apply the strongest available minimum-length and character rules now, then enable the Have I Been Pwned check after a plan upgrade. This is an Auth setting, not a database migration.
2. Require MFA for platform owner and privileged SLFA accounts; document recovery and break-glass procedures.
3. Define the controller/processor relationship, lawful bases, purpose register, privacy notices, retention schedules, deletion/rectification procedures and cross-border processing terms. Obtain legal approval before entering real player, medical, safeguarding, passport or bank data.
4. Assess whether a Data Protection Impact Assessment is required, especially for health, minors, safeguarding and other high-risk processing, where GDPR applies.
5. Test each RLS policy with separate synthetic accounts for every operational role, including suspended/revoked accounts, direct API requests and attempts to read another role's records. SQL catalog review alone is not an acceptance test.
6. Perform independent penetration testing, dependency and secret scanning, vulnerability remediation and release sign-off.
7. Configure and evidence backups, point-in-time recovery where available, restore exercises, RPO/RTO targets, incident response and disaster recovery.
8. Complete sensitive-document upload controls with classification, file type/size limits, malware scanning, versioning, signed access, retention and download audit. Existing photo uploads do not complete this control.
9. Define append-only audit retention, export, monitoring and administrative access procedures. The current database log is protected by application policies but is not a separately certified immutable archive.
10. Complete operational incident, breach-notification, supplier, access-review and staff-training procedures.

### Priority 1 — National Teams operations
- Complete eligibility evidence review, document validity checks, duplicate identity handling and approval history.
- Complete squad publication and call-up deadlines, responses, withdrawal and replacement approvals.
- Add clinically governed concussion and return-to-play protocols, emergency procedures and access to only the minimum necessary medical clearance summary for non-medical roles.
- Complete child safeguarding case intake, referral, case ownership and independent oversight processes, including a named, trained safeguarding lead.
- Complete travel approval, itinerary, visa/passport expiry and emergency contact workflows.
- Complete equipment stocktake and transaction reconciliation.
- Run end-to-end user acceptance tests using synthetic players and staff.

### Priority 1 — Finance & Development
- Complete procure-to-pay with quotation evaluation, conflict declarations, purchase order approval, goods receipt, invoice matching and exception escalation.
- Complete payment batch control and bank/cash reconciliation; do not enable direct banking until SLFA approval and security review.
- Complete budget revision approval and commitment/available-balance calculations.
- Complete general ledger period close, posting locks, reversal workflow, trial balance and financial statements.
- Complete grants and restricted-fund reporting, fixed-asset depreciation and supplier due diligence.
- Obtain SLFA finance/legal review of local Sierra Leone accounting, tax, procurement and statutory reporting requirements.
- Test maker-checker controls and financial reports with synthetic transactions and independent finance/audit users.

### Priority 2 — usability and accessibility
- Complete relationship pickers instead of raw UUID entry, search, filters, pagination and controlled exports.
- Test WCAG 2.2 AA: keyboard-only operation, focus visibility, screen-reader labels, contrast, error identification, status announcements, zoom and small-screen operation.
- Complete user training, SOPs, approval delegation matrices and signed SLFA acceptance.

## Release acceptance evidence

A system should not be labelled European-standard compliant or production accepted until SLFA has:
- Approved the legal and privacy position and data governance documents.
- Approved role and approval matrices.
- Completed documented role-by-role RLS and workflow tests.
- Completed independent application security assessment and remediation.
- Demonstrated successful backup restoration and incident response.
- Signed off finance, medical, safeguarding and operations user acceptance.
- Approved accessibility and usability test evidence.
- Approved support, monitoring, service ownership and change-management procedures.

## Official references

- GDPR text, Article 3 and territorial scope: https://eur-lex.europa.eu/eli/reg/2016/679/oj
- European Commission — GDPR application: https://commission.europa.eu/law/law-topic/data-protection/rules-business-and-organisations/application-gdpr/who-does-gdpr-apply_en
- ISO/IEC 27001:2022: https://www.iso.org/standard/27001
- OWASP Application Security Verification Standard: https://owasp.org/www-project-application-security-verification-standard/
- W3C Web Content Accessibility Guidelines (WCAG) 2.2: https://www.w3.org/TR/WCAG22/
- NIS2 Directive: https://eur-lex.europa.eu/eli/dir/2022/2555/oj
- European Commission Financial Regulation (EU, Euratom) 2018/1046: https://eur-lex.europa.eu/eli/reg/2018/1046/oj

---
**Assurance statement:** As of 29 November 2026, targeted database and application hardening described above has been implemented. The systems remain in a pre-acceptance state until the outstanding legal, security, resilience, accessibility, workflow and role-based acceptance activities are evidenced and formally approved by SLFA.
