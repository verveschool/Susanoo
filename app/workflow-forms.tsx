"use client";

import { useEffect, useState, useTransition, type ReactNode, type FormEvent } from "react";
import { saveAction, recordOutcome, changeRequirement, addCriterion, saveAssessment, type MutationResult } from "./workflow-mutations";
import {
  actionStates, actionTransitions, outcomeReasons, terminalActionStates, hiringRequirementTransitions, currentHiringRequirementState, hiringStages, hiringStageLabel, hiringOutcomeLabel, outcomes, verifications,
  humanize, outcomeKinds, todayIndia, type ActionRecord, type ActionStatus, type OutcomeRecord, type OutcomeSection,
  type RequirementState, type Criterion, type Assessment, type RelatedSection
} from "../lib/operational-types";

export function MutationForm({action,children,label,className}:{
  action:(previous:MutationResult,form:FormData)=>Promise<MutationResult>;children:ReactNode;label:string;className?:string;
}){
  const [error,setError]=useState("");
  const [ready,setReady]=useState(false);
  const [pending,start]=useTransition();
  useEffect(()=>setReady(true),[]);
  function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(pending||!ready)return;
    const data=new FormData(event.currentTarget);
    setError("");
    start(async()=>{
      try{
        const result=await action({error:""},data);
        // Use the committed record's server-provided destination. A full navigation
        // ensures the next view reads the persisted version and avoids stale form state.
        if(result.href){window.location.assign(result.href);return;}
        setError(result.error||"Change not saved. Review your details.");
      }catch{
        setError("Connection interrupted; the save result is unknown. Refresh and inspect the record before retrying.");
      }
    });
  }
  return <form method="post" onSubmit={submit} className={className}>
    {children}
    {error&&<p role="alert" className="form-error">{error}</p>}
    <button type="submit" className="primary verve-primary" disabled={!ready||pending} aria-busy={pending}>{pending?"Saving…":ready?label:"Loading form…"}</button>
  </form>;
}
export function Actor({id,at}:{id?:string|null;at:string}){
  return <small className="audit-byline">Recorded by {id?<code title={id}>{id}</code>:"unknown account"} · <time dateTime={at}>{new Date(at).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"})} IST</time></small>;
}
export function ActionForm({action,scouts,viewer,requestId,view,initialScout,related}:{
  action?:ActionRecord; scouts:{id:string;name:string}[]; viewer:"scout"|"executive"; requestId:string;
  view:string;initialScout?: string; related?:{section:RelatedSection;id:string;label:string};
}){
  const [status,setStatus]=useState<ActionStatus>(action?.status??"open");
  const [verification,setVerification]=useState(action?.verification??"unknown");
  const closing=terminalActionStates.includes(status);
  const owner=action?.scout_id??action?.owner_team??initialScout??"";
  const contextFields=<>
    <label className="field">Title<input name="title" maxLength={200} required defaultValue={action?.title??""}/></label>
    <div className="field-pair">
      {viewer==="executive"?<label className="field">Owner<select name="owner" required defaultValue={owner}>
        <option value="" disabled>Choose owner</option><option value="Executive team">Executive team</option><option value="Talent Operations">Talent Operations (team)</option>
        {scouts.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
      </select></label>:<div className="field"><span>Owner</span><strong>{scouts[0]?.name??"Your scout account"}</strong></div>}
      <label className="field">Due date<input type="date" name="due_on" required defaultValue={action?.due_on??""}/></label>
    </div>
    <label className="field">Why this needs attention<textarea name="reason" maxLength={600} required defaultValue={action?.reason??""}/></label>
    <label className="field">Next action<input name="next_step" maxLength={600} required defaultValue={action?.next_step??""}/></label>
    <label className="field">Source (if known)<input name="source" maxLength={300} defaultValue={action?.source??""}/></label>
    <label className="field">Evidence or reference (optional)<textarea name="evidence" maxLength={1000} defaultValue={action?.evidence??""}/></label>
  </>;
  return <MutationForm action={saveAction} label={action?"Save action":"Create action"}>
    <input type="hidden" name="view" value={view}/>
    <input type="hidden" name="request_id" value={requestId}/>
    {action&&<><input type="hidden" name="id" value={action.id}/><input type="hidden" name="version" value={action.version}/></>}
    {related&&<div className="inline-note"><strong>Related record</strong><p>{related.label}</p><input type="hidden" name="related_section" value={related.section}/><input type="hidden" name="related_id" value={related.id}/></div>}
    {action&&<>
      <label className="field">Status<select name="status" value={status} onChange={event=>setStatus(event.target.value as ActionStatus)}>
        {[action.status,...actionTransitions[action.status].map(s=>s as ActionStatus)].map(s=><option key={s} value={s}>{actionStates[s]}</option>)}
      </select></label>
      {status==="blocked"&&<fieldset className="workflow-fields"><legend>Blocked work</legend>
        <label className="field">Blocker<textarea name="blocker" required maxLength={600} defaultValue={action.blocker??""}/></label>
        <div className="field-pair"><label className="field">Responsible party<input name="blocker_owner" required maxLength={200} defaultValue={action.blocker_owner??""}/></label>
        <label className="field">Next review date<input type="date" name="review_on" required defaultValue={action.review_on??""}/></label></div>
      </fieldset>}
      {closing&&<fieldset className="workflow-fields"><legend>Closure and outcome</legend>
        <label className="field">Closure reason<select name="outcome_reason" defaultValue={action.outcome_reason??"unknown"}>
          {outcomeReasons.action.map(r=><option value={r} key={r}>{humanize(r)}</option>)}
        </select></label>
        <label className="field">What happened<textarea name="outcome_note" required maxLength={1000} defaultValue={action.outcome_note??""}/></label>
        <label className="field">Verification<select name="verification" value={verification} onChange={e=>setVerification(e.target.value)}>{verifications.map(v=><option key={v} value={v}>{humanize(v)}</option>)}</select></label>
        <label className="field">Outcome source<input name="outcome_source" required={verification!=="unknown"} maxLength={300} defaultValue={action.outcome_source??""}/></label>
        <label className="field">Outcome evidence<textarea name="outcome_evidence" required={verification==="confirmed"} maxLength={1000} defaultValue={action.outcome_evidence??""}/></label>
      </fieldset>}
    </>}
    {action?<details className="workflow-disclosure" open={(!action.scout_id&&!action.owner_team)||!action.due_on||!action.reason||!action.next_step?true:undefined}
      onInvalidCapture={event=>{event.currentTarget.open=true;}}>
      <summary>Edit action context</summary>{contextFields}
    </details>:contextFields}
    <p className="small-note">Record factual context only. Changes are attributed to your account and retained in history.</p>
  </MutationForm>;
}

const kindLabels:Record<string,string>={application:"Internal screening and shortlist",introduction:"Client submission and shortlist",hiring_decision:"Hiring decision",requirement:"Hiring requirement",interview:"Interview",placement:"Placement"};
export function OutcomePanel({section,id,history,view,canWrite,requestId}:{
  section:OutcomeSection;id:string;history:OutcomeRecord[];view:string;canWrite:boolean;requestId:string;
}){
  const [editing,setEditing]=useState<"new"|OutcomeRecord|null>(null);
  const entry=editing&&editing!=="new"?editing:null;
  const [kind,setKind]=useState<string>(outcomeKinds[section][0]);
  const [stage,setStage]=useState("");
  const [reason,setReason]=useState("unknown");
  const [verification,setVerification]=useState("unknown");
  const stageOptions = Object.entries(hiringStages[kind as keyof typeof hiringStages]);
  const superseded=new Set(history.map(h=>h.supersedes).filter(Boolean));
  const begin=(record:OutcomeRecord|null)=>{
    setStage(record?.stage??"");setKind(record?.kind??outcomeKinds[section][0]);setReason(record?.reason_code??"unknown");setVerification(record?.verification??"unknown");setEditing(record??"new");
  };
  return <section className="section" id="outcomes" aria-labelledby="outcomes-title">
    <div className="section-head"><h2 id="outcomes-title">Outcomes & corrections</h2>
      {canWrite&&!editing&&<button type="button" className="outline" onClick={()=>begin(null)}>Record outcome</button>}
    </div>
    <p>Record what is known at a specific stage. A correction adds a new entry and keeps the previous report.</p>
    {editing&&<div className="card workflow-card">
      <h3>{entry?"Correct recorded outcome":"Record an outcome"}</h3>
      <MutationForm key={entry?.id??"new"} action={recordOutcome} label={entry?"Save correction":"Save outcome"}>
        <input type="hidden" name="view" value={view}/><input type="hidden" name="section" value={section}/><input type="hidden" name="record_id" value={id}/><input type="hidden" name="request_id" value={requestId}/>
        {entry?<><input type="hidden" name="supersedes" value={entry.id}/><input type="hidden" name="kind" value={kind}/><p>Correcting {kindLabels[kind]} · {hiringStageLabel(entry.kind,entry.stage)}</p></>:
        <label className="field">Object / workflow<select name="kind" value={kind} onChange={e=>{setKind(e.target.value);setStage("");setReason("unknown");}}>
          {outcomeKinds[section].map(k=><option key={k} value={k}>{kindLabels[k]}</option>)}
        </select></label>}
        {stageOptions.length > 0 ? <label className="field">Stage
          <select key={kind} name="stage" required value={stage} onChange={e=>setStage(e.target.value)}>
            <option value="" disabled>Select stage</option>
            {entry&&!Object.hasOwn(hiringStages[kind as keyof typeof hiringStages],entry.stage)&&
              <option value={entry.stage}>{entry.stage} (historical)</option>}
            {stageOptions.map(([code,label])=><option key={code} value={code}>{label}</option>)}
          </select>
        </label> : <label className="field">Stage<input name="stage" maxLength={120} required defaultValue={entry?.stage??""}/></label>}
        <div className="field-pair">
          <label className="field">Outcome<select name="outcome" key={stage} required defaultValue={stage===entry?.stage?entry?.outcome??"unknown":"unknown"}>{outcomes.map(v=><option key={v} value={v}>{hiringOutcomeLabel(kind,stage,v)}</option>)}</select></label>
          <label className="field">Event date<input name="occurred_on" type="date" required max={todayIndia()} defaultValue={entry?.occurred_on??""}/></label>
        </div>
        <label className="field">Reason category<select name="reason_code" value={reason} onChange={e=>setReason(e.target.value)}>{outcomeReasons[kind].map(r=><option key={r} value={r}>{humanize(r)}</option>)}</select></label>
        <label className="field">Factual context<textarea name="context" maxLength={1000} required={reason==="other"} defaultValue={entry?.context??""}/></label>
        <label className="field">Verification<select name="verification" value={verification} onChange={e=>setVerification(e.target.value)}>{verifications.map(v=><option key={v} value={v}>{humanize(v)}</option>)}</select></label>
        <label className="field">Who reported or confirmed this?<input name="source" maxLength={300} required={verification!=="unknown"} defaultValue={entry?.source??""}/></label>
        <label className="field">Evidence or reference<textarea name="evidence" maxLength={1000} required={verification==="confirmed"} defaultValue={entry?.evidence??""}/></label>
        <label className="field">Follow-up action (if needed)<input name="follow_up" maxLength={600} defaultValue={entry?.follow_up??""}/></label>
        <label className="field">Follow-up owner (if needed)<input name="follow_up_owner" maxLength={200} defaultValue={entry?.follow_up_owner??""}/></label>
        <button type="button" className="outline discard" onClick={()=>setEditing(null)}>Discard draft</button>
      </MutationForm>
    </div>}
    {!history.length&&<p className="notice">No outcomes recorded for this record.</p>}
    <ol className="history-list">{history.map(h=><li key={h.id} className="history-entry">
      <div className="entry-heading"><strong>{kindLabels[h.kind]} · {hiringOutcomeLabel(h.kind,h.stage,h.outcome)}</strong><span className="status-chip">{superseded.has(h.id)?"Superseded":humanize(h.verification)}</span></div>
      <p className="history-reason">{humanize(h.reason_code)} · {hiringStageLabel(h.kind,h.stage)} · <time dateTime={h.occurred_on}>{h.occurred_on}</time></p>
      <p>{h.context||"No additional context recorded."}</p>
      <dl className="detail-grid compact"><div><dt>Source</dt><dd>{h.source||"Not recorded"}</dd></div><div><dt>Evidence</dt><dd>{h.evidence||"Not recorded"}</dd></div>{h.follow_up&&<div><dt>Follow-up</dt><dd>{h.follow_up} · {h.follow_up_owner}</dd></div>}</dl>
      <Actor id={h.recorded_by} at={h.recorded_at}/>
      {canWrite&&!superseded.has(h.id)&&!editing&&<button type="button" className="text-button" onClick={()=>begin(h)}>Correct this outcome</button>}
    </li>)}</ol>
  </section>;
}

export function RequirementStatePanel({id,history,view}:{id:string;history:RequirementState[];view:string}){
  const current=history[0], [correction,setCorrection]=useState(false);
  const status=currentHiringRequirementState(current?.status) as keyof typeof hiringRequirementTransitions | undefined;
  const available=!status||correction?Object.keys(hiringRequirementTransitions):(hiringRequirementTransitions[status]??[]);
  return <section className="section" id="requirement-state">
    <div className="section-head"><h2>Requirement state</h2><span className="status-chip">{humanize(status)}</span></div>
    <p>{current?"See recorded state history. Reopen or correct a state with a factual reason.":"Confirm the current role state and record the source."}</p>
    <details className="workflow-disclosure"><summary>{current?"Update or correct state":"Record initial state"}</summary>
      <MutationForm action={changeRequirement} label="Record state">
        <input type="hidden" name="view" value={view}/><input type="hidden" name="record_id" value={id}/><input type="hidden" name="version" value={current?.version??0}/>
        {current&&<label className="check-field"><input type="checkbox" name="correction" value="yes" checked={correction} onChange={e=>setCorrection(e.target.checked)}/> Correct a previously recorded state</label>}
        {available.length?<><label className="field">New state<select key={String(correction)} name="status" required defaultValue=""><option value="" disabled>Select state</option>{available.map(s=><option key={s} value={s}>{humanize(s)}</option>)}</select></label>
        <label className="field">Reason and source<textarea name="reason" maxLength={1000} required/></label></>:<p>No forward transitions. Use correction if the recorded state is inaccurate.</p>}
      </MutationForm>
    </details>
    {!!history.length&&<ol className="history-list">{history.map(h=><li className="history-entry" key={h.version}><strong>{humanize(h.status)} {h.is_correction&&"· Correction"}</strong><p>{h.reason}</p><Actor id={h.recorded_by} at={h.recorded_at}/></li>)}</ol>}
  </section>;
}

export function CriteriaPanel({id,criteria,view,canWrite}:{id:string;criteria:Criterion[];view:string;canWrite:boolean}){
  return <section className="section" id="criteria"><h2>Role-specific assessment criteria</h2>
    <p>Use observable, job-relevant criteria. Avoid general impressions or unexplained scoring.</p>
    {criteria.length?<ul className="history-list">{criteria.map(c=><li className="history-entry" key={c.id}><strong>{c.criterion}</strong><p>{c.relevance}</p><Actor id={c.recorded_by} at={c.recorded_at}/></li>)}</ul>:<p className="notice">No criteria recorded for this requirement.</p>}
    {canWrite&&<details className="workflow-disclosure"><summary>Add assessment criterion</summary><MutationForm action={addCriterion} label="Save criterion">
      <input type="hidden" name="view" value={view}/><input type="hidden" name="record_id" value={id}/>
      <label className="field">Criterion<input name="criterion" required maxLength={200}/></label><label className="field">Why relevant to this role<textarea name="relevance" required maxLength={600}/></label>
    </MutationForm></details>}
  </section>;
}

export function AssessmentPanel({id,criteria,history,view,requestId}:{id:string;criteria:Criterion[];history:Assessment[];view:string;requestId:string}){
  const [editing,setEditing]=useState<"new"|Assessment|null>(null),[criterion,setCriterion]=useState(""),[recommendation,setRecommendation]=useState("no_recommendation");
  const entry=editing&&editing!=="new"?editing:null;
  const superseded=new Set(history.map(h=>h.supersedes).filter(Boolean));
  const start=(h:Assessment|null)=>{setCriterion(h?.criterion_id??"");setRecommendation(h?.recommendation??"no_recommendation");setEditing(h??"new")};
  return <section className="section" id="assessments"><div className="section-head"><h2>Assessment evidence</h2>{criteria.length>0&&!editing&&<button className="outline" type="button" onClick={()=>start(null)}>Record assessment</button>}</div>
    <p>Record observations against a criterion for this requirement, not a single candidate score.</p>
    {!criteria.length&&<p className="notice">No role-specific criteria yet. Ask the executive team to add criteria on the linked requirement.</p>}
    {editing&&<div className="card workflow-card"><h3>{entry?"Correct assessment":"New assessment"}</h3>
      <MutationForm key={entry?.id??"new"} action={saveAssessment} label={entry?"Save correction":"Save assessment"}>
        <input type="hidden" name="view" value={view}/><input type="hidden" name="record_id" value={id}/><input type="hidden" name="request_id" value={requestId}/>
        {entry?<><input type="hidden" name="supersedes" value={entry.id}/><input type="hidden" name="criterion_id" value={criterion}/><p>{criteria.find(c=>c.id===criterion)?.criterion}</p></>:<label className="field">Criterion<select name="criterion_id" required value={criterion} onChange={e=>setCriterion(e.target.value)}><option value="" disabled>Select criterion</option>{criteria.map(c=><option key={c.id} value={c.id}>{c.criterion}</option>)}</select></label>}
        {criterion&&<p>{criteria.find(c=>c.id===criterion)?.relevance}</p>}
        <label className="field">Observation<textarea name="observation" required maxLength={1000} defaultValue={entry?.observation??""}/></label>
        <label className="field">Evidence<textarea name="evidence" required maxLength={1000} defaultValue={entry?.evidence??""}/></label>
        <label className="field">Review date<input name="reviewed_on" type="date" required max={todayIndia()} defaultValue={entry?.reviewed_on??todayIndia()}/></label>
        <label className="field">Uncertainty or limitation<textarea name="uncertainty" maxLength={600} defaultValue={entry?.uncertainty??""}/></label>
        <label className="field">Recommendation<select name="recommendation" value={recommendation} onChange={e=>setRecommendation(e.target.value)}>{["no_recommendation","proceed","review_further","do_not_proceed"].map(v=><option key={v} value={v}>{humanize(v)}</option>)}</select></label>
        <label className="field">Recommendation reason<textarea name="recommendation_reason" maxLength={1000} required={recommendation!=="no_recommendation"} defaultValue={entry?.recommendation_reason??""}/></label>
        <button type="button" className="outline discard" onClick={()=>setEditing(null)}>Discard draft</button>
      </MutationForm>
    </div>}
    {!history.length&&<p className="notice">No assessments recorded for this consideration.</p>}
    <ol className="history-list">{history.map(h=><li className="history-entry" key={h.id}><div className="entry-heading"><strong>{criteria.find(c=>c.id===h.criterion_id)?.criterion??"Criterion"}</strong><span className="status-chip">{superseded.has(h.id)?"Superseded":"Recorded"}</span></div><p>{h.observation}</p><dl className="detail-grid compact"><div><dt>Evidence</dt><dd>{h.evidence}</dd></div><div><dt>Review date</dt><dd>{h.reviewed_on}</dd></div><div><dt>Uncertainty</dt><dd>{h.uncertainty||"Not recorded"}</dd></div><div><dt>Recommendation</dt><dd>{humanize(h.recommendation)}{h.recommendation_reason&&" — "+h.recommendation_reason}</dd></div></dl><Actor id={h.reviewer} at={h.recorded_at}/>{!superseded.has(h.id)&&!editing&&<button className="text-button" type="button" onClick={()=>start(h)}>Correct assessment</button>}</li>)}</ol>
  </section>;
}
