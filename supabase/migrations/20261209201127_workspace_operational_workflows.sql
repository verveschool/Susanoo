-- Review migration. Existing tracker facts and the original complete flag are preserved.
-- No financial rules, inferred outcomes, or real fixtures are introduced.
create schema if not exists workspace_private;
revoke all on schema workspace_private from public, anon, authenticated;

create function public.workspace_valid_reason(kind text, code text) returns boolean
  language sql immutable strict set search_path = '' as $$
  select case kind
    when 'action' then code in ('work_carried_out', 'contact_made', 'no_response', 'incorrect_contact', 'follow_up_requested', 'no_longer_needed', 'completed_by_colleague', 'dependency_pending', 'invoice_disputed', 'documentation_missing', 'agreement_disputed', 'allocation_pending', 'superseded', 'contact_unavailable', 'unknown', 'not_confirmed', 'not_provided', 'other')
    when 'requirement' then code in ('filled', 'hiring_paused', 'role_cancelled', 'budget_withdrawn', 'priorities_changed', 'role_changed', 'filled_elsewhere', 'partner_unresponsive', 'terms_not_agreed', 'no_longer_valid', 'unknown', 'not_confirmed', 'not_provided', 'other')
    when 'application' then code in ('candidate_withdrew', 'candidate_unavailable', 'employer_declined', 'compensation_mismatch', 'role_changed', 'role_mismatch', 'assessment_criteria_unmet', 'position_cancelled', 'accepted_other_offer', 'interview_not_held', 'communication_breakdown', 'unknown', 'not_confirmed', 'not_provided', 'other')
    when 'introduction' then code in ('candidate_withdrew', 'candidate_unavailable', 'employer_declined', 'compensation_mismatch', 'role_changed', 'role_mismatch', 'assessment_criteria_unmet', 'position_cancelled', 'accepted_other_offer', 'interview_not_held', 'communication_breakdown', 'profile_shared', 'candidate_declined', 'unknown', 'not_confirmed', 'not_provided', 'other')
    when 'hiring_decision' then code in ('candidate_withdrew', 'candidate_unavailable', 'employer_declined', 'compensation_mismatch', 'role_changed', 'role_mismatch', 'assessment_criteria_unmet', 'position_cancelled', 'accepted_other_offer', 'interview_not_held', 'communication_breakdown', 'unknown', 'not_confirmed', 'not_provided', 'other')
    when 'interview' then code in ('held', 'rescheduled', 'candidate_unavailable', 'employer_unavailable', 'candidate_withdrew', 'assessment_criteria_unmet', 'offer_extended', 'no_decision', 'unknown', 'not_confirmed', 'not_provided', 'other')
    when 'placement' then code in ('joined', 'did_not_join', 'placement_ended', 'resigned', 'employment_ended', 'terms_changed', 'compensation_mismatch', 'working_conditions_changed', 'role_withdrawn', 'mutual_separation', 'unknown', 'not_confirmed', 'not_provided', 'other')
    else false end
$$;
revoke all on function public.workspace_valid_reason(text,text) from public,anon,authenticated;
grant execute on function public.workspace_valid_reason(text,text) to authenticated;

-- Action context. Existing records intentionally retain missing owner/due/evidence.
alter table public.actions
  add column status text,
  add column owner_team text check (owner_team in ('Executive team','Talent Operations')),
  add column due_on date,
  add column reason text check (length(reason)<=600),
  add column next_step text check (length(next_step)<=600),
  add column source text check (length(source)<=300),
  add column evidence text check (length(evidence)<=1000),
  add column blocker text check (length(blocker)<=600),
  add column blocker_owner text check (length(blocker_owner)<=200),
  add column review_on date,
  add column outcome_reason text,
  add column outcome_note text check (length(outcome_note)<=1000),
  add column verification text check (verification in ('unknown','reported','confirmed')),
  add column outcome_source text check (length(outcome_source)<=300),
  add column outcome_evidence text check (length(outcome_evidence)<=1000),
  add column related_partner_id uuid references public.partners,
  add column related_requirement_id uuid references public.requirements,
  add column related_candidate_id uuid references public.candidates,
  add column related_submission_id uuid references public.submissions,
  add column related_interview_id uuid references public.interviews,
  add column related_placement_id uuid references public.placements,
  add column attention_on date generated always as (case when status='blocked' then review_on else due_on end) stored,
  add column version integer not null default 0,
  add column created_by uuid,
  add column updated_by uuid,
  add column updated_at timestamptz;
update public.actions set status=case when complete then 'completed' else 'open' end, updated_at=created_at;
alter table public.actions alter column status set not null, alter column status set default 'open',
  alter column updated_at set not null, alter column updated_at set default now(),
  add constraint valid_action_status check (status in ('open','in_progress','blocked','completed','cancelled','failed')),
  add constraint one_action_target check (num_nonnulls(related_partner_id,related_requirement_id,related_candidate_id,related_submission_id,related_interview_id,related_placement_id)<=1),
  add constraint single_action_owner check (num_nonnulls(scout_id,owner_team)<=1);
create index actions_review_queue on public.actions(status, attention_on, id);
create index actions_related_partner on public.actions(related_partner_id) where related_partner_id is not null;
create index actions_related_requirement on public.actions(related_requirement_id) where related_requirement_id is not null;
create index actions_related_submission on public.actions(related_submission_id) where related_submission_id is not null;

-- Column grants prevent clients forging actor/time or bypassing the audited status path.
revoke update(complete) on public.actions from authenticated;
grant insert (owner_team,due_on,reason,next_step,source,evidence,related_partner_id,related_requirement_id,related_candidate_id,related_submission_id,related_interview_id,related_placement_id) on public.actions to authenticated;
grant update (title,scout_id,owner_team,due_on,reason,next_step,source,evidence,status,blocker,blocker_owner,review_on,outcome_reason,outcome_note,verification,outcome_source,outcome_evidence,version) on public.actions to authenticated;

create table public.workspace_action_history (
  action_id uuid not null references public.actions,
  version integer not null,
  actor uuid not null,
  recorded_at timestamptz not null default now(),
  previous_record jsonb,
  current_record jsonb not null,
  primary key(action_id,version)
);
alter table public.workspace_action_history enable row level security;
revoke all on public.workspace_action_history from public,anon,authenticated;
grant select on public.workspace_action_history to authenticated;
-- A transferred action does not expose the former scout's previous snapshots.
create policy read_action_history on public.workspace_action_history for select to authenticated using (
  exists (select 1 from public.actions a join public.workspace_members m on true
    where a.id=action_id and (m.role='executive' or
      (m.role='scout' and a.scout_id=m.scout_id and current_record->>'scout_id'=m.scout_id::text
       and (previous_record is null or previous_record->>'scout_id'=m.scout_id::text))))
);

create function workspace_private.guard_action() returns trigger
language plpgsql set search_path = '' as $$
declare valid_target boolean := true;
begin
  if auth.uid() is null then raise exception 'A workspace actor is required' using errcode='42501'; end if;
  if num_nonnulls(new.scout_id,new.owner_team)<>1 or new.due_on is null
      or nullif(btrim(new.reason),'') is null or nullif(btrim(new.next_step),'') is null then
    raise exception 'Action needs an owner, reason, due date and next step' using errcode='23514';
  end if;
  if tg_op='INSERT' then
    new.created_by:=auth.uid();
    new.version:=0;
    new.status:='open';
  else
    if new.version<>old.version+1 then raise exception 'Stale action version' using errcode='40001'; end if;
    if new.status<>old.status and not (case old.status
      when 'open' then new.status in ('in_progress','blocked','completed','cancelled')
      when 'in_progress' then new.status in ('blocked','completed','failed','cancelled')
      when 'blocked' then new.status in ('in_progress','cancelled')
      when 'completed' then new.status='open'
      when 'cancelled' then new.status='open'
      when 'failed' then new.status='open'
      else false end) then
      raise exception 'Invalid action transition' using errcode='23514';
    end if;
  end if;
  -- Validate linked records for the current actor AND the assigned scout, rather than
  -- allowing executives to expose another scout's private candidate record via a task.
  if new.related_partner_id is not null then
    select exists(select 1 from public.partners where id=new.related_partner_id) into valid_target;
  elsif new.related_requirement_id is not null then
    select exists(select 1 from public.requirements where id=new.related_requirement_id) into valid_target;
  elsif new.related_candidate_id is not null then
    select exists(select 1 from public.candidates c where c.id=new.related_candidate_id and
      (new.scout_id is null or c.scout_id=new.scout_id or exists(select 1 from public.submissions s where s.candidate_id=c.id and s.scout_id=new.scout_id))) into valid_target;
  elsif new.related_submission_id is not null then
    select exists(select 1 from public.submissions s where s.id=new.related_submission_id and (new.scout_id is null or s.scout_id=new.scout_id)) into valid_target;
  elsif new.related_interview_id is not null then
    select exists(select 1 from public.interviews i join public.submissions s on s.id=i.submission_id where i.id=new.related_interview_id and (new.scout_id is null or s.scout_id=new.scout_id)) into valid_target;
  elsif new.related_placement_id is not null then
    select exists(select 1 from public.placements p join public.submissions s on s.id=p.submission_id where p.id=new.related_placement_id and (new.scout_id is null or s.scout_id=new.scout_id)) into valid_target;
  end if;
  if not valid_target then raise exception 'Linked record is not available to the action owner' using errcode='42501'; end if;
  if new.status='blocked' then
    if nullif(btrim(new.blocker),'') is null or nullif(btrim(new.blocker_owner),'') is null or new.review_on is null then
      raise exception 'Blocked action needs blocker, responsible party and review date' using errcode='23514';
    end if;
  else
    new.blocker:=null; new.blocker_owner:=null; new.review_on:=null;
  end if;
  if new.status in ('completed','failed','cancelled') then
    if not coalesce(public.workspace_valid_reason('action',new.outcome_reason),false)
       or nullif(btrim(new.outcome_note),'') is null or new.verification is null then
      raise exception 'Closed action needs a reason, factual outcome and verification' using errcode='23514';
    end if;
    if new.verification in ('reported','confirmed') and nullif(btrim(new.outcome_source),'') is null
       or new.verification='confirmed' and nullif(btrim(new.outcome_evidence),'') is null then
      raise exception 'Reported outcome needs a source; confirmed outcome also needs evidence' using errcode='23514';
    end if;
  else
    new.outcome_reason:=null; new.outcome_note:=null; new.verification:=null;
    new.outcome_source:=null; new.outcome_evidence:=null;
  end if;
  -- Retain legacy flag as a closed-action compatibility projection.
  new.complete:=new.status in ('completed','failed','cancelled');
  new.updated_by:=auth.uid(); new.updated_at:=now();
  return new;
end $$;
revoke all on function workspace_private.guard_action() from public,anon,authenticated;
create trigger guard_workspace_action before insert or update on public.actions
for each row execute function workspace_private.guard_action();

-- Private trigger functions write immutable history in the SAME transaction as the mutation.
-- They are not exposed as Data API RPCs and cannot be executed by ordinary clients.
create function workspace_private.audit_action() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'A workspace actor is required' using errcode='42501'; end if;
  insert into public.workspace_action_history(action_id,version,actor,previous_record,current_record)
    values(new.id,new.version,auth.uid(),case when tg_op='UPDATE' then to_jsonb(old) else null end,to_jsonb(new));
  return new;
end $$;
revoke all on function workspace_private.audit_action() from public,anon,authenticated;
create trigger audit_workspace_action after insert or update on public.actions
for each row execute function workspace_private.audit_action();

-- Stage-specific outcomes. The target is a real FK, the stage is explicit, and corrections
-- append new facts without altering the previous entry. A unique supersedes key rejects races.
create table public.workspace_outcomes (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('requirement','application','introduction','hiring_decision','interview','placement')),
  requirement_id uuid references public.requirements,
  submission_id uuid references public.submissions,
  interview_id uuid references public.interviews,
  placement_id uuid references public.placements,
  stage text not null check (length(btrim(stage)) between 1 and 120),
  outcome text not null check (outcome in ('successful','unsuccessful','cancelled','withdrawn','unknown')),
  reason_code text not null,
  context text check (length(context)<=1000),
  source text check (length(source)<=300),
  evidence text check (length(evidence)<=1000),
  verification text not null check (verification in ('reported','confirmed','unknown')),
  occurred_on date not null,
  follow_up text check (length(follow_up)<=600),
  follow_up_owner text check (length(follow_up_owner)<=200),
  supersedes uuid unique references public.workspace_outcomes,
  recorded_by uuid not null default auth.uid(),
  recorded_at timestamptz not null default now(),
  check (num_nonnulls(requirement_id,submission_id,interview_id,placement_id)=1),
  check (case kind when 'requirement' then requirement_id is not null when 'interview' then interview_id is not null
    when 'placement' then placement_id is not null else submission_id is not null end),
  check (public.workspace_valid_reason(kind,reason_code)),
  check (reason_code<>'other' or nullif(btrim(context),'') is not null),
  check (verification='unknown' or nullif(btrim(source),'') is not null),
  check (verification<>'confirmed' or nullif(btrim(evidence),'') is not null),
  check ((nullif(btrim(follow_up),'') is null)=(nullif(btrim(follow_up_owner),'') is null))
);
create index outcomes_requirement on public.workspace_outcomes(requirement_id,recorded_at desc);
create index outcomes_submission on public.workspace_outcomes(submission_id,recorded_at desc);
create index outcomes_interview on public.workspace_outcomes(interview_id,recorded_at desc);
create index outcomes_placement on public.workspace_outcomes(placement_id,recorded_at desc);
alter table public.workspace_outcomes enable row level security;
revoke all on public.workspace_outcomes from public,anon,authenticated;
grant select,insert (id,kind,requirement_id,submission_id,interview_id,placement_id,stage,outcome,reason_code,context,source,evidence,verification,occurred_on,follow_up,follow_up_owner,supersedes) on public.workspace_outcomes to authenticated;
create policy read_outcomes on public.workspace_outcomes for select to authenticated using (
  exists(select 1 from public.workspace_members m where m.role='executive' or (m.role='scout' and (
    exists(select 1 from public.submissions s where s.id=submission_id and s.scout_id=m.scout_id)
    or exists(select 1 from public.interviews i join public.submissions s on s.id=i.submission_id where i.id=interview_id and s.scout_id=m.scout_id)
    or exists(select 1 from public.placements p join public.submissions s on s.id=p.submission_id where p.id=placement_id and s.scout_id=m.scout_id)
  )))
);
create policy write_outcomes on public.workspace_outcomes for insert to authenticated with check (
  recorded_by=auth.uid() and exists(select 1 from public.workspace_members m where m.role='executive' or (m.role='scout' and (
    exists(select 1 from public.submissions s where s.id=submission_id and s.scout_id=m.scout_id)
    or exists(select 1 from public.interviews i join public.submissions s on s.id=i.submission_id where i.id=interview_id and s.scout_id=m.scout_id)
  )))
);
create function workspace_private.guard_outcome() returns trigger
language plpgsql set search_path = '' as $$
declare prior public.workspace_outcomes%rowtype;
begin
  if new.occurred_on > (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'Outcome date cannot be in the future' using errcode='23514';
  end if;
  if new.supersedes is not null then
    select * into prior from public.workspace_outcomes where id=new.supersedes;
    if not found or prior.kind<>new.kind or
        row(prior.requirement_id,prior.submission_id,prior.interview_id,prior.placement_id)
          is distinct from row(new.requirement_id,new.submission_id,new.interview_id,new.placement_id) then
      raise exception 'Correction must refer to the same visible record and outcome kind' using errcode='23514';
    end if;
  end if;
  return new;
end $$;
revoke all on function workspace_private.guard_outcome() from public,anon,authenticated;
create trigger guard_workspace_outcome before insert on public.workspace_outcomes
for each row execute function workspace_private.guard_outcome();

-- Requirement lifecycle is kept separate from partner-readable requirement records.
-- Legacy status is deliberately "not recorded" until reviewed; new requirements start at draft.
create table public.workspace_requirement_states (
  requirement_id uuid not null references public.requirements,
  version integer not null check(version>0),
  status text not null check(status in ('draft','brief_confirmed','sourcing','interviewing','paused','filled','cancelled','unsuccessful')),
  is_correction boolean not null default false,
  reason text not null check(length(btrim(reason)) between 1 and 1000),
  recorded_by uuid not null default auth.uid(),
  recorded_at timestamptz not null default now(),
  primary key(requirement_id,version)
);
alter table public.workspace_requirement_states enable row level security;
revoke all on public.workspace_requirement_states from public,anon,authenticated;
grant select,insert(requirement_id,version,status,reason,is_correction) on public.workspace_requirement_states to authenticated;
create policy read_requirement_states on public.workspace_requirement_states for select to authenticated using (
  exists(select 1 from public.workspace_members m where m.role='executive')
);
create policy write_requirement_states on public.workspace_requirement_states for insert to authenticated with check (
  recorded_by=auth.uid() and exists(select 1 from public.workspace_members m where m.role='executive')
);
create function workspace_private.guard_requirement_state() returns trigger language plpgsql set search_path = '' as $$
declare prior public.workspace_requirement_states%rowtype;
begin
  select * into prior from public.workspace_requirement_states where requirement_id=new.requirement_id order by version desc limit 1;
  if new.version<>coalesce(prior.version,0)+1 then
    raise exception 'Stale requirement version' using errcode='40001';
  end if;
  if prior.version is not null and not new.is_correction and not (case prior.status
    when 'draft' then new.status in ('brief_confirmed','cancelled')
    when 'brief_confirmed' then new.status in ('sourcing','paused','cancelled')
    when 'sourcing' then new.status in ('interviewing','filled','paused','cancelled','unsuccessful')
    when 'interviewing' then new.status in ('sourcing','filled','paused','cancelled','unsuccessful')
    when 'paused' then new.status in ('sourcing','cancelled','unsuccessful')
    when 'cancelled' then new.status='draft'
    when 'unsuccessful' then new.status='draft'
    else false end) then
      raise exception 'Invalid requirement transition' using errcode='23514';
  end if;
  return new;
end $$;
revoke all on function workspace_private.guard_requirement_state() from public,anon,authenticated;
create trigger guard_requirement_state before insert on public.workspace_requirement_states
for each row execute function workspace_private.guard_requirement_state();

-- Only the latest recorded state; underlying RLS denies partner/scout access.
create view public.workspace_requirement_current with (security_invoker=true) as
select distinct on (requirement_id) requirement_id,status,version
from public.workspace_requirement_states order by requirement_id,version desc;
revoke all on public.workspace_requirement_current from public,anon,authenticated;
grant select on public.workspace_requirement_current to authenticated;

-- Role-specific assessment criteria and evidence; reviews are never partner-readable.
create table public.workspace_assessment_criteria (
  id uuid primary key default gen_random_uuid(),
  requirement_id uuid not null references public.requirements,
  criterion text not null check(length(btrim(criterion)) between 1 and 200),
  relevance text not null check(length(btrim(relevance)) between 1 and 600),
  recorded_by uuid not null default auth.uid(),
  recorded_at timestamptz not null default now(),
  unique(requirement_id,criterion)
);
alter table public.workspace_assessment_criteria enable row level security;
revoke all on public.workspace_assessment_criteria from public,anon,authenticated;
grant select,insert(requirement_id,criterion,relevance) on public.workspace_assessment_criteria to authenticated;
create policy read_assessment_criteria on public.workspace_assessment_criteria for select to authenticated using (
  exists(select 1 from public.workspace_members m where m.role in ('executive','scout'))
);
create policy create_assessment_criteria on public.workspace_assessment_criteria for insert to authenticated with check (
  recorded_by=auth.uid() and exists(select 1 from public.workspace_members m where m.role='executive')
);
create table public.workspace_assessments (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions,
  criterion_id uuid not null references public.workspace_assessment_criteria,
  observation text not null check(length(btrim(observation)) between 1 and 1000),
  evidence text not null check(length(btrim(evidence)) between 1 and 1000),
  reviewed_on date not null,
  uncertainty text check(length(uncertainty)<=600),
  recommendation text not null check(recommendation in ('no_recommendation','proceed','review_further','do_not_proceed')),
  recommendation_reason text check(length(recommendation_reason)<=1000),
  supersedes uuid unique references public.workspace_assessments,
  reviewer uuid not null default auth.uid(),
  recorded_at timestamptz not null default now(),
  check(recommendation='no_recommendation' or nullif(btrim(recommendation_reason),'') is not null)
);
create index assessments_submission on public.workspace_assessments(submission_id,recorded_at desc);
alter table public.workspace_assessments enable row level security;
revoke all on public.workspace_assessments from public,anon,authenticated;
grant select,insert(id,submission_id,criterion_id,observation,evidence,reviewed_on,uncertainty,recommendation,recommendation_reason,supersedes) on public.workspace_assessments to authenticated;
create policy read_assessments on public.workspace_assessments for select to authenticated using (
  exists(select 1 from public.workspace_members m where m.role in ('executive','scout')) and exists(select 1 from public.submissions s where s.id=submission_id)
);
create policy create_assessments on public.workspace_assessments for insert to authenticated with check (
  reviewer=auth.uid() and exists(select 1 from public.workspace_members m where m.role in ('executive','scout')) and exists(select 1 from public.submissions s where s.id=submission_id)
);
create function workspace_private.guard_assessment() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.reviewed_on > (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'Review date cannot be in the future' using errcode='23514';
  end if;
  if not exists(select 1 from public.submissions s join public.workspace_assessment_criteria c on c.requirement_id=s.requirement_id where s.id=new.submission_id and c.id=new.criterion_id) then
    raise exception 'Criterion must belong to the submission requirement' using errcode='23514';
  end if;
  if new.supersedes is not null and not exists(select 1 from public.workspace_assessments a where a.id=new.supersedes and a.submission_id=new.submission_id and a.criterion_id=new.criterion_id) then
    raise exception 'Correction must refer to the same criterion and submission' using errcode='23514';
  end if;
  return new;
end $$;
revoke all on function workspace_private.guard_assessment() from public,anon,authenticated;
create trigger guard_workspace_assessment before insert on public.workspace_assessments
for each row execute function workspace_private.guard_assessment();

-- Commercial context only. No assumption that the brand is the contracting entity,
-- the agreement is executed, or a fee is earned. No finance posting is enabled.
create table public.workspace_partner_owners (
  id uuid primary key default gen_random_uuid(), partner_id uuid not null references public.partners,
  owner_label text not null check(length(btrim(owner_label)) between 1 and 200),
  source text not null check(length(btrim(source)) between 1 and 300),
  recorded_by uuid not null default auth.uid(), recorded_at timestamptz not null default now()
);
create index partner_owner_history on public.workspace_partner_owners(partner_id,recorded_at desc);
create table public.workspace_legal_entities (
  id uuid primary key default gen_random_uuid(), partner_id uuid not null references public.partners,
  legal_name text not null check(length(btrim(legal_name)) between 1 and 200),
  reference text check(length(reference)<=300),
  verification text not null check(verification in ('reported','confirmed','unknown')),
  source text not null check(length(btrim(source)) between 1 and 300),
  recorded_by uuid not null default auth.uid(), recorded_at timestamptz not null default now(),
  unique(partner_id,legal_name)
);
create table public.workspace_agreement_versions (
  id uuid primary key default gen_random_uuid(), entity_id uuid not null references public.workspace_legal_entities,
  agreement_reference text not null check(length(btrim(agreement_reference)) between 1 and 200),
  version_label text not null check(length(btrim(version_label)) between 1 and 120),
  status text not null check(status in ('unknown','draft','executed','expired','terminated')),
  effective_on date,
  source text not null check(length(btrim(source)) between 1 and 300),
  evidence text check(length(evidence)<=1000),
  recorded_by uuid not null default auth.uid(), recorded_at timestamptz not null default now(),
  unique(entity_id,agreement_reference,version_label),
  check(status<>'executed' or (effective_on is not null and nullif(btrim(evidence),'') is not null))
);
do $$
declare relation text; cols text;
begin
  for relation,cols in select * from (values
    ('workspace_partner_owners','partner_id,owner_label,source'),
    ('workspace_legal_entities','partner_id,legal_name,reference,verification,source'),
    ('workspace_agreement_versions','entity_id,agreement_reference,version_label,status,effective_on,source,evidence')
  ) allowed(tbl,columns) loop
    execute format('alter table public.%I enable row level security',relation);
    execute format('revoke all on public.%I from public,anon,authenticated',relation);
    execute format('grant select,insert(%s) on public.%I to authenticated',cols,relation);
    execute format('create policy executive_read on public.%I for select to authenticated using (exists(select 1 from public.workspace_members m where m.role=''executive''))',relation);
    execute format('create policy executive_insert on public.%I for insert to authenticated with check (recorded_by=auth.uid() and exists(select 1 from public.workspace_members m where m.role=''executive''))',relation);
  end loop;
end $$;

-- Agreement-specific commercial rule snapshots. Recording a transcription does not
-- approve a calculation or establish entitlement. Never default rates or contractual dates.
create table public.workspace_agreement_rules (
  id uuid primary key default gen_random_uuid(),
  agreement_version_id uuid not null references public.workspace_agreement_versions,
  currency text check (currency ~ '^[A-Z]{3}$'),
  fee_rate_bps integer check (fee_rate_bps between 0 and 10000),
  fee_basis text check(length(fee_basis)<=1000),
  basis_inclusions text check(length(basis_inclusions)<=1000),
  basis_exclusions text check(length(basis_exclusions)<=1000),
  earning_event text check(earning_event in ('actual_joining','continuous_employment','other')),
  qualifying_days integer check(qualifying_days between 0 and 36500),
  qualifying_day_basis text check(qualifying_day_basis in ('calendar','business')),
  continuous_employment_required boolean,
  earning_conditions text check(length(earning_conditions)<=1000),
  due_event text check(due_event in ('actual_joining','fee_entitlement','invoice_issue','invoice_receipt','other')),
  due_offset_days integer check(due_offset_days between 0 and 36500),
  due_day_basis text check(due_day_basis in ('calendar','business')),
  due_conditions text check(length(due_conditions)<=1000),
  replacement_start text check(replacement_start in ('actual_joining','fee_entitlement','other')),
  replacement_days integer check(replacement_days between 0 and 36500),
  replacement_day_basis text check(replacement_day_basis in ('calendar','business')),
  replacement_requires_earned_fee boolean,
  replacement_limit integer check(replacement_limit between 0 and 1000),
  replacement_eligible_events text check(length(replacement_eligible_events)<=1000),
  replacement_exclusions text check(length(replacement_exclusions)<=1000),
  replacement_remedy text check(length(replacement_remedy)<=1000),
  refund_treatment text check(length(refund_treatment)<=1000),
  introduction_window_value integer check(introduction_window_value between 0 and 36500),
  introduction_window_unit text check(introduction_window_unit in ('calendar_days','business_days','calendar_months')),
  introduction_scope text check(length(introduction_scope)<=1000),
  prior_consideration_exception text check(length(prior_consideration_exception)<=1000),
  billing_dispute_terms text check(length(billing_dispute_terms)<=1000),
  tax_treatment text check(length(tax_treatment)<=1000),
  late_payment_terms text check(length(late_payment_terms)<=1000),
  source text not null check(length(btrim(source)) between 1 and 300),
  evidence text check(length(evidence)<=1000),
  verification text not null check(verification in ('unknown','reported','confirmed')),
  supersedes uuid unique references public.workspace_agreement_rules,
  recorded_by uuid not null default auth.uid(),
  recorded_at timestamptz not null default now(),
  check((qualifying_days is null)=(qualifying_day_basis is null)),
  check((due_offset_days is null)=(due_day_basis is null)),
  check((replacement_days is null)=(replacement_day_basis is null)),
  check((introduction_window_value is null)=(introduction_window_unit is null)),
  check(verification<>'confirmed' or nullif(btrim(evidence),'') is not null)
);
create unique index agreement_rules_one_root on public.workspace_agreement_rules(agreement_version_id) where supersedes is null;
create index agreement_rules_history on public.workspace_agreement_rules(agreement_version_id,recorded_at desc);
alter table public.workspace_agreement_rules enable row level security;
revoke all on public.workspace_agreement_rules from public,anon,authenticated;
grant select,insert(id,agreement_version_id,currency,fee_rate_bps,fee_basis,basis_inclusions,basis_exclusions,earning_event,qualifying_days,qualifying_day_basis,continuous_employment_required,earning_conditions,due_event,due_offset_days,due_day_basis,due_conditions,replacement_start,replacement_days,replacement_day_basis,replacement_requires_earned_fee,replacement_limit,replacement_eligible_events,replacement_exclusions,replacement_remedy,refund_treatment,introduction_window_value,introduction_window_unit,introduction_scope,prior_consideration_exception,billing_dispute_terms,tax_treatment,late_payment_terms,source,evidence,verification,supersedes) on public.workspace_agreement_rules to authenticated;
create policy executive_read_agreement_rules on public.workspace_agreement_rules for select to authenticated using (
  exists(select 1 from public.workspace_members m where m.role='executive')
);
create policy executive_insert_agreement_rules on public.workspace_agreement_rules for insert to authenticated with check (
  recorded_by=auth.uid() and exists(select 1 from public.workspace_members m where m.role='executive')
);
create function workspace_private.guard_agreement_rules() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.supersedes is not null and not exists(
    select 1 from public.workspace_agreement_rules prior_rule
    where prior_rule.id=new.supersedes and prior_rule.agreement_version_id=new.agreement_version_id
  ) then
    raise exception 'Rule correction must refer to the same agreement version' using errcode='23514';
  end if;
  return new;
end $$;
revoke all on function workspace_private.guard_agreement_rules() from public,anon,authenticated;
create trigger guard_agreement_rules before insert on public.workspace_agreement_rules
for each row execute function workspace_private.guard_agreement_rules();

-- Explicit placement-to-agreement lineage, separate from earned fees and posting.
create table public.workspace_placement_agreement_links (
  id uuid primary key default gen_random_uuid(),
  placement_id uuid not null references public.placements,
  agreement_version_id uuid not null references public.workspace_agreement_versions,
  source text not null check(length(btrim(source)) between 1 and 300),
  evidence text check(length(evidence)<=1000),
  verification text not null check(verification in ('unknown','reported','confirmed')),
  supersedes uuid unique references public.workspace_placement_agreement_links,
  recorded_by uuid not null default auth.uid(),
  recorded_at timestamptz not null default now(),
  check(verification<>'confirmed' or nullif(btrim(evidence),'') is not null)
);
create unique index placement_agreement_one_root on public.workspace_placement_agreement_links(placement_id) where supersedes is null;
create index placement_agreement_history on public.workspace_placement_agreement_links(placement_id,recorded_at desc);
alter table public.workspace_placement_agreement_links enable row level security;
revoke all on public.workspace_placement_agreement_links from public,anon,authenticated;
grant select,insert(id,placement_id,agreement_version_id,source,evidence,verification,supersedes) on public.workspace_placement_agreement_links to authenticated;
create policy executive_read_placement_agreement on public.workspace_placement_agreement_links for select to authenticated using (
  exists(select 1 from public.workspace_members m where m.role='executive')
);
create policy executive_insert_placement_agreement on public.workspace_placement_agreement_links for insert to authenticated with check (
  recorded_by=auth.uid() and exists(select 1 from public.workspace_members m where m.role='executive')
);
create function workspace_private.guard_placement_agreement() returns trigger language plpgsql set search_path = '' as $$
begin
  if not exists (
    select 1 from public.placements p join public.submissions s on s.id=p.submission_id
    join public.requirements r on r.id=s.requirement_id
    join public.workspace_legal_entities e on e.partner_id=r.partner_id
    join public.workspace_agreement_versions v on v.entity_id=e.id
    where p.id=new.placement_id and v.id=new.agreement_version_id
  ) then raise exception 'Agreement must belong to the placement partner' using errcode='23514'; end if;
  if new.supersedes is not null and not exists (
    select 1 from public.workspace_placement_agreement_links prior_link
    where prior_link.id=new.supersedes and prior_link.placement_id=new.placement_id
  ) then raise exception 'Correction must refer to the same placement' using errcode='23514'; end if;
  return new;
end $$;
revoke all on function workspace_private.guard_placement_agreement() from public,anon,authenticated;
create trigger guard_placement_agreement before insert on public.workspace_placement_agreement_links
for each row execute function workspace_private.guard_placement_agreement();

-- Record creation/release/revocation history. Historical imported records gain no fabricated actor.
create table public.workspace_record_events (
  id uuid primary key default gen_random_uuid(),
  record_type text not null check(record_type in ('partners','requirements','candidates','submissions','interviews','placements','partner_releases')),
  record_id uuid not null,
  event_type text not null check(event_type in ('created','released','revoked')),
  actor uuid,
  recorded_at timestamptz not null default now(),
  partner_id uuid,
  submission_id uuid
);
create index record_events_target on public.workspace_record_events(record_type,record_id,recorded_at desc);
alter table public.workspace_record_events enable row level security;
revoke all on public.workspace_record_events from public,anon,authenticated;
grant select on public.workspace_record_events to authenticated;
create policy read_record_events on public.workspace_record_events for select to authenticated using (
  exists(select 1 from public.workspace_members m where m.role='executive' or (m.role='scout' and (
    (record_type='candidates' and exists(select 1 from public.candidates c where c.id=record_id))
    or (record_type='submissions' and exists(select 1 from public.submissions s where s.id=record_id))
    or (record_type='interviews' and exists(select 1 from public.interviews i where i.id=record_id))
    or (record_type='placements' and exists(select 1 from public.placements p where p.id=record_id))
  )))
);
create function workspace_private.log_created_record() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    insert into public.workspace_record_events(record_type,record_id,event_type,actor)
      values(tg_table_name,new.id,'created',auth.uid());
    if tg_table_name='requirements' then
      insert into public.workspace_requirement_states(requirement_id,version,status,reason,recorded_by)
        values(new.id,1,'draft','New requirement created',auth.uid());
    end if;
  end if;
  return new;
end $$;
revoke all on function workspace_private.log_created_record() from public,anon,authenticated;
do $$
declare relation text;
begin
  foreach relation in array array['partners','requirements','candidates','submissions','interviews','placements'] loop
    execute format('create trigger log_created_record after insert on public.%I for each row execute function workspace_private.log_created_record()',relation);
  end loop;
end $$;

-- Bind partner releases to the real hiring relation. Never infer an introduction
-- from absence of a tracker stage. Keep historic release rows untouched.
create function workspace_private.guard_partner_release() returns trigger language plpgsql set search_path = '' as $$
declare actual record;
begin
  select s.id, c.name, r.title, r.partner_id, coalesce(s.display_stage,'Shared') as stage
    into actual from public.submissions s join public.candidates c on c.id=s.candidate_id
    join public.requirements r on r.id=s.requirement_id where s.id=new.submission_id;
  if not found or row(new.partner_id,new.candidate_name,new.requirement,new.stage)
      is distinct from row(actual.partner_id,actual.name,actual.title,actual.stage) then
    raise exception 'Release must match the linked submission and partner' using errcode='23514';
  end if;
  return new;
end $$;
revoke all on function workspace_private.guard_partner_release() from public,anon,authenticated;
create trigger guard_partner_release before insert on public.partner_releases
for each row execute function workspace_private.guard_partner_release();
create function workspace_private.audit_partner_release() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    if tg_op='DELETE' then
      insert into public.workspace_record_events(record_type,record_id,event_type,actor,partner_id,submission_id)
        values('partner_releases',old.id,'revoked',auth.uid(),old.partner_id,old.submission_id);
    else
      insert into public.workspace_record_events(record_type,record_id,event_type,actor,partner_id,submission_id)
        values('partner_releases',new.id,'released',auth.uid(),new.partner_id,new.submission_id);
    end if;
  end if;
  return null;
end $$;
revoke all on function workspace_private.audit_partner_release() from public,anon,authenticated;
create trigger audit_partner_release after insert or delete on public.partner_releases
for each row execute function workspace_private.audit_partner_release();

create function public.workspace_workflow_version() returns integer
language sql stable set search_path = '' as $$ select 2 $$;
revoke all on function public.workspace_workflow_version() from public,anon,authenticated;
grant execute on function public.workspace_workflow_version() to authenticated;
