import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { hiringStages, outcomeReasons } from '../lib/workflow.mjs';

const uuid=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [exec, scoutA, scoutB, partnerA, partnerB, revoked] = [1,2,3,4,5,6].map(uuid);
const [scout1,scout2,company1,company2,role1,role2,candidate1,candidate2,submission1,submission2,interview1,placement1,legacy1,legacy2] = Array.from({length:14},(_,i)=>uuid(i+10));

test('operational migration preserves tracker data and enforces recorded workflow, correction and release boundaries', async t=>{
  const db=new PGlite();
  t.after(()=>db.close());
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;`);
  const dir=new URL('../supabase/migrations/',import.meta.url);
  const files=(await readdir(dir)).filter(f=>f.endsWith('.sql')).sort();
  const upgradeIndex=files.findIndex(file=>file.includes('workspace_operational_workflows'));
  assert.ok(upgradeIndex>=0);
  const upgrade=files[upgradeIndex];
  for(const file of files.slice(0,upgradeIndex))await db.exec(await readFile(new URL(file,dir),'utf8'));
  for(const id of [exec,scoutA,scoutB,partnerA,partnerB,revoked])await db.query('insert into auth.users values($1)',[id]);
  await db.query('insert into scouts(id,name) values($1,\'Synthetic scout A\'),($2,\'Synthetic scout B\')',[scout1,scout2]);
  await db.query('insert into partners(id,name) values($1,\'Synthetic Brand A\'),($2,\'Synthetic Brand B\')',[company1,company2]);
  await db.query("insert into workspace_members(user_id,role,scout_id,partner_id) values($1,'executive',null,null),($2,'scout',$6,null),($3,'scout',$7,null),($4,'partner',null,$8),($5,'partner',null,$9)",[exec,scoutA,scoutB,partnerA,partnerB,scout1,scout2,company1,company2]);
  await db.query("insert into requirements(id,title,partner_id) values($1,'Sales specialist',$3),($2,'Support associate',$4)",[role1,role2,company1,company2]);
  await db.query("insert into candidates(id,name,scout_id) values($1,'Synthetic Candidate A',$3),($2,'Synthetic Candidate B',$4)",[candidate1,candidate2,scout1,scout2]);
  await db.query("insert into submissions(id,candidate_id,requirement_id,scout_id,source_stage) values($1,$3,$5,$7,'r1 select'),($2,$4,$6,$8,null)",[submission1,submission2,candidate1,candidate2,role1,role2,scout1,scout2]);
  await db.query("insert into interviews(id,submission_id,scheduled_on) values($1,$2,'2026-11-20')",[interview1,submission1]);
  await db.query("insert into placements(id,submission_id,joined_on) values($1,$2,'2026-11-21')",[placement1,submission1]);
  await db.query("insert into actions(id,title,complete) values($1,'Legacy open',false),($2,'Legacy completed',true)",[legacy1,legacy2]);
  await db.exec(await readFile(new URL(upgrade,dir),'utf8'));
  async function who(id){await db.exec('reset role; set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);}
  await who(exec);
  assert.deepEqual((await db.query('select status,reason,owner_team from actions order by id')).rows,[{status:'open',reason:null,owner_team:null},{status:'completed',reason:null,owner_team:null}]);
  assert.equal((await db.query('select display_stage from submissions where id=$1',[submission1])).rows[0].display_stage,'Selected in round 1');
  assert.equal((await db.query('select * from workspace_action_history')).rows.length,0);
  assert.equal((await db.query('select * from workspace_requirement_states')).rows.length,0);
  assert.equal((await db.query('select * from workspace_requirement_current')).rows.length,0);
  for(const kind of ['action','requirement','application','introduction','hiring_decision','interview','placement']){
    for(const reason of outcomeReasons[kind])assert.equal((await db.query('select public.workspace_valid_reason($1,$2) as valid',[kind,reason])).rows[0].valid,true);
    assert.equal((await db.query('select public.workspace_valid_reason($1,$2) as valid',[kind,'invention'])).rows[0].valid,false);
  }
  const id=uuid(80);
  await assert.rejects(db.query("insert into actions(id,title) values($1,'Missing details')",[id]),/needs an owner/i);
  await who(scoutA);
  await assert.rejects(db.query("insert into actions(id,title,scout_id,due_on,reason,next_step,related_submission_id) values($1,'Cross-scout action',$2,'2026-12-15','Reason','Next',$3)",[id,scout1,submission2]),/not available/i);
  await db.query("insert into actions(id,title,scout_id,due_on,reason,next_step,related_submission_id,source) values($1,'Confirm interview',$2,'2026-12-15','Await feedback','Call employer',$3,'Synthetic tracker')",[id,scout1,submission1]);
  assert.equal((await db.query('select version,created_by from actions where id=$1',[id])).rows[0].created_by,scoutA);
  await assert.rejects(db.query("update actions set complete=true where id=$1",[id]),/permission/i);
  await assert.rejects(db.query("update actions set status='blocked',version=1 where id=$1",[id]),/blocker/i);
  await db.query("update actions set status='blocked',version=1,blocker='Await reply',blocker_owner='Hiring team',review_on='2026-12-16' where id=$1",[id]);
  await assert.rejects(db.query("update actions set status='in_progress',version=1 where id=$1",[id]),/Stale action version/i);
  await assert.rejects(db.query("update actions set status='failed',version=2 where id=$1",[id]),/Invalid action transition/i);
  await db.query("update actions set status='in_progress',version=2 where id=$1",[id]);
  await assert.rejects(db.query("update actions set status='failed',version=3,outcome_reason='no_response',outcome_note='No response',verification='confirmed' where id=$1",[id]),/needs a source/i);
  await db.query("update actions set status='failed',version=3,outcome_reason='no_response',outcome_note='No response',verification='reported',outcome_source='Scout' where id=$1",[id]);
  let history=(await db.query('select version,current_record from workspace_action_history where action_id=$1 order by version',[id])).rows;
  assert.deepEqual(history.map(h=>h.current_record.status),['open','blocked','in_progress','failed']);
  assert.equal(history[1].current_record.blocker,'Await reply');
  assert.equal((await db.query('select complete from actions where id=$1',[id])).rows[0].complete,true);
  await db.query("update actions set status='open',version=4 where id=$1",[id]);
  assert.equal((await db.query('select complete from actions where id=$1',[id])).rows[0].complete,false);
  assert.equal((await db.query('select count(*)::int as n from workspace_action_history where action_id=$1',[id])).rows[0].n,5);
  await assert.rejects(db.exec('delete from workspace_action_history'),/permission/i);
  await who(scoutB);
  assert.equal((await db.query('select * from actions where id=$1',[id])).rows.length,0);
  assert.equal((await db.query('select * from workspace_action_history where action_id=$1',[id])).rows.length,0);

  await who(scoutA);
  const writeOutcome=(kind,target,reason,verification='reported',source='Scout report',evidence=null,prior=null,context='Factual detail')=>
    db.query("insert into workspace_outcomes(kind,submission_id,stage,outcome,reason_code,verification,source,evidence,occurred_on,supersedes,context) values($1,$2,'Introduction','unsuccessful',$3,$4,$5,$6,'2026-11-22',$7,$8) returning id",[kind,target,reason,verification,source,evidence,prior,context]);
  await assert.rejects(writeOutcome('introduction',submission1,'invoice_disputed'),/check constraint/i);
  await assert.rejects(writeOutcome('introduction',submission2,'candidate_withdrew'),/row-level security/i);
  await assert.rejects(writeOutcome('introduction',submission1,'other','reported','Scout',null,null,null),/check constraint/i);
  await assert.rejects(writeOutcome('introduction',submission1,'unknown','confirmed','Scout'),/check constraint/i);
  const original=(await writeOutcome('introduction',submission1,'unknown')).rows[0].id;
  await assert.rejects(writeOutcome('application',submission1,'candidate_withdrew','reported','Scout',null,original),/same visible record/i);
  await writeOutcome('introduction',submission1,'compensation_mismatch','confirmed','Synthetic employer','Synthetic evidence',original);
  await assert.rejects(writeOutcome('introduction',submission1,'candidate_withdrew','reported','Scout',null,original),/unique/i);
  assert.equal((await db.query('select count(*)::int as n from workspace_outcomes')).rows[0].n,2);
  await assert.rejects(db.exec("update workspace_outcomes set reason_code='other'"),/permission/i);

  await who(exec);
  const newRole=uuid(81);
  await db.query("insert into requirements(id,title,partner_id) values($1,'New synthetic role',$2)",[newRole,company1]);
  assert.equal((await db.query('select status from workspace_requirement_states where requirement_id=$1',[newRole])).rows[0].status,'draft');
  await assert.rejects(db.query("insert into workspace_requirement_states(requirement_id,version,status,reason) values($1,2,'filled','Incorrect skip')",[newRole]),/Invalid requirement transition/i);
  await db.query("insert into workspace_requirement_states(requirement_id,version,status,reason) values($1,2,'brief_confirmed','Confirmed synthetic brief')",[newRole]);
  await db.query("insert into workspace_requirement_states(requirement_id,version,status,reason) values($1,3,'cancelled','Synthetic cancelled')",[newRole]);
  await db.query("insert into workspace_requirement_states(requirement_id,version,status,reason) values($1,4,'draft','Reopened for review')",[newRole]);
  await assert.rejects(db.query("insert into workspace_requirement_states(requirement_id,version,status,reason) values($1,4,'draft','Stale')",[newRole]),/Stale requirement version|unique/i);
  assert.equal((await db.query('select * from workspace_record_events where record_id=$1',[newRole])).rows[0].actor,exec);
  await db.query("insert into workspace_requirement_states(requirement_id,version,status,reason,is_correction) values($1,5,'sourcing','Corrected legacy evidence',true)",[newRole]);
  assert.equal((await db.query('select status from workspace_requirement_current where requirement_id=$1',[newRole])).rows[0].status,'sourcing');
  const criterion=(await db.query("insert into workspace_assessment_criteria(requirement_id,criterion,relevance) values($1,'Explain handoff','Role requires customer handoff') returning id",[role1])).rows[0].id;
  const wrong=(await db.query("insert into workspace_assessment_criteria(requirement_id,criterion,relevance) values($1,'Other criterion','Other role') returning id",[role2])).rows[0].id;
  await who(scoutA);
  assert.equal((await db.query('select * from workspace_requirement_current')).rows.length,0);
  await assert.rejects(db.query("insert into workspace_requirement_states(requirement_id,version,status,reason) values($1,1,'draft','Unauthorized')",[role1]),/row-level security/i);
  const assessment=(criterionId,sid=submission1,recReason='Observed relevant evidence')=>db.query("insert into workspace_assessments(submission_id,criterion_id,observation,evidence,reviewed_on,recommendation,recommendation_reason) values($1,$2,'Identified open items','Synthetic exercise','2026-11-22','review_further',$3) returning id",[sid,criterionId,recReason]);
  await assert.rejects(assessment(wrong),/Criterion must belong/i);
  await assert.rejects(assessment(wrong,submission2),/Criterion must belong|row-level security/i);
  await assert.rejects(assessment(criterion,submission1,null),/check constraint/i);
  await assessment(criterion);

  await who(exec);
  const entity=(await db.query("insert into workspace_legal_entities(partner_id,legal_name,verification,source) values($1,'Synthetic Legal Entity','reported','Synthetic agreement reference') returning id",[company1])).rows[0].id;
  await assert.rejects(db.query("insert into workspace_agreement_versions(entity_id,agreement_reference,version_label,status,source) values($1,'Agreement','v1','executed','Reported')",[entity]),/check constraint/i);
  const v1=(await db.query("insert into workspace_agreement_versions(entity_id,agreement_reference,version_label,status,source) values($1,'Agreement','v1','draft','Draft reference') returning id",[entity])).rows[0].id;
  const v2=(await db.query("insert into workspace_agreement_versions(entity_id,agreement_reference,version_label,status,source) values($1,'Agreement','v2','draft','Second draft reference') returning id",[entity])).rows[0].id;
  const rule=(await db.query("insert into workspace_agreement_rules(agreement_version_id,currency,fee_rate_bps,earning_event,qualifying_days,qualifying_day_basis,continuous_employment_required,due_event,due_offset_days,due_day_basis,source,verification) values($1,'INR',725,'actual_joining',21,'calendar',true,'fee_entitlement',14,'business','Synthetic clause','reported') returning id",[v1])).rows[0].id;
  assert.equal((await db.query("select fee_rate_bps from workspace_agreement_rules where id=$1",[rule])).rows[0].fee_rate_bps,725);
  await assert.rejects(db.query("insert into workspace_agreement_rules(agreement_version_id,fee_rate_bps,source,verification) values($1,12000,'Synthetic','unknown')",[v2]),/check constraint/i);
  await assert.rejects(db.query("insert into workspace_agreement_rules(agreement_version_id,due_offset_days,source,verification) values($1,10,'Synthetic','unknown')",[v2]),/check constraint/i);
  await assert.rejects(db.query("insert into workspace_agreement_rules(agreement_version_id,source,verification) values($1,'Synthetic','confirmed')",[v2]),/check constraint/i);
  await assert.rejects(db.query("insert into workspace_agreement_rules(agreement_version_id,source,verification) values($1,'Synthetic duplicate','unknown')",[v1]),/unique/i);
  await assert.rejects(db.query("insert into workspace_agreement_rules(agreement_version_id,supersedes,source,verification) values($1,$2,'Wrong agreement','unknown')",[v2,rule]),/same agreement version/i);
  await db.query("insert into workspace_agreement_rules(agreement_version_id,supersedes,fee_rate_bps,source,evidence,verification) values($1,$2,750,'Synthetic revised clause','Synthetic evidence','confirmed')",[v1,rule]);
  await assert.rejects(db.query("insert into workspace_agreement_rules(agreement_version_id,supersedes,source,verification) values($1,$2,'Stale correction','unknown')",[v1,rule]),/unique/i);
  assert.equal((await db.query("select fee_rate_bps from workspace_agreement_rules where id=$1",[rule])).rows[0].fee_rate_bps,725);
  await assert.rejects(db.exec("update workspace_agreement_rules set fee_rate_bps=0"),/permission/i);
  await who(scoutA);
  assert.equal((await db.query("select * from workspace_agreement_rules")).rows.length,0);
  await assert.rejects(db.query("insert into workspace_agreement_rules(agreement_version_id,source,verification) values($1,'Unauthorized','unknown')",[v2]),/row-level security/i);
  await who(exec);
  const otherEntity=(await db.query("insert into workspace_legal_entities(partner_id,legal_name,verification,source) values($1,'Other Synthetic Legal Entity','reported','Test source') returning id",[company2])).rows[0].id;
  const otherAgreement=(await db.query("insert into workspace_agreement_versions(entity_id,agreement_reference,version_label,status,source) values($1,'Other agreement','v1','draft','Test source') returning id",[otherEntity])).rows[0].id;
  await assert.rejects(db.query("insert into workspace_placement_agreement_links(placement_id,agreement_version_id,source,verification) values($1,$2,'Wrong brand','reported')",[placement1,otherAgreement]),/must belong to the placement partner/i);
  const placementLink=(await db.query("insert into workspace_placement_agreement_links(placement_id,agreement_version_id,source,verification) values($1,$2,'Synthetic linkage','reported') returning id",[placement1,v1])).rows[0].id;
  await db.query("insert into workspace_placement_agreement_links(placement_id,agreement_version_id,source,verification,supersedes) values($1,$2,'Synthetic correction','reported',$3)",[placement1,v2,placementLink]);
  assert.equal((await db.query("select agreement_version_id from workspace_placement_agreement_links where id=$1",[placementLink])).rows[0].agreement_version_id,v1);
  await assert.rejects(db.exec("delete from workspace_placement_agreement_links"),/permission/i);
  const release=(p,s,name,role,stage)=>db.query("insert into partner_releases(partner_id,submission_id,candidate_name,requirement,stage) values($1,$2,$3,$4,$5) returning id",[p,s,name,role,stage]);
  await assert.rejects(release(company2,submission1,'Synthetic Candidate A','Sales specialist','Selected in round 1'),/Release must match/i);
  const releaseId=(await release(company1,submission1,'Synthetic Candidate A','Sales specialist','Selected in round 1')).rows[0].id;
  await release(company2,submission2,'Synthetic Candidate B','Support associate','Shared');
  await who(partnerA);
  assert.equal((await db.query('select candidate_name from partner_releases')).rows[0].candidate_name,'Synthetic Candidate A');
  for(const table of ['workspace_outcomes','workspace_assessments','workspace_requirement_states','workspace_requirement_current','workspace_action_history','workspace_legal_entities','workspace_agreement_versions','workspace_agreement_rules','workspace_placement_agreement_links','workspace_record_events','candidates','submissions'])assert.equal((await db.query('select count(*)::int as n from '+table)).rows[0].n,0,table);
  await assert.rejects(db.query("insert into workspace_outcomes(kind,submission_id,stage,outcome,reason_code,verification,occurred_on) values('application',$1,'Screening','unknown','unknown','unknown','2026-11-23')",[submission1]),/row-level security/i);
  await who(partnerB);
  assert.equal((await db.query('select stage from partner_releases')).rows[0].stage,'Shared');
  await who(exec);
  await db.query('delete from partner_releases where id=$1',[releaseId]);
  assert.deepEqual((await db.query("select event_type from workspace_record_events where record_id=$1 order by event_type",[releaseId])).rows.map(x=>x.event_type),['released','revoked']);
  await who(partnerA);
  assert.equal((await db.query('select * from partner_releases')).rows.length,0);
  await who(revoked);
  assert.equal((await db.query('select * from workspace_outcomes')).rows.length,0);
  await db.exec('reset role; set role anon');
  await assert.rejects(db.exec('select * from workspace_outcomes'),/permission/i);

  // Upgrade records written using the previous workflow without rewriting them.
  await db.exec('reset role');
  for(const file of files.slice(upgradeIndex+1))await db.exec(await readFile(new URL(file,dir),'utf8'));
  await who(exec);
  assert.equal((await db.query('select status from workspace_requirement_current where requirement_id=$1',[newRole])).rows[0].status,'open');
  assert.equal((await db.query('select status from workspace_requirement_states where requirement_id=$1 and version=5',[newRole])).rows[0].status,'sourcing');
  await db.query("insert into workspace_requirement_states(requirement_id,version,status,reason) values($1,6,'paused','Hiring paused')",[newRole]);
  await assert.rejects(db.query("insert into workspace_requirement_states(requirement_id,version,status,reason,is_correction) values($1,7,'interviewing','Retired state',true)",[newRole]),/current hiring requirement state/i);
  await db.query("insert into workspace_requirement_states(requirement_id,version,status,reason) values($1,7,'open','Brief active again')",[newRole]);
  await db.query("insert into workspace_requirement_states(requirement_id,version,status,reason) values($1,8,'closed_unfilled','Role withdrawn')",[newRole]);
  await db.query("insert into workspace_requirement_states(requirement_id,version,status,reason) values($1,9,'draft','Reopened for review')",[newRole]);
  assert.equal((await db.query("select count(*)::int as n from workspace_requirement_states where requirement_id=$1 and version<=5",[newRole])).rows[0].n,5);

  const targetByKind={
    application:['submission_id',submission1], introduction:['submission_id',submission1],
    hiring_decision:['submission_id',submission1], interview:['interview_id',interview1], placement:['placement_id',placement1]
  };
  function recordStage(kind,stage,prior=null) {
    const [column,target]=targetByKind[kind];
    return db.query(`insert into workspace_outcomes(kind,${column},stage,outcome,reason_code,verification,occurred_on,supersedes)
      values($1,$2,$3,'unknown','unknown','unknown','2026-11-23',$4) returning id`,[kind,target,stage,prior]);
  }
  for(const [kind] of Object.entries(targetByKind)){
    for(const stage of Object.keys(hiringStages[kind]))await recordStage(kind,stage);
    await assert.rejects(recordStage(kind,'legacy free text'),/choose a hiring stage/i);
  }
  await assert.rejects(recordStage('application','client_shortlist'),/choose a hiring stage/i);
  const legacyTip=(await db.query("select id from workspace_outcomes where supersedes=$1",[original])).rows[0].id;
  const legacyCorrection=(await recordStage('introduction','Introduction',legacyTip)).rows[0].id;
  await assert.rejects(recordStage('introduction','Changed legacy text',legacyCorrection),/choose a hiring stage/i);
  await recordStage('introduction','client_shortlist',legacyCorrection);
  assert.equal((await db.query("select source_stage from submissions where id=$1",[submission1])).rows[0].source_stage,'r1 select');

  await who(scoutA);
  await db.query("insert into interviews(submission_id,scheduled_at,round_label) values($1,'2026-12-15 10:00+05:30','R3')",[submission1]);
  await assert.rejects(recordStage('placement','joining'),/row-level security/i);
  await who(scoutB);
  await assert.rejects(recordStage('application','screening'),/row-level security/i);
  await who(partnerA);
  assert.equal((await db.query('select count(*)::int as n from workspace_outcomes')).rows[0].n,0);
});
