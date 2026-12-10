# Operational workflow implementation - review branch

## Baseline and scope

The earlier Phase 3 design was a synthetic demo and local SQLite reference. The current deployed main branch (046264e) instead uses authenticated Supabase REST operations. Partners, candidates, requirements, submissions, interviews/calendar, placements, scout directory/messages and explicit release snapshots are retained. The current source did not expose the previous local action/outcome/finance model in the actual UI.

**Review implementation, not a production release.** No hosted database migration, account provisioning, real-data import, finance posting, production settings or deployment changes were made. The owner will provide a revised workflow taxonomy; the existing Phase 3 categories are provisional until reviewed.

## Changed surfaces

| Surface | Implementation |
| --- | --- |
| Overview and action queue | app/overview.tsx, app/action-queue.tsx: scope and current counts, sorted due/review queue, owner, reason, next step, status, financial stages, drill-down. |
| Action detail | app/workflow-forms.tsx, app/workflow-mutations.ts: linked record, owner, due date, rationale, next step, source/evidence; blocked/terminal validation, stale-version protection, immutable history. |
| Hiring detail | app/record-detail.tsx, lib/operational-records.ts: requirement status and history; candidate consideration, introduction, hiring decision, interview and placement outcome assertions/corrections. |
| Assessment | Requirement-specific criteria, evidence/observation, review date/actor, limitations and reasoned recommendation; correction chain, no unexplained score. |
| Partner context | app/partner-context.tsx: owner history, separate legal entities and agreement versions, source/evidence, linked requirements/placements. No implied contract or fee entitlement. |
| Agreement rules and placement lineage | app/agreement-rules.tsx, app/placement-agreement.tsx: private, version-specific fee basis, qualifying and due events/periods, replacement eligibility/remedy/exclusions, introduction and billing/tax notes; immutable corrections and verified placement-to-agreement link. No universal defaults or financial posting. |
| Finance / collections | app/finance.tsx, lib/finance-example.mjs: live feed unavailable pending reconciliation; read-only synthetic INR trace. |
| Navigation / resilience | Mobile menu with keyboard Escape/focus, labelled quick destinations, safe bottom spacing, loading/error/permission/unconfigured states. Shared tokens match website. |
| Persistence / security | Additive migration 20261209201127_workspace_operational_workflows.sql with limited grants, existing identity-based RLS, private audited triggers, append-only corrections, FKs and reason checks. Backend config separates preview/local from known live project. |

## Provisional catalog

The exact category codes are in lib/workflow.mjs; the migration reason function is tested against that catalog. Update both together before release and retest when the owner provides the revised taxonomy.

- Action states: Open, In progress, Blocked, Completed, Cancelled, Failed. Blocked requires blocker, responsible party and review date. Closed requires reason, factual outcome and verification. Reported needs source; confirmed also needs evidence. Closed actions can reopen. The legacy complete flag becomes a closed-action compatibility projection after migration, not a success indicator.
- Requirements: Draft, Brief confirmed, Sourcing, Interviewing, Paused, Filled, Cancelled, Unsuccessful. Earlier unclassified records retain "Not recorded". Cancelled and unsuccessful can reopen as draft; explicit factual corrections append a new version.
- Outcomes: Successful, Unsuccessful, Cancelled, Withdrawn, Unknown. Stage and actual event date required. Other requires context. Follow-up needs an owner. Corrections target the same object/kind, supersede once and retain original facts. Multiple independent reports are not automatically merged or assigned blame.
- Catalogs: action, requirement, application (consideration), introduction, hiring decision, interview, placement. Common unknown/not confirmed/not provided/other. Commercial and collection catalogs remain development references only because live commercial records are unavailable.

## Data and authorisation

Actors derive from authenticated identity, not form fields. Membership controls roles and RLS. New exposed tables have limited grants and RLS. Scout scope applies to owned/linked records, executive only for requirement lifecycle, placement outcomes and commercial metadata writes. Partner views see only the existing own requirements and narrow released snapshots; a guard ties new release fields to a real submission and partner. Revoke events retain history and the UI checks that a row actually changed. Former scout snapshots are restricted on reassignment. Earlier imported values and missing original actor history are preserved, not invented.

Existing password authentication/provisioning and access-token cookie remain. No live sessions were tested. Hosted API exposure/roles, separate sessions and concurrency, account revocation, sensitive access logging/retention and backup/restore need pilot verification. Ordinary authenticated roles cannot rewrite audit history; database administrators remain privileged.

## Agreement-specific rule capture

A private agreement sample confirmed why the public headline fee cannot be treated as a universal calculation. Its actual contents are not included in source, fixtures or public materials. The rule snapshot captures a percentage in integer basis points, explicit currency (or unknown), fee basis and inclusions/exclusions, earning event and qualifying period/continuity, independently recorded payment due event and period, replacement start/duration and fee-earned dependency, eligible events/exclusions/remedy/refunds, introduction scope and window, prior-consideration evidence, billing disputes, tax and late-payment terms. Source/evidence, verification, actor and history are retained. Values stay null until transcribed. No rule is assumed executed or approved from the mere presence of a document or a brand.

An executive can explicitly link a placement to the applicable agreement version. The database checks the version's legal entity belongs to the placement partner, and corrections preserve the prior link. Agreement snapshots and placement links are executive-only, append-only and not an entitlement calculation. The signed-version evidence, accurate dates, approved accounting definitions and finance owner still govern further implementation.

## Finance readiness

Production values are unavailable, not zero. Do not infer from placements or tracker rows. Synthetic example: November 2026, INR, integer paise (illustrative only).

| Metric | Source required / meaning |
| --- | --- |
| Estimated | Estimates and applicable agreement basis; not earned or collectible. |
| Earned | Verified contractual entitlement and placement/agreement version. |
| Invoice before/after tax | Issued invoice lines, tax and gross amount. |
| Received | Verified receipt independent of allocation. |
| Allocated / unallocated | Net receipt-to-invoice allocation and remaining available receipt amount. |
| Adjustments | Signed credit/debit/reversal linked to invoice. |
| Open | In the example: gross plus adjustments less valid allocations. |

Existing SQLite tests exercise partial/duplicate/cross-currency/over-allocation and reversal/trace. They do not establish production finance integration or approve tax/fee rules.

## Rollout gates

1. Review the owner-supplied revised taxonomy, actual transitions, closure/reopen behavior, role matrix and approved candidate sharing material.
2. Verify current hosted schema/migrations/exposed relations; test migration and data preservation on an isolated sanitized pilot. Do not seed the live project.
3. Confirm fee/Net 30/replacement definitions from approved agreement material; identify finance owner, sources, tax, currency, reversal/allocation and reporting rules.
4. Test actual Supabase Auth/PostgREST, RLS via separate user sessions/direct API access, audit/retention and backup/restore. Coordinate migration/app cutover because legacy boolean completion writes are revoked after migration; retain a rollback plan.

## Verification

npm test covers legacy and new PGlite migrations plus existing SQLite behavioral references; npm run build includes TypeScript. Local browser walkthrough runs a loopback test-only REST adapter backed by the migrated PGlite DB. It verifies real local persistence across refresh but not hosted Supabase integration. Combined handover contains exact browser checks and screenshots.
