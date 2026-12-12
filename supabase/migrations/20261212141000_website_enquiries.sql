create table public.website_enquiries(
 id uuid primary key,
 kind text not null check(kind in ('candidate','hiring','terms','contact')),
 name text not null check(length(btrim(name)) between 1 and 100),
 email text not null check(length(email)<=254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
 subject text not null check(length(btrim(subject)) between 1 and 200),
 note text not null default '' check(length(note)<=2000),
 profile text not null default '' check(profile='' or (profile like 'https://%' and length(profile)<=500)),
 consent boolean not null check(consent),
 reviewed boolean not null default false,
 created_at timestamptz not null default now()
);
alter table public.website_enquiries enable row level security;
revoke all on public.website_enquiries from public,anon,authenticated;
grant select,update(reviewed) on public.website_enquiries to authenticated;
create policy executive_inbox on public.website_enquiries for all to authenticated
 using(exists(select 1 from public.workspace_members where user_id=(select auth.uid()) and role='executive'))
 with check(exists(select 1 from public.workspace_members where user_id=(select auth.uid()) and role='executive'));
create index enquiry_feed on public.website_enquiries(created_at desc);
create index enquiry_rate on public.website_enquiries(lower(email),created_at desc);
create schema if not exists enquiry_private;
revoke all on schema enquiry_private from public,anon,authenticated;
create function enquiry_private.limit_intake() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtext(lower(new.email)));
 if exists(select 1 from public.website_enquiries where id=new.id and email=new.email) then return null; end if;
 if (select count(*) from public.website_enquiries where lower(email)=lower(new.email) and created_at>now()-interval '1 hour')>=6 then
  raise exception 'submission_limit' using errcode='PT429';
 end if;
 return new;
end $$;
revoke all on function enquiry_private.limit_intake() from public,anon,authenticated;
create trigger intake_limit before insert on public.website_enquiries for each row execute function enquiry_private.limit_intake();
grant insert(id,kind,name,email,subject,note,profile,consent) on public.website_enquiries to anon;
create policy public_submit on public.website_enquiries for insert to anon with check (consent and not reviewed);
