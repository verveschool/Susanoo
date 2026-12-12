import {PGlite} from '@electric-sql/pglite'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
test('only executives manage listings and anonymous access sees live public copy only',async()=>{
const db=new PGlite()
try{
await db.exec(`create role anon; create role authenticated; create schema auth;
create function auth.uid() returns int language sql as 'select 1';
create table workspace_members(user_id int,role text);
grant usage on schema auth to authenticated; grant select on workspace_members to authenticated;
insert into workspace_members values(1,'executive');`)
await db.exec(await readFile('supabase/migrations/20261212110000_public_openings.sql','utf8'))
await db.exec("set role authenticated;insert into public_openings(company,profile,title,city,experience,schedule,pay,summary,duties,criteria,learning,deadline) values ('test','test','test','test','test','test','test','test','test','test','test',current_date+10)")
for(const [state,count] of [['draft',0],['published',1],['paused',0],['closed',0],['published',1]]){
await db.exec("reset role;set role authenticated;update public_openings set state='"+state+"';reset role;set role anon")
assert.equal((await db.query('select id from public_openings')).rows.length,count)
}
await assert.rejects(db.exec("update public_openings set state='draft'"))
await db.exec("reset role;update public_openings set deadline=current_date-1;set role anon")
assert.equal((await db.query('select id from public_openings')).rows.length,0)
for(const role of ['scout','partner']){
await db.exec("reset role;update workspace_members set role='"+role+"';set role authenticated")
assert.equal((await db.query("update public_openings set state='draft' returning id")).rows.length,0)
assert.equal((await db.query("select id from public_openings")).rows.length,0)
}
}finally{await db.close()}
})
