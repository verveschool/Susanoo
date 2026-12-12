export const actionStates = {
  open: 'Open', in_progress: 'In progress', blocked: 'Blocked',
  completed: 'Completed', cancelled: 'Cancelled', failed: 'Failed',
};

export const actionTransitions = {
  open: ['in_progress', 'blocked', 'completed', 'cancelled'],
  in_progress: ['blocked', 'completed', 'failed', 'cancelled'],
  blocked: ['in_progress', 'cancelled'],
  completed: ['open'],
  cancelled: ['open'],
  failed: ['open'],
};

export const requirementTransitions = {
  draft: ['brief_confirmed', 'cancelled'],
  brief_confirmed: ['sourcing', 'paused', 'cancelled'],
  sourcing: ['interviewing', 'filled', 'paused', 'cancelled', 'unsuccessful'],
  interviewing: ['sourcing', 'filled', 'paused', 'cancelled', 'unsuccessful'],
  paused: ['sourcing', 'cancelled', 'unsuccessful'],
  filled: [], cancelled: ['draft'], unsuccessful: ['draft'],
};

export const hiringRequirementTransitions = {
  draft: ['open', 'closed_unfilled'],
  open: ['paused', 'filled', 'closed_unfilled'],
  paused: ['open', 'filled', 'closed_unfilled'],
  filled: [],
  closed_unfilled: ['draft'],
};

export function currentHiringRequirementState(status) {
  switch (status) {
    case 'brief_confirmed':
    case 'sourcing':
    case 'interviewing':
      return 'open';
    case 'cancelled':
    case 'unsuccessful':
      return 'closed_unfilled';
    default:
      return status;
  }
}

export const hiringStages = {
  requirement: {},
  application: { screening: 'Internal screening', internal_shortlist: 'Internal shortlist' },
  introduction: { profile_sent: 'Profile sent', client_shortlist: 'Client shortlist' },
  interview: { interview_attendance: 'Interview attendance', round_feedback: 'Round feedback' },
  hiring_decision: {
    final_selection: 'Final selection',
    offer_issued: 'Offer issued',
    offer_response: 'Offer response',
  },
  placement: { joining: 'Joining', post_joining: 'Post-joining' },
};

export function validHiringStage(kind, stage) {
  if (kind === 'requirement') return true;
  return Object.hasOwn(hiringStages[kind] ?? {}, stage);
}

export const hiringOutcomeLabels = {
  screening: { successful: 'Passed screening', unsuccessful: 'Did not pass screening' },
  internal_shortlist: { successful: 'Internally shortlisted', unsuccessful: 'Not internally shortlisted' },
  profile_sent: { successful: 'Sent to client', unsuccessful: 'Sending failed' },
  client_shortlist: { successful: 'Client shortlisted', unsuccessful: 'Client declined' },
  interview_attendance: { successful: 'Held', unsuccessful: 'Did not take place' },
  round_feedback: { successful: 'Advanced', unsuccessful: 'Did not advance' },
  final_selection: { successful: 'Selected for the role', unsuccessful: 'Not selected for the role' },
  offer_issued: { successful: 'Offer issued', unsuccessful: 'Offer not issued' },
  offer_response: { successful: 'Offer accepted', unsuccessful: 'Offer declined' },
  joining: { successful: 'Joined', unsuccessful: 'Did not join' },
};

const common = ['unknown', 'not_confirmed', 'not_provided', 'other'];
const application = ['candidate_withdrew', 'candidate_unavailable', 'employer_declined',
  'compensation_mismatch', 'role_changed', 'role_mismatch', 'assessment_criteria_unmet',
  'position_cancelled', 'accepted_other_offer', 'interview_not_held', 'communication_breakdown'];
export const outcomeReasons = Object.fromEntries(Object.entries({
  action: ['work_carried_out', 'contact_made', 'no_response', 'incorrect_contact',
    'follow_up_requested', 'no_longer_needed', 'completed_by_colleague', 'dependency_pending',
    'invoice_disputed', 'documentation_missing', 'agreement_disputed', 'allocation_pending', 'superseded', 'contact_unavailable'],
  application,
  hiring_decision: application,
  introduction: [...application, 'profile_shared', 'candidate_declined'],
  requirement: ['filled', 'hiring_paused', 'role_cancelled', 'budget_withdrawn',
    'priorities_changed', 'role_changed', 'filled_elsewhere', 'partner_unresponsive', 'terms_not_agreed', 'no_longer_valid'],
  interview: ['held', 'rescheduled', 'candidate_unavailable', 'employer_unavailable',
    'candidate_withdrew', 'assessment_criteria_unmet', 'offer_extended', 'no_decision'],
  placement: ['joined', 'did_not_join', 'placement_ended', 'resigned', 'employment_ended',
    'terms_changed', 'compensation_mismatch', 'working_conditions_changed', 'role_withdrawn', 'mutual_separation'],
  commercial: ['payment_received', 'partial_payment', 'invoice_disputed', 'invoice_incorrect',
    'documentation_missing', 'agreement_disputed', 'invoice_adjusted', 'obligation_voided'],
  collection: ['reminder_sent', 'payment_reported', 'partial_payment_reported', 'approval_pending',
    'date_postponed', 'contact_unavailable', 'allocation_pending', 'invoice_disputed'],
}).map(([type, reasons]) => [type, [...reasons, ...common]]));

export const terminalActionStates = ['completed', 'failed', 'cancelled'];

export function workflowDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function validateActionTransition(from, to, fields = {}) {
  if (!actionTransitions[from]?.includes(to)) return 'Choose an available status transition.';
  if (to === 'blocked' && (!fields.blocker?.trim() || !fields.blockerOwner?.trim()
      || !workflowDate(fields.reviewDate))) return 'Enter a blocker, responsible party and valid review date.';
  if (terminalActionStates.includes(to)) {
    if (!outcomeReasons.action.includes(fields.reason)) return 'Choose an action outcome reason.';
    if (!fields.outcome?.trim()) return 'Describe what happened when this action closed.';
  }
  return '';
}
