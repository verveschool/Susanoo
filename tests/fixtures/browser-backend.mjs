// Local-only integration harness. Real migrations and RLS run in an ephemeral
// PGlite database; this intentionally narrow REST adapter is NOT Supabase Auth
// or PostgREST and must never be deployed. Every record and account is fictional.
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
const db=new PGlite();
const uuid=n=>'20000000-0000-4000-8000-'+String(n).padStart(12,'0');
const users=Object.fromEntries(['executive','scout-a','scout-b','partner-a','partner-b','unprovisioned'].map((name,i)=>[name,uuid(i+1)]));
const [a,b,p,q,r,s,c,d,x,y,i,j]=Array.from({length:12},(_,i)=>uuid(i+10));
const tokens=new Map();
const pilotPassword='synthetic-only-test';
await db.exec(`create role anon; create role authenticated; create schema auth;
  create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;`);
const migrationDir=new URL('../../supabase/migrations/',import.meta.url);
const migrations=(await readdir(migrationDir)).filter(f=>f.endsWith('.sql')).sort();
const upgrade=migrations.pop();
for(const file of migrations)await db.exec(await readFile(new URL(file,migrationDir),'utf8'));
for(const id of Object.values(users))await db.query('insert into auth.users values($1)',[id]);
await db.query("insert into scouts(id,name) values($1,'Scout A (synthetic)'),($2,'Scout B (synthetic)')",[a,b]);
await db.query("insert into partners(id,name) values($1,'Northstar Demo Partner'),($2,'Horizon Demo Partner')",[p,q]);
await db.query("insert into workspace_members(user_id,role,scout_id,partner_id) values($1,'executive',null,null),($2,'scout',$6,null),($3,'scout',$7,null),($4,'partner',null,$8),($5,'partner',null,$9)",[users.executive,users['scout-a'],users['scout-b'],users['partner-a'],users['partner-b'],a,b,p,q]);
await db.query("insert into requirements(id,title,partner_id) values($1,'Sales specialist',$3),($2,'Customer success associate',$4)",[r,s,p,q]);
await db.query("insert into candidates(id,name,email,scout_id) values($1,'Synthetic Candidate 01','candidate01@example.test',$3),($2,'Synthetic Candidate 02','candidate02@example.test',$4)",[c,d,a,b]);
await db.query("insert into submissions(id,candidate_id,requirement_id,scout_id,source_stage,source_date_text) values($1,$3,$5,$7,'r1 select','2026-11-18'),($2,$4,$6,$8,'on hold','2026-11-19')",[x,y,c,d,r,s,a,b]);
await db.query("insert into interviews(id,submission_id,scheduled_on,round_label) values($1,$2,'2026-12-12','Round 2')",[i,x]);
await db.query("insert into placements(id,submission_id,joined_on) values($1,$2,'2026-11-21')",[j,y]);
await db.query("insert into actions(id,title,complete) values($1,'Legacy action: verify context',false)",[uuid(42)]);
await db.exec(await readFile(new URL(upgrade,migrationDir),'utf8'));
async function asUser(id){await db.exec('reset role; set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);}
await asUser(users.executive);
await db.query("insert into workspace_requirement_states(requirement_id,version,status,reason) values($1,1,'interviewing','Synthetic tracker review'),($2,1,'sourcing','Synthetic tracker review')",[r,s]);
const criterion=(await db.query("insert into workspace_assessment_criteria(requirement_id,criterion,relevance) values($1,'Explain a customer handoff','The role requires accurate coordination with the account team') returning id",[r])).rows[0].id;
await db.query("insert into workspace_partner_owners(partner_id,owner_label,source) values($1,'Executive team','Synthetic relationship register')",[p]);
const entity=(await db.query("insert into workspace_legal_entities(partner_id,legal_name,verification,source) values($1,'Northstar Demo Services Pvt Ltd','reported','Synthetic draft') returning id",[p])).rows[0].id;
await db.query("insert into workspace_agreement_versions(entity_id,agreement_reference,version_label,status,source) values($1,'DEMO-AGREEMENT','v1','draft','Synthetic draft')",[entity]);
const secondEntity=(await db.query("insert into workspace_legal_entities(partner_id,legal_name,verification,source) values($1,'Horizon Demo Services Pvt Ltd','reported','Synthetic draft') returning id",[q])).rows[0].id;
await db.query("insert into workspace_agreement_versions(entity_id,agreement_reference,version_label,status,source) values($1,'DEMO-AGREEMENT-B','v1','draft','Synthetic draft')",[secondEntity]);
await db.query("insert into partner_releases(partner_id,submission_id,candidate_name,requirement,stage) values($1,$2,'Synthetic Candidate 01','Sales specialist','Selected in round 1')",[p,x]);
await db.query("insert into actions(id,title,scout_id,due_on,reason,next_step,related_submission_id,source,evidence) values($1,'Confirm Round 2 interview',$2,'2026-12-09','Hiring team requested availability','Send proposed times to the hiring team',$3,'Synthetic tracker','Illustrative coordination note')",[uuid(40),a,x]);
await db.query("insert into actions(id,title,owner_team,due_on,reason,next_step,related_requirement_id,source) values($1,'Review requirement scope','Executive team','2026-12-12','Hiring brief needs confirmation','Review role capabilities and compensation expectations',$2,'Synthetic brief')",[uuid(41),s]);
await asUser(users['scout-a']);
await db.query("insert into workspace_outcomes(kind,submission_id,stage,outcome,reason_code,verification,source,context,occurred_on) values('introduction',$1,'Initial introduction','unknown','unknown','reported','Synthetic scout','Awaiting employer feedback','2026-11-22')",[x]);
await db.query("insert into workspace_assessments(submission_id,criterion_id,observation,evidence,reviewed_on,recommendation,recommendation_reason) values($1,$2,'Named the handoff steps','Synthetic scenario response','2026-11-22','review_further','Verify transfer of open tasks')",[x,criterion]);
await db.exec('reset role');
const tables=new Set(['workspace_members','scouts','partners','requirements','candidates','submissions','interviews','placements','actions','scout_messages','scout_stage_totals','partner_releases','workspace_action_history','workspace_outcomes','workspace_requirement_states','workspace_requirement_current','workspace_assessment_criteria','workspace_assessments','workspace_partner_owners','workspace_legal_entities','workspace_agreement_versions','workspace_agreement_rules','workspace_placement_agreement_links','workspace_record_events']);
const qid=v=>{if(!/^[a-z_][a-z0-9_]*$/.test(v))throw new Error('Unexpected fixture identifier');return '"'+v+'"';};
const sqlTable=v=>{if(!tables.has(v))throw new Error('Unknown fixture table');return 'public.'+qid(v);};
const split=s=>{let depth=0,part='',out=[];for(const ch of s){if(ch==='(')depth++;if(ch===')')depth--;if(ch===','&&depth===0){out.push(part);part='';}else part+=ch;}if(part)out.push(part);return out;};
const nested={
  'actions.scouts':['scouts','id','scout_id'], 'requirements.partners':['partners','id','partner_id'],
  'submissions.scouts':['scouts','id','scout_id'],'submissions.candidates':['candidates','id','candidate_id'],'submissions.requirements':['requirements','id','requirement_id'],
  'interviews.submissions':['submissions','id','submission_id'],'placements.submissions':['submissions','id','submission_id'],
  'workspace_legal_entities.workspace_agreement_versions':['workspace_agreement_versions','entity_id','id',true],
  'workspace_agreement_versions.workspace_agreement_rules':['workspace_agreement_rules','agreement_version_id','id',true],
};
async function project(table,row,select){
  if(!select||select==='*')return row;
  const result={};
  for(const part of split(select)){
    const open=part.indexOf('(');
    if(open===-1){const val=row[part];result[part]=val instanceof Date&&['due_on','attention_on','review_on','joined_on','scheduled_on','occurred_on','reviewed_on','effective_on'].includes(part)?val.toISOString().slice(0,10):val??null;continue;}
    const name=part.slice(0,open).split('!')[0],map=nested[table+'.'+name];
    if(!map)throw new Error('Unsupported fixture relation: '+table+'.'+name);
    const [foreign,key,local,multiple]=map;
    const rows=row[local]?(await db.query('select * from '+sqlTable(foreign)+' where '+qid(key)+'=$1',[row[local]])).rows:[];
    const items=await Promise.all(rows.map(item=>project(foreign,item,part.slice(open+1,-1))));
    result[name]=multiple?items:items[0]??null;
  }
  return result;
}
function filters(table,params,args){
  const clauses=[];
  const bind=v=>{args.push(v);return '$'+args.length;};
  for(const [key,value] of params){
    if(['select','order','limit','offset'].includes(key))continue;
    if(key==='or'&&table==='interviews')continue; // fixture month has a single known interview
    if(key==='submissions.requirements.partner_id'&&table==='placements'){
      clauses.push('exists(select 1 from public.submissions s join public.requirements r on r.id=s.requirement_id where s.id=placements.submission_id and r.partner_id='+bind(value.slice(3))+')');continue;
    }
    const column=qid(key);
    if(value.startsWith('eq.'))clauses.push(column+'='+bind(value.slice(3)));
    else if(value.startsWith('in.('))clauses.push(column+' in ('+value.slice(4,-1).split(',').map(bind).join(',')+')');
    else if(value.startsWith('ilike.'))clauses.push(column+' ilike '+bind(value.slice(6)));
    else throw new Error('Unsupported fixture filter: '+key);
  }
  return clauses.length?' where '+clauses.join(' and '):'';
}
function ordering(params){const order=params.get('order');if(!order)return '';return ' order by '+order.split(',').map(o=>{const [key,dir,nul]=o.split('.');return qid(key)+(dir==='desc'?' desc':' asc')+(nul==='nullslast'?' nulls last':'');}).join(',');}
function send(res,status,body,headers={}){
  res.writeHead(status,{'Content-Type':'application/json',...headers});res.end(body===undefined?'':JSON.stringify(body));
}
async function handle(req,res){
  const url=new URL(req.url,'http://127.0.0.1'),chunks=[];
  for await(const chunk of req)chunks.push(chunk);
  const body=chunks.length?JSON.parse(Buffer.concat(chunks).toString()):{};
  if(url.pathname==='/auth/v1/token'){
    const account=String(body.email||'').split('@')[0];
    if(body.password!==pilotPassword||!users[account]||!String(body.email).endsWith('@example.test'))return send(res,401,{});
    const token=randomUUID();tokens.set(token,users[account]);return send(res,200,{access_token:token,expires_in:3600});
  }
  const token=(req.headers.authorization||'').replace(/^Bearer /,''),user=tokens.get(token);
  if(!user)return send(res,401,{});
  if(url.pathname==='/auth/v1/logout'){tokens.delete(token);return send(res,204);}
  await asUser(user);
  if(url.pathname==='/rest/v1/rpc/workspace_workflow_version')return send(res,200,(await db.query('select public.workspace_workflow_version() as v')).rows[0].v);
  const table=url.pathname.replace('/rest/v1/',''),name=sqlTable(table),params=url.searchParams,select=params.get('select')||'*';
  if(req.method==='HEAD'){
    const args=[],where=filters(table,params,args),n=(await db.query('select count(*)::int as n from '+name+where,args)).rows[0].n;
    return send(res,200,undefined,{'Content-Range':n?'0-0/'+n:'*/0'});
  }
  if(req.method==='GET'){
    const args=[],where=filters(table,params,args),limit=Math.min(1000,Number(params.get('limit')||1000)),offset=Math.max(0,Number(params.get('offset')||0));
    const rows=(await db.query('select * from '+name+where+ordering(params)+' limit '+limit+' offset '+offset,args)).rows;
    return send(res,200,await Promise.all(rows.map(row=>project(table,row,select))));
  }
  const returning=(req.headers.prefer||'').includes('return=representation');
  // Returning a representation exercises SELECT permission as well as the mutation.
  const ret=returning?' returning '+(select==='*'?'*':split(select).map(qid).join(',')):'';
  let result;
  if(req.method==='POST'){
    const keys=Object.keys(body),args=Object.values(body);
    result=await db.query('insert into '+name+' ('+keys.map(qid).join(',')+') values ('+keys.map((_,i)=>'$'+(i+1)).join(',')+')'+ret,args);
    return send(res,201,returning?result.rows:undefined);
  }
  if(req.method==='PATCH'){
    const keys=Object.keys(body),args=Object.values(body),where=filters(table,params,args);
    result=await db.query('update '+name+' set '+keys.map((k,i)=>qid(k)+'=$'+(i+1)).join(',')+where+ret,args);
    return send(res,200,returning?result.rows:undefined);
  }
  if(req.method==='DELETE'){
    const args=[],where=filters(table,params,args);
    result=await db.query('delete from '+name+where+ret,args);return send(res,200,returning?result.rows:undefined);
  }
  return send(res,405,{});
}
let tail=Promise.resolve();
const server=createServer((req,res)=>{
  tail=tail.then(()=>handle(req,res)).catch(err=>{
    const code=err.code||'FIXTURE_ERROR';
    // Only synthetic data may appear in the test log; keep query values out.
    console.error(req.method,req.url,code,err.message);
    if(!res.headersSent)send(res,code==='42501'?403:code==='23505'||code==='40001'?409:400,{code});
  });
});
server.listen(54324,'127.0.0.1',()=>console.log('Synthetic fixture API on 127.0.0.1:54324 (never deploy)'));
