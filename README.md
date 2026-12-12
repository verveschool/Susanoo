# VerveSchool Workspace

Susanoo is the authenticated internal hiring workspace. The Next.js app uses a Supabase publishable key and each signed-in user's access token, never a service-role key. Role membership and database policies enforce scope; changing the selected workspace view does not confer access.

## Access

An administrator provisions the account and assigns its verified UUID to public.workspace_members with the appropriate role:

- Executive: hiring and action records, scout directory, explicit partner release/revocation and approved commercial-context metadata.
- Scout: own/scoped submissions, candidates, interviews, placements, assigned actions, messages and assessments. Shared hiring requirement/criterion context only.
- Partner: own partner/requirement context and explicitly released candidate name, role and stage snapshots only. No internal candidate contacts, trackers, assessments, outcomes, actions or commercial context.
- Unprovisioned or revoked: no operational rows.

## Environment separation

Production hiring operations are already authenticated and persistent. Preview and development must not default to the production data project.

| Environment | Configuration |
| --- | --- |
| Vercel production | Existing production project integration retained; ensure VERCEL_ENV=production is available. |
| Preview / local pilot | WORKSPACE_DATA_MODE=synthetic, WORKSPACE_SUPABASE_URL, WORKSPACE_SUPABASE_PUBLISHABLE_KEY from an isolated test project. Known production origin rejected; synthetic banner remains. |
| Approved non-Vercel production | Explicit WORKSPACE_DATA_MODE=production and approved URL/public key in production runtime. |
| Unconfigured | Sign-in/data unavailable; no sample rows or fake live totals. |

Use a publishable or legacy anon key, never a secret/service-role key. No real records belong in synthetic/preview projects.

## Review workflow (not yet launched)

The new additive migration adds contextual versioned actions, stage-specific outcomes/corrections, requirement state history, role-bound assessment criteria/evidence, separate legal entities/agreement versions, versioned commercial-rule transcription, explicit placement-to-agreement links and release/create audit events. Earlier tracker values remain; missing context is unknown. A data-free readiness RPC gates the enhanced UI. Until installed, legacy screens remain available and the limitation is labelled.

Financial posting, tax calculations and reconciliation are not connected. Finance displays unavailable stages (not zero); synthetic mode contains a read-only lineage example. See [Hiring workflow](HIRING-WORKFLOW.md) for the stage definitions and reporting rules, and [Implementation review](IMPLEMENTATION-REVIEW.md) for launch gates. Old SQLite store and draft SQL remain development references only.

## Development and isolated QA

Use Node 24. Run npm ci, npm test and npm run build. Tests exercise migrations, action/version/outcome and role boundaries locally using PGlite and the existing SQLite model.

For a local browser walkthrough, first run: node tests/fixtures/browser-backend.mjs

In a separate terminal launch npm run dev with WORKSPACE_DATA_MODE=synthetic, WORKSPACE_SUPABASE_URL=http://127.0.0.1:54324 and WORKSPACE_SUPABASE_PUBLISHABLE_KEY=fixture-only.

Fictional accounts: executive@example.test, scout-a@example.test, scout-b@example.test, partner-a@example.test, partner-b@example.test, unprovisioned@example.test. Fictional password: synthetic-only-test. The loopback fixture adapter applies migrations to a disposable database and persists through refresh but resets on restart. It is deliberately a narrow REST adapter, not real Supabase Auth/PostgREST. Never deploy it or reuse its accounts on live infrastructure.

## Deployment safety

Do not apply an unapproved migration or import real records. Validate against an isolated hosted pilot, obtain revised workflow taxonomy and role approval, confirm backup/restore and environment separation, then coordinate migration and application cutover with rollback. Financial definitions, sources, access and reconciliation require separate owner sign-off.
