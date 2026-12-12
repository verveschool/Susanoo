# Verveschool hiring workflow

The hiring pipeline belongs to a candidate and a specific role. A candidate can be active for several roles at once. Each role has its own decisions, interview rounds and outcome history.

## Role lifecycle

| State | When to use it | Next states |
| --- | --- | --- |
| Draft | The role is proposed or the client brief still needs confirmation. | Open, Closed unfilled |
| Open | The client brief is confirmed and recruitment is active. Sourcing and interviews can run concurrently. | Paused, Filled, Closed unfilled |
| Paused | The client or team has paused recruitment. Record the reason and use a follow-up for the review owner and date. | Open, Filled, Closed unfilled |
| Filled | The client confirms all agreed openings are filled. Record if they were filled elsewhere. | Correct the record if inaccurate. Create a new requirement for new headcount. |
| Closed unfilled | The search ended with openings unfilled. Record the closure reason and source, including cancellation or a search that ended without a hire. | Draft if the same requirement reopens. |

Earlier Brief confirmed, Sourcing and Interviewing states display as Open in the current view. Earlier Cancelled and Unsuccessful states display as Closed unfilled. Original state changes stay visible in history. Requirements with no recorded state display as Not recorded. An executive confirms the initial state from the available evidence.

## Candidate milestones by role

| Stage | What to record |
| --- | --- |
| Internal screening | Screening decision against the role criteria. An assigned lead or an initial outreach attempt does not establish a screening result. |
| Internal shortlist | A documented Verveschool shortlist decision for this role. |
| Profile sent | Evidence that the profile was shared with the client for this role, including an external send where applicable. |
| Client shortlist | The client's explicit decision to advance the profile. A send, receipt acknowledgement, or an ambiguous tracker label requires clarification. |
| Interview | Capture the round when booking. Track attendance and round feedback separately. A scheduled or rescheduled slot, an interview held, and a documented advance are separate facts. Label any round the role uses, including additional or final rounds. |
| Final selection | An explicit client hiring decision. Passing a screening or interview round does not establish final selection. |
| Offer | Record issue and candidate response separately. A plan to send an offer, a letter of intent documenting selection, and an accepted offer can have different evidence. |
| Joining | Record the actual date once confirmed. An expected start belongs in a follow-up. Use the placement outcome for Joined, Did not join, or an unresolved result. Record later employment changes as post-joining outcomes. |

A stage can be skipped when the role genuinely skips it or the evidence starts later. Record the known stage with its event date, source and verification. Leave earlier milestones unasserted. Use Unknown for unresolved outcomes. Track pending client feedback, no response, ownership and deadlines in linked follow-ups. Use the relevant outcome and reason for rejection, withdrawal, cancellation or a missed interview. Retain prior evidence and use a correction when an assertion was inaccurate.

## Assignment and attribution

- Deduplicate intake before distribution. Treat Opportunity as a lead-queue eligibility rule for reassignment. Preserve existing ownership outside that eligible queue. Apply availability, workload and priority to each approved batch. Daily assignee lists and weights belong in the assignment decision.
- Assignment records who owns the work. Record outreach or meaningful notes under the actual author, with the candidate, date and source. Keep any documented shortlist contributor distinct from the decision-maker, note author and current assignee.
- Executives manage role lifecycle, placements and partner release. Scouts record screening, introduction, client decisions and interviews inside their assigned scope. Partners see their own hiring context and explicit release snapshots. Internal outcomes, notes and correction history remain private.

## Reporting

- For weekly contribution, count distinct candidates per author with dated outreach or notes in the reporting window. Assignment alone, a last-activity timestamp without an attributable event, or a change in the pipeline does not qualify. Report missing attribution or incomplete source coverage explicitly.
- For role shortlists, count each candidate once per role and shortlist type using the effective, documented decision and event date. Report internal shortlist and client shortlist separately. Show revisions as changes, with superseded assertions retained in history.
- Count interview bookings, held rounds and advances separately. Report final selections, offers issued, offers accepted and confirmed starts separately. Review conflicting or ambiguous legacy labels against their evidence. Flag pending decisions, stale evidence and missing outcomes with the documented owner and deadline where available.
- The current tracker-stage panel gives assigned submission counts grouped by tracker label. Reports that use the new structured milestones and weekly contribution still need event-based aggregation. Existing tracker labels and releases are kept as evidence; the migration does not backfill them as new decisions.

Validate the migration against an isolated database with representative history before rollout. Coordinate migration and app deployment because the app uses the new state codes and interview round grant. No reset or production migration is part of this change.
