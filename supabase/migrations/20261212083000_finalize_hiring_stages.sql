-- Preserve existing requirement versions and tracker snapshots.
alter table public.workspace_requirement_states
  drop constraint workspace_requirement_states_status_check,
  add constraint workspace_requirement_states_status_check check (
    status in ('draft','open','paused','filled','closed_unfilled',
      'brief_confirmed','sourcing','interviewing','cancelled','unsuccessful')
  );

create or replace function workspace_private.guard_requirement_state() returns trigger
language plpgsql set search_path = '' as $$
declare prior public.workspace_requirement_states%rowtype;
begin
  select * into prior from public.workspace_requirement_states
    where requirement_id=new.requirement_id order by version desc limit 1;
  if new.version<>coalesce(prior.version,0)+1 then
    raise exception 'Stale requirement version' using errcode='40001';
  end if;
  if new.status not in ('draft','open','paused','filled','closed_unfilled') then
    raise exception 'Choose a current hiring requirement state' using errcode='23514';
  end if;
  if prior.version is not null and not new.is_correction and not (case
    when prior.status='draft' then new.status in ('open','closed_unfilled')
    when prior.status in ('open','brief_confirmed','sourcing','interviewing')
      then new.status in ('paused','filled','closed_unfilled')
    when prior.status='paused' then new.status in ('open','filled','closed_unfilled')
    when prior.status in ('closed_unfilled','cancelled','unsuccessful') then new.status='draft'
    else false end) then
    raise exception 'Invalid requirement transition' using errcode='23514';
  end if;
  return new;
end $$;

create or replace view public.workspace_requirement_current with (security_invoker=true) as
select distinct on (requirement_id) requirement_id,
  case
    when status in ('brief_confirmed','sourcing','interviewing') then 'open'
    when status in ('cancelled','unsuccessful') then 'closed_unfilled'
    else status
  end as status,
  version
from public.workspace_requirement_states order by requirement_id,version desc;

-- Run after guard_workspace_outcome, which checks that a correction targets the
-- same visible record and outcome kind. Existing free-text entries stay intact.
create function workspace_private.validate_hiring_outcome_stage() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (case new.kind
    when 'application' then new.stage in ('screening','internal_shortlist')
    when 'introduction' then new.stage in ('profile_sent','client_shortlist')
    when 'interview' then new.stage in ('interview_attendance','round_feedback')
    when 'hiring_decision' then new.stage in ('final_selection','offer_issued','offer_response')
    when 'placement' then new.stage in ('joining','post_joining')
    when 'requirement' then true
    else false end) then
    return new;
  end if;
  if exists(select 1 from public.workspace_outcomes previous
    where previous.id=new.supersedes and previous.stage=new.stage) then
    return new;
  end if;
  raise exception 'Choose a hiring stage for this outcome' using errcode='23514';
end $$;

revoke all on function workspace_private.validate_hiring_outcome_stage() from public,anon,authenticated;
create trigger validate_hiring_outcome_stage before insert on public.workspace_outcomes
for each row execute function workspace_private.validate_hiring_outcome_stage();

grant insert (round_label) on public.interviews to authenticated;
