import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/20261213010000_candidate_portfolio.sql", import.meta.url), "utf8");
const editor = readFileSync(new URL("../app/candidate-profile.tsx", import.meta.url), "utf8");
const action = readFileSync(new URL("../app/operations.ts", import.meta.url), "utf8");
const workspace = readFileSync(new URL("../lib/workspace.ts", import.meta.url), "utf8");

test("candidate portfolio migration is additive and preserves candidate identity", () => {
  assert.match(migration, /alter table public\.candidates/);
  assert.match(migration, /add column if not exists total_experience/);
  assert.match(migration, /add column if not exists expected_ctc/);
  assert.match(migration, /add column if not exists skills text\[\]/);
  assert.match(migration, /add column if not exists preferred_locations text\[\]/);
  assert.doesNotMatch(migration, /drop table|truncate table|delete from public\.candidates/i);
});

test("portfolio writes are restricted to executives and the candidate's owning scout", () => {
  assert.match(migration, /create policy update_candidate_portfolio/);
  assert.match(migration, /m\.role='executive'/);
  assert.match(migration, /m\.role='scout'/);
  assert.match(migration, /s\.candidate_id=candidates\.id and s\.scout_id=m\.scout_id/);
  assert.doesNotMatch(migration, /role='partner'/);
});

test("portfolio editor exposes job-relevant fields without partner access", () => {
  for (const field of ["city","current_company","current_title","total_experience","education","graduation_year","current_ctc","expected_ctc","skills","industries","preferred_locations","work_mode","employment_status","resume_url","portfolio_url"]) {
    assert.match(editor, new RegExp('name="' + field + '"'));
  }
  assert.match(action, /member\.role === "partner"/);
  assert.match(workspace, /candidate_portfolio_version/);
});

test("profile updates validate numeric ranges and accept only HTTPS profile links", () => {
  assert.match(action, /Number\.isFinite\(n\)/);
  assert.match(action, /new URL\(raw\)\.protocol === "https:"/);
  assert.match(action, /graduation\.length|\^\\d\{4\}\$/);
});
