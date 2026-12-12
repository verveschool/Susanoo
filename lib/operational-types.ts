import { actionStates, actionTransitions, outcomeReasons, requirementTransitions, currentHiringRequirementState, hiringRequirementTransitions, hiringStages, hiringOutcomeLabels, validHiringStage, terminalActionStates, workflowDate } from "./workflow.mjs";
export { actionStates, actionTransitions, outcomeReasons, requirementTransitions, currentHiringRequirementState, hiringRequirementTransitions, hiringStages, hiringOutcomeLabels, validHiringStage, terminalActionStates, workflowDate };
export type ActionStatus = keyof typeof actionStates;
export type RequirementStatus = keyof typeof requirementTransitions | keyof typeof hiringRequirementTransitions;
export const activeStatuses: ActionStatus[] = ["open","in_progress","blocked"];
export const relatedFields = {
  partners:"related_partner_id", requirements:"related_requirement_id", candidates:"related_candidate_id",
  submissions:"related_submission_id", interviews:"related_interview_id", placements:"related_placement_id",
} as const;
export type RelatedSection = keyof typeof relatedFields;
export const targetFields = {
  requirements:"requirement_id", submissions:"submission_id", interviews:"interview_id", placements:"placement_id",
} as const;
export type OutcomeSection = keyof typeof targetFields;
export const outcomeKinds = {
  requirements:["requirement"], submissions:["application","introduction","hiring_decision"],
  interviews:["interview"], placements:["placement"],
} as const;
export const outcomes = ["successful","unsuccessful","cancelled","withdrawn","unknown"] as const;
export const verifications = ["unknown","reported","confirmed"] as const;
export function humanize(value?: string | null) {
  if (!value) return "Not recorded";
  const text = value.replaceAll("_"," ");
  return text.charAt(0).toUpperCase()+text.slice(1);
}
export function hiringStageLabel(kind: string, stage: string) {
  return (hiringStages as Record<string, Record<string, string>>)[kind]?.[stage] ?? stage;
}
export function hiringOutcomeLabel(kind: string, stage: string, outcome: string) {
  if (Object.hasOwn(hiringStages[kind as keyof typeof hiringStages] ?? {}, stage)) {
    return (hiringOutcomeLabels as Record<string, Record<string, string>>)[stage]?.[outcome] ?? humanize(outcome);
  }
  return humanize(outcome);
}
export function isRelatedSection(key: string): key is RelatedSection { return Object.hasOwn(relatedFields,key); }
export function isOutcomeSection(key: string): key is OutcomeSection { return Object.hasOwn(targetFields,key); }
export type ActionRecord = {
  id:string; title:string; status:ActionStatus; complete:boolean; scout_id:string|null;
  scouts:{name:string}|null; owner_team:string|null; due_on:string|null; attention_on:string|null;
  reason:string|null; next_step:string|null; source:string|null; evidence:string|null;
  blocker:string|null; blocker_owner:string|null; review_on:string|null; outcome_reason:string|null;
  outcome_note:string|null; verification:string|null; outcome_source:string|null; outcome_evidence:string|null;
  version:number; created_at:string; updated_at:string; created_by:string|null; updated_by:string|null;
} & Record<(typeof relatedFields)[RelatedSection],string|null>;
export type ActionHistory = {version:number;actor:string;recorded_at:string;previous_record:ActionRecord|null;current_record:ActionRecord};
export function actionOwner(record:ActionRecord) {
  return record.scouts?.name ?? record.owner_team ?? (record.scout_id ? "Assigned scout" : "Unassigned");
}
export function relatedAction(record:ActionRecord) {
  for(const section of Object.keys(relatedFields) as RelatedSection[]){
    const id=record[relatedFields[section]];
    if(id)return {section,id};
  }
  return null;
}
export type OutcomeRecord = {
  id:string; kind:string; stage:string; outcome:string; reason_code:string; context:string|null; source:string|null;
  evidence:string|null; verification:string; occurred_on:string; follow_up:string|null;
  follow_up_owner:string|null; supersedes:string|null; recorded_by:string; recorded_at:string;
};
export type RequirementState = {version:number;status:RequirementStatus;is_correction:boolean;reason:string;recorded_by:string;recorded_at:string};
export type Criterion = {id:string;criterion:string;relevance:string;recorded_by:string;recorded_at:string};
export type Assessment = {id:string;criterion_id:string;observation:string;evidence:string;reviewed_on:string;uncertainty:string|null;recommendation:string;recommendation_reason:string|null;supersedes:string|null;reviewer:string;recorded_at:string};
export type PartnerOwner = {id:string;owner_label:string;source:string;recorded_by:string;recorded_at:string};
export type AgreementRules = {
  id:string; agreement_version_id:string; currency:string|null; fee_rate_bps:number|null;
  fee_basis:string|null; basis_inclusions:string|null; basis_exclusions:string|null;
  earning_event:string|null; qualifying_days:number|null; qualifying_day_basis:string|null; continuous_employment_required:boolean|null; earning_conditions:string|null;
  due_event:string|null; due_offset_days:number|null; due_day_basis:string|null; due_conditions:string|null;
  replacement_start:string|null; replacement_days:number|null; replacement_day_basis:string|null; replacement_requires_earned_fee:boolean|null;
  replacement_limit:number|null; replacement_eligible_events:string|null; replacement_exclusions:string|null; replacement_remedy:string|null; refund_treatment:string|null;
  introduction_window_value:number|null; introduction_window_unit:string|null; introduction_scope:string|null; prior_consideration_exception:string|null;
  billing_dispute_terms:string|null; tax_treatment:string|null; late_payment_terms:string|null;
  source:string; evidence:string|null; verification:string; supersedes:string|null; recorded_by:string; recorded_at:string;
};
export type Agreement = {id:string;agreement_reference:string;version_label:string;status:string;effective_on:string|null;source:string;evidence:string|null;recorded_by:string;recorded_at:string;workspace_agreement_rules:AgreementRules[]};
export type LegalEntity = {id:string;legal_name:string;reference:string|null;verification:string;source:string;recorded_by:string;recorded_at:string;workspace_agreement_versions:Agreement[]};
export type PlacementAgreementLink = {id:string;agreement_version_id:string;source:string;evidence:string|null;verification:string;supersedes:string|null;recorded_by:string;recorded_at:string};
export type RecordEvent = {id:string;event_type:string;actor:string|null;recorded_at:string};
export function todayIndia() {
  return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata", year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
}
