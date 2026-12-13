-- Additive talent portfolio foundation. Existing candidate identities and submissions remain intact.
alter table public.candidates
  add column if not exists phone text check (phone is null or length(phone) <= 40),
  add column if not exists city text check (city is null or length(city) <= 120),
  add column if not exists current_company text check (current_company is null or length(current_company) <= 160),
  add column if not exists current_title text check (current_title is null or length(current_title) <= 160),
  add column if not exists total_experience numeric(4,1) check (total_experience is null or total_experience between 0 and 60),
  add column if not exists education text check (education is null or length(education) <= 200),
  add column if not exists graduation_year integer check (graduation_year is null or graduation_year between 1970 and 2100),
  add column if not exists current_ctc numeric(12,2) check (current_ctc is null or current_ctc >= 0),
  add column if not exists expected_ctc numeric(12,2) check (expected_ctc is null or expected_ctc >= 0),
  add column if not exists notice_period text check (notice_period is null or length(notice_period) <= 100),
  add column if not exists skills text[] not null default '{}',
  add column if not exists industries text[] not null default '{}',
  add column if not exists preferred_locations text[] not null default '{}',
  add column if not exists work_mode text check (work_mode is null or work_mode in ('onsite','hybrid','remote','flexible')),
  add column if not exists employment_status text check (employment_status is null or employment_status in ('employed','serving_notice','available','student','other')),
  add column if not exists resume_url text check (resume_url is null or (resume_url like 'https://%' and length(resume_url) <= 1000)),
  add column if not exists portfolio_url text check (portfolio_url is null or (portfolio_url like 'https://%' and length(portfolio_url) <= 1000)),
  add column if not exists profile_summary text check (profile_summary is null or length(profile_summary) <= 2000),
  add column if not exists profile_updated_at timestamptz,
  add column if not exists profile_verified_at timestamptz;

create index if not exists candidates_city on public.candidates(city);
create index if not exists candidates_experience on public.candidates(total_experience);
create index if not exists candidates_skills on public.candidates using gin(skills);
create index if not exists candidates_industries on public.candidates using gin(industries);
create index if not exists candidates_locations on public.candidates using gin(preferred_locations);

-- Scouts can maintain only candidates already in their portfolio. Executives retain oversight.
grant update (
  name,email,phone,city,current_company,current_title,total_experience,education,
  graduation_year,current_ctc,expected_ctc,notice_period,skills,industries,
  preferred_locations,work_mode,employment_status,resume_url,portfolio_url,
  profile_summary,profile_updated_at,profile_verified_at
) on public.candidates to authenticated;

create policy update_candidate_portfolio on public.candidates
for update to authenticated
using (
  exists (
    select 1 from public.workspace_members m
    where m.role='executive'
       or (m.role='scout' and (
         m.scout_id=candidates.scout_id
         or exists(select 1 from public.submissions s where s.candidate_id=candidates.id and s.scout_id=m.scout_id)
       ))
  )
)
with check (
  exists (
    select 1 from public.workspace_members m
    where m.role='executive'
       or (m.role='scout' and (
         m.scout_id=candidates.scout_id
         or exists(select 1 from public.submissions s where s.candidate_id=candidates.id and s.scout_id=m.scout_id)
       ))
  )
);

create or replace function public.candidate_portfolio_version()
returns integer language sql immutable set search_path = '' as $$ select 1 $$;
revoke all on function public.candidate_portfolio_version() from public,anon;
grant execute on function public.candidate_portfolio_version() to authenticated;
