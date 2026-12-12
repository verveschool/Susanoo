-- Standalone public copy only. No joins to operational records.
create table public.public_openings (
 id uuid primary key default gen_random_uuid(),
 company text not null check(length(trim(company)) between 1 and 120),
 profile text not null check(length(trim(profile)) between 1 and 600),
 title text not null check(length(trim(title)) between 1 and 120),
 city text not null check(length(trim(city)) between 1 and 120),
 experience text not null check(length(trim(experience)) between 1 and 120),
 schedule text not null check(length(trim(schedule)) between 1 and 160),
 pay text not null check(length(trim(pay)) between 1 and 200),
 summary text not null check(length(trim(summary)) between 1 and 600),
 duties text not null check(length(trim(duties)) between 1 and 2000),
 criteria text not null check(length(trim(criteria)) between 1 and 2000),
 learning text not null check(length(trim(learning)) between 1 and 2000),
 fresh boolean not null default false,
 deadline date not null,
 state text not null default 'draft' check(state in ('draft','published','paused','closed')),
 revision integer not null default 1
);
alter table public.public_openings enable row level security;
revoke all on public.public_openings from public, anon, authenticated;
grant select on public.public_openings to anon,authenticated;
grant insert,update on public.public_openings to authenticated;
create policy opening_public on public.public_openings for select to anon
 using(state='published' and deadline >= (now() at time zone 'Asia/Kolkata')::date);
create policy opening_editor on public.public_openings for all to authenticated
 using(exists(select 1 from public.workspace_members where user_id=(select auth.uid()) and role='executive'))
 with check(exists(select 1 from public.workspace_members where user_id=(select auth.uid()) and role='executive'));
