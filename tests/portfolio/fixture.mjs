import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
export const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
export async function open(dir){
const db=new PGlite(dir)
if(!(await db.query("select to_regclass('public.candidates') ok")).rows[0].ok){
await db.exec(`
create role anon;create role authenticated;create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
insert into auth.users values ('${id(1)}','riya@example.test',now()),('${id(2)}','someone@example.test',now()),('${id(3)}','kabir@example.test',null);
create table public.workspace_members(user_id uuid primary key,role text,scout_id uuid);
insert into workspace_members values ('${id(4)}','scout','${id(10)}'),('${id(5)}','scout','${id(11)}'),('${id(6)}','partner',null),('${id(7)}','executive',null);
create table scouts(id uuid primary key,name text);
insert into scouts values ('${id(10)}','Demo Scout'),('${id(11)}','Second Scout');
create table candidates(id uuid primary key,scout_id uuid,name text,email text,industries text[],total_experience numeric);
insert into candidates values ('${id(20)}','${id(10)}','Riya','Riya@example.test','{Healthtech}',5),('${id(21)}','${id(10)}','Kabir','kabir@example.test',null,null);
create table requirements(id uuid primary key,title text);
insert into requirements values ('${id(30)}','Field sales'),('${id(31)}','Customer success'),('${id(32)}','Draft role');
create table workspace_requirement_states(requirement_id uuid,version int,status text);
insert into workspace_requirement_states values ('${id(30)}',1,'open'),('${id(31)}',1,'open'),('${id(32)}',1,'draft');
`)
await db.exec(readFileSync(new URL('./member.sql',import.meta.url),'utf8'))
}
return db
}
export const call=(db,user,op,person=null,job=null,details={})=>db.transaction(async tx=>{
 await tx.exec(user?'set local role authenticated':'set local role anon')
 await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[user?id(user):''])
 return (await tx.query('select public.portfolio_action($1,$2,$3,$4) result',[op,person,job,JSON.stringify(details)])).rows[0].result
})
