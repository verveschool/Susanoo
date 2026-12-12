import {PGlite} from '@electric-sql/pglite'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
test('website forms allow inserts without leaking enquiries',async()=>{
const db=new PGlite()
try{
await db.exec(`create role anon; create role authenticated; create schema auth;
create function auth.uid() returns int language sql as 'select 1';
create table workspace_members(user_id int,role text);
grant usage on schema auth to authenticated; grant select on workspace_members to authenticated;
insert into workspace_members values(1,'executive');`)
await db.exec(await readFile('supabase/migrations/20261212141000_website_enquiries.sql','utf8'))
const insert="insert into website_enquiries(id,kind,name,email,subject,note,profile,consent) values(gen_random_uuid(),'contact','Test','test@example.org','hello','','',true)"
await db.exec('set role anon')
await assert.rejects(db.exec(insert.replace('true','false')))
await db.exec(insert+';'+insert)
const once=insert.replace('gen_random_uuid()',"'10000000-1000-4000-8000-000000000001'")
await db.exec(once+';'+once)
await assert.rejects(db.exec('select * from website_enquiries'))
await assert.rejects(db.exec('update website_enquiries set reviewed=true'))
await db.exec(insert+';'+insert+';'+insert)
await assert.rejects(db.exec(insert),/submission_limit/)
await db.exec("reset role;set role authenticated")
assert.equal((await db.query('update website_enquiries set reviewed=true returning id')).rows.length,6)
for(const role of ['scout','partner']){
await db.exec("reset role;update workspace_members set role='"+role+"';set role authenticated")
assert.equal((await db.query('select * from website_enquiries')).rows.length,0)
}
}finally{await db.close()}
})
