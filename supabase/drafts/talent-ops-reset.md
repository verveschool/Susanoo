# Talent Ops: operational reset and activity foundation

Status: draft for isolated development. Nothing in this directory should be applied to production until the database and migration history are inspected, a backup is verified and the application is tested.

## Retain
Use existing candidates, scouts, workspace_members, partners, requirements, submissions, interviews, placements and actions. Keep membership provisioning and role boundaries. Do not reset authentication or replace the workspace. Preserve all commercial/placement evidence according to retention requirements.

## Read-only preflight
Run as an authorized administrator against the intended workspace project only. First verify the project identity, table/column inventory, row-level policies, and versioned migration history. These aggregate-only queries are based on the versioned schema; reconcile unexpected tables or columns before running the second query.

```sql
select table_name, column_name, data_type, is_nullable
from information_schema.columns where table_schema='public'
order by table_name, ordinal_position;

select 'candidates' as relation, count(*) from public.candidates
union all select 'submissions', count(*) from public.submissions
union all select 'requirements', count(*) from public.requirements
union all select 'partners', count(*) from public.partners
union all select 'interviews', count(*) from public.interviews
union all select 'placements', count(*) from public.placements
union all select 'actions', count(*) from public.actions
union all select 'workspace_members', count(*) from public.workspace_members
union all select 'scouts', count(*) from public.scouts
union all select 'partner_releases', count(*) from public.partner_releases
union all select 'scout_messages', count(*) from public.scout_messages;

select coalesce(display_stage,'Not recorded') as stage, count(*)
from public.submissions group by 1 order by 2 desc;
```

## Clean import
1. Establish a restricted, verified backup of the existing workspace and an export of the selected operational source, including available comments and their original authors and timestamps. Test a restore before any removal.
2. Inventory existing imports and identify historical, duplicate and active records. Do not infer activity from record modification or assignment timestamps.
3. Separate candidate intake from role-specific submissions: candidate identity/contact, city, acquisition source, assigned scout, intake state, follow-up; requirements carry partner, role and open/closed state. Submission represents a candidate considered for a specific requirement.
4. Stage current leads with stable external source IDs and normalized phone/email. Review ambiguous matches, shared phone numbers, missing fields and collisions rather than merging by name. Preserve distinct scouts with similar names and preserve ownership where verified.
5. Import current open candidate work, active requirements, pending interviews, shortlists, open actions, and placement evidence needed for ongoing obligations. Archive stale imported history out of active views without hard deletion. No arbitrary date cut-off: active status and commercial relevance determine eligibility.
6. Do not invent a role from a partner label. Map known requirements from role trackers, and hold unresolved candidates in intake. Keep raw source status and its source reference. Unknown or conflicting values go to a review queue. A historical call result is not a new activity.
7. Run the import twice in staging; the second run must create no duplicate records. Reconcile counts, identity/owner mapping, missing statuses, follow-ups and source records. Pilot before freezing the old source. Keep a rollback path and make the production cutover explicit.

## Activity
The companion candidate_activity SQL draft covers append-only, explicitly recorded call attempts, messages and notes. A timestamp and authenticated actor are assigned on the database side. Call outcomes are explicit; notes are not calls. No import backfill is implied. This is not proof that a recorded call actually took place, and is not automatic telephony integration.

Next: implement candidate intake fields and workspace UI, stage/assignment and interview changes as separate atomic audited operations, linked follow-ups with owners and due dates, and an import preview. Stage changes must write before/after values and an actor in the same transaction, not be inferred from a snapshot or manually entered activity label. Keep administrative/import events separate from outreach.

Report distinct candidate IDs with documented outreach or notes in a half-open time interval [start,end), in Asia/Kolkata. Per scout counts are distinct within actor_scout_id, total is distinct across actors, and executive activity is separate; do not sum scout counts to obtain the overall total. Example query after the draft is approved and applied:

```sql
select actor_scout_id, count(distinct candidate_id) as distinct_candidates
from public.candidate_activity
where recorded_at >= :start_utc and recorded_at < :end_utc
group by actor_scout_id;
```

Use actual UTC parameters from the reporting window. Distinguish no recorded activity from incomplete coverage. For legacy evidence, keep original event dates and provenance separately until verified; exclude imported snapshot changes from new activity.

## Acceptance gates
- Verify schema and grants in the intended database; test all changes using an isolated project.
- Scout can write activity for an accessible candidate and read only their own authored events; executive can report across the team; partner, anonymous and unprovisioned users cannot read or write candidate activity.
- Client cannot forge actor/scout or recorded time. Retry with the same request ID must not create duplicate events. Authenticated clients cannot edit/delete events.
- Reassignment does not rewrite event attribution. Multiple calls on one candidate count once in distinct-candidate metrics; assignment and import do not count as outreach.
- Backup restore, import reconciliation, missing-data review, no unintended partner exposure, security advisor checks, UI tests, and migration rollback verification precede cutover.
- No production DDL, hard deletion, deployment or source switch until these gates are passed.
