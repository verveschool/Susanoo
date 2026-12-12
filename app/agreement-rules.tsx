import {randomUUID} from "node:crypto";
import {type Agreement,type AgreementRules,humanize} from "../lib/operational-types";
import {saveAgreementRules} from "./workflow-mutations";
import {Actor,MutationForm} from "./workflow-forms";
import type {View} from "./workspace-shell";

const events={
  earning:[["actual_joining","Actual employment commencement"],["continuous_employment","Completion of qualifying employment"],["other","Other (describe)"]],
  due:[["actual_joining","Actual joining"],["fee_entitlement","Fee entitlement / earned date"],["invoice_issue","Invoice issue"],["invoice_receipt","Invoice receipt"],["other","Other (describe)"]],
  replacement:[["actual_joining","Actual joining"],["fee_entitlement","Fee entitlement"],["other","Other (describe)"]],
} as const;
const dayBasis=[["calendar","Calendar days"],["business","Business days"]] as const;
const windowUnits=[["calendar_days","Calendar days"],["business_days","Business days"],["calendar_months","Calendar months"]] as const;
const percent=(bps:number|null|undefined)=>bps==null?"":(bps/100).toFixed(2).replace(/\.00$/,"");
const booleanText=(value:boolean|null|undefined)=>value===true?"Yes":value===false?"No":"Not recorded";
function Input({name,label,value,type="text",max}:{name:string;label:string;value?:string|number|null;type?:string;max?:number}){
  return <label className="field">{label}<input name={name} type={type} defaultValue={value??""} maxLength={max} min={type==="number"?0:undefined} max={type==="number"?36500:undefined}/></label>;
}
function Note({name,label,value}:{name:string;label:string;value?:string|null}){
  return <label className="field">{label}<textarea name={name} maxLength={1000} defaultValue={value??""}/></label>;
}
function Select({name,label,value,options}:{name:string;label:string;value?:string|null;options:readonly (readonly [string,string])[]}){
  return <label className="field">{label}<select name={name} defaultValue={value??""}><option value="">Not recorded</option>{options.map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label>;
}
function Bool({name,label,value}:{name:string;label:string;value?:boolean|null}){
  return <Select name={name} label={label} value={value==null?"":value?"yes":"no"} options={[["yes","Yes"],["no","No"]]}/>;
}
function Pair({count,basis,label,value,unit,units=dayBasis}:{count:string;basis:string;label:string;value?:number|null;unit?:string|null;units?:readonly (readonly [string,string])[]}){
  return <div className="field-pair"><Input name={count} label={label} type="number" value={value}/><Select name={basis} label="Period basis" value={unit} options={units}/></div>;
}
function RuleDetail({r}:{r:AgreementRules}){
  const period=(n:number|null,unit:string|null)=>n==null?"Not recorded":n+" "+(unit==="calendar"||unit==="business"?unit+" days":unit?humanize(unit).toLowerCase():"period");
  return <dl className="detail-grid compact">
    <div><dt>Fee rate</dt><dd>{r.fee_rate_bps==null?"Not recorded":percent(r.fee_rate_bps)+"%"}</dd></div>
    <div><dt>Currency</dt><dd>{r.currency??"Not recorded"}</dd></div>
    <div><dt>Calculation basis</dt><dd>{r.fee_basis??"Not recorded"}</dd></div>
    <div><dt>Included components</dt><dd>{r.basis_inclusions??"Not recorded"}</dd></div>
    <div><dt>Excluded components</dt><dd>{r.basis_exclusions??"Not recorded"}</dd></div>
    <div><dt>Entitlement event / period</dt><dd>{humanize(r.earning_event)} · {period(r.qualifying_days,r.qualifying_day_basis)}</dd></div>
    <div><dt>Continuous employment required</dt><dd>{booleanText(r.continuous_employment_required)}</dd></div>
    <div><dt>Qualifying conditions</dt><dd>{r.earning_conditions??"Not recorded"}</dd></div>
    <div><dt>Payment due starts from</dt><dd>{humanize(r.due_event)} · {period(r.due_offset_days,r.due_day_basis)}</dd></div>
    <div><dt>Payment conditions</dt><dd>{r.due_conditions??"Not recorded"}</dd></div>
    <div><dt>Replacement window</dt><dd>{humanize(r.replacement_start)} · {period(r.replacement_days,r.replacement_day_basis)}</dd></div>
    <div><dt>Replacement requires earned fee</dt><dd>{booleanText(r.replacement_requires_earned_fee)}</dd></div>
    <div><dt>Replacement limit / remedy</dt><dd>{r.replacement_limit??"Not recorded"}{r.replacement_remedy&&" · "+r.replacement_remedy}</dd></div>
    <div><dt>Eligible events</dt><dd>{r.replacement_eligible_events??"Not recorded"}</dd></div>
    <div><dt>Exclusions</dt><dd>{r.replacement_exclusions??"Not recorded"}</dd></div><div><dt>Refund treatment</dt><dd>{r.refund_treatment??"Not recorded"}</dd></div>
    <div><dt>Introduction window</dt><dd>{period(r.introduction_window_value,r.introduction_window_unit)}</dd></div><div><dt>Scope</dt><dd>{r.introduction_scope??"Not recorded"}</dd></div>
    <div><dt>Prior consideration exception</dt><dd>{r.prior_consideration_exception??"Not recorded"}</dd></div>
    <div><dt>Billing dispute terms</dt><dd>{r.billing_dispute_terms??"Not recorded"}</dd></div>
    <div><dt>Tax treatment</dt><dd>{r.tax_treatment??"Not recorded"}</dd></div><div><dt>Late payment terms</dt><dd>{r.late_payment_terms??"Not recorded"}</dd></div>
    <div><dt>Source</dt><dd>{r.source}</dd></div><div><dt>Evidence</dt><dd>{r.evidence??"Not recorded"}</dd></div>
  </dl>;
}
export function AgreementRulesPanel({agreement,partnerId,view}:{agreement:Agreement;partnerId:string;view:View}){
  const history=[...(agreement.workspace_agreement_rules??[])].sort((a,b)=>b.recorded_at.localeCompare(a.recorded_at)||b.id.localeCompare(a.id));
  const superseded=new Set(history.map(r=>r.supersedes).filter(Boolean));
  const current=history.find(r=>!superseded.has(r.id));
  return <details className="workflow-disclosure agreement-rules" id={"agreement-"+agreement.id}>
    <summary>Agreement-specific commercial rules · {current?humanize(current.verification):"Not recorded"}{current?.fee_rate_bps!=null?" · "+percent(current.fee_rate_bps)+"%":""}</summary>
    <p>Transcribe the exact agreement version. Do not infer a default rate, invoice date, qualifying period or replacement entitlement. Recording terms does not approve the contract or calculate/post a fee.</p>
    {current?<><RuleDetail r={current}/><Actor id={current.recorded_by} at={current.recorded_at}/></>:<p className="notice">No rule snapshot for this version.</p>}
    <details className="workflow-disclosure"><summary>{current?"Correct rule snapshot":"Record rule snapshot"}</summary>
      <MutationForm action={saveAgreementRules} label={current?"Save rule correction":"Save agreement rules"}>
        <input type="hidden" name="view" value={view}/><input type="hidden" name="record_id" value={partnerId}/><input type="hidden" name="agreement_version_id" value={agreement.id}/><input type="hidden" name="request_id" value={randomUUID()}/>{current&&<input type="hidden" name="supersedes" value={current.id}/>}
        <fieldset className="workflow-fields"><legend>Fee and entitlement</legend>
          <div className="field-pair"><label className="field">Fee rate (%)<input name="fee_rate_percent" type="text" inputMode="decimal" pattern="[0-9]{1,3}(\.[0-9]{1,2})?" placeholder="Not recorded" defaultValue={percent(current?.fee_rate_bps)}/></label><label className="field">Currency code<input name="currency" maxLength={3} pattern="[A-Z]{3}" defaultValue={current?.currency??""}/></label></div>
          <Note name="fee_basis" label="Fee calculation basis" value={current?.fee_basis}/><Note name="basis_inclusions" label="Included CTC / fee components" value={current?.basis_inclusions}/><Note name="basis_exclusions" label="Excluded components" value={current?.basis_exclusions}/>
          <Select name="earning_event" label="Entitlement trigger" value={current?.earning_event} options={events.earning}/><Pair count="qualifying_days" basis="qualifying_day_basis" label="Qualifying period" value={current?.qualifying_days} unit={current?.qualifying_day_basis}/>
          <Bool name="continuous_employment_required" label="Continuous employment required?" value={current?.continuous_employment_required}/><Note name="earning_conditions" label="Entitlement conditions / early ending" value={current?.earning_conditions}/>
        </fieldset>
        <fieldset className="workflow-fields"><legend>Payment and billing</legend><Select name="due_event" label="Payment due calculated from" value={current?.due_event} options={events.due}/><Pair count="due_offset_days" basis="due_day_basis" label="Payment period" value={current?.due_offset_days} unit={current?.due_day_basis}/>
          <Note name="due_conditions" label="Payment conditions" value={current?.due_conditions}/><Note name="billing_dispute_terms" label="Billing discrepancy terms" value={current?.billing_dispute_terms}/><Note name="tax_treatment" label="Tax treatment (no assumed tax rate)" value={current?.tax_treatment}/><Note name="late_payment_terms" label="Late payment terms" value={current?.late_payment_terms}/>
        </fieldset>
        <fieldset className="workflow-fields"><legend>Replacement</legend><Select name="replacement_start" label="Window begins from" value={current?.replacement_start} options={events.replacement}/><Pair count="replacement_days" basis="replacement_day_basis" label="Coverage period" value={current?.replacement_days} unit={current?.replacement_day_basis}/>
          <Bool name="replacement_requires_earned_fee" label="Replacement requires original fee earned?" value={current?.replacement_requires_earned_fee}/><Input name="replacement_limit" label="Number of replacements" type="number" value={current?.replacement_limit}/>
          <Note name="replacement_eligible_events" label="Eligible events and coverage" value={current?.replacement_eligible_events}/><Note name="replacement_exclusions" label="Exclusions" value={current?.replacement_exclusions}/><Note name="replacement_remedy" label="Replacement remedy and subsequent hire treatment" value={current?.replacement_remedy}/><Note name="refund_treatment" label="Refund treatment" value={current?.refund_treatment}/>
        </fieldset>
        <fieldset className="workflow-fields"><legend>Candidate introduction</legend><Pair count="introduction_window_value" basis="introduction_window_unit" label="Introduction window" value={current?.introduction_window_value} unit={current?.introduction_window_unit} units={windowUnits}/><Note name="introduction_scope" label="Introduction date, hiring entity / scope" value={current?.introduction_scope}/><Note name="prior_consideration_exception" label="Prior consideration exception and evidence period" value={current?.prior_consideration_exception}/></fieldset>
        <label className="field">Source (agreement clause / version)<input name="source" required maxLength={300} defaultValue={current?.source??""}/></label><Note name="evidence" label="Evidence reference (required for confirmed transcription)" value={current?.evidence}/>
        <label className="field">Transcription verification<select name="verification" defaultValue={current?.verification??"unknown"}>{["unknown","reported","confirmed"].map(v=><option value={v} key={v}>{humanize(v)}</option>)}</select></label>
      </MutationForm>
    </details>
    {history.filter(r=>superseded.has(r.id)).length>0&&<details className="workflow-disclosure"><summary>Prior rule snapshots (superseded)</summary>{history.filter(r=>superseded.has(r.id)).map(r=><article key={r.id} className="history-entry"><strong>Superseded · {humanize(r.verification)}</strong><RuleDetail r={r}/><Actor id={r.recorded_by} at={r.recorded_at}/></article>)}</details>}
  </details>;
}
