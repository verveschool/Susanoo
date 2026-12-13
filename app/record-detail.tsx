import { randomUUID } from "node:crypto";
import { recordById, recordTitle, sections, type Membership } from "../lib/workspace";
import { isOutcomeSection, type RelatedSection } from "../lib/operational-types";
import { actionRecords, assessmentHistory, criteriaFor, outcomeHistory, recordEvents, requirementHistory, submissionReleases } from "../lib/operational-records";
import { OutcomePanel, RequirementStatePanel, CriteriaPanel, AssessmentPanel, Actor } from "./workflow-forms";
import { PartnerContext } from "./partner-context";
import { PlacementAgreement } from "./placement-agreement";
import { ActionList } from "./action-queue";
import { releaseSubmission } from "./operations";
import { SaveButton } from "./form-controls";
import { CandidateProfile } from "./candidate-profile";
import { href, type View } from "./workspace-shell";

export async function RecordDetail({section,id,token,member,view,notice}:{section:RelatedSection;id:string;token:string;member:Membership;view:View;notice?:string}){
  const row=await recordById(section,id,token),executive=member.role==="executive";
  if(!row)return <><a className="back-link" href={href(view,section)}>← Back to {sections[section].toLowerCase()}</a><div className="page-title"><h1>Record unavailable</h1></div><p className="notice">This record does not exist or is outside your permitted workspace.</p></>;
  const [events,actions,outcomeEntries,states,criteria,reviews,releases]=await Promise.all([
    recordEvents(token,section,id),actionRecords(token,{bucket:"active",related:{section,id},limit:5}),
    isOutcomeSection(section)&&(section!=="requirements"||executive)?outcomeHistory(token,section,id):[],
    section==="requirements"&&executive?requirementHistory(token,id):[],
    section==="requirements"?criteriaFor(token,id):section==="submissions"&&row.requirement_id?criteriaFor(token,row.requirement_id):[],
    section==="submissions"?assessmentHistory(token,id):[],
    section==="submissions"&&executive?submissionReleases(token,id):[]
  ]);
  const relatedLink=(target:RelatedSection,targetId:string|undefined,label:string)=>
    targetId?<a className="record-link" href={href(view,target)+"&record="+targetId}>{label}</a>:label;
  return <>
    <a className="back-link" href={href(view,section)}>← Back to {sections[section].toLowerCase()}</a>
    <div className="page-title"><div><h1>{recordTitle(row)}</h1><p>{sections[section]} · Linked hiring record</p></div>
      <a className="primary verve-primary" href={href(view,"actions")+"&add=1&related="+section+"&related_id="+id}>Create follow-up</a>
    </div>
    {notice&&<p role="status" className="notice">{notice}</p>}
    {(isOutcomeSection(section)&&section!=="requirements"||section==="requirements"&&executive)&&<nav className="record-tabs" aria-label="Record sections">
      {section==="requirements"&&<><a href="#requirement-state">Requirement state</a><a href="#criteria">Assessment criteria</a></>}
      {section==="submissions"&&<a href="#assessments">Assessment evidence</a>}
      <a href="#outcomes">Outcomes & corrections</a><a href="#related-actions">Related actions</a>
    </nav>}
    <section className="card workflow-card"><h2>Record details</h2>
      <dl className="detail-grid">
        {section==="partners"&&<div><dt>Display brand</dt><dd>{row.name}</dd></div>}
        {section==="candidates"&&<><div><dt>Candidate</dt><dd>{row.name}</dd></div><div><dt>Contact email</dt><dd>{row.email||"Not recorded"}</dd></div></>}
        {section==="requirements"&&<><div><dt>Role</dt><dd>{row.title}</dd></div><div><dt>Partner</dt><dd>{executive?relatedLink("partners",row.partner_id,row.partners?.name??"Partner"):row.partners?.name??"Not recorded"}</dd></div></>}
        {section==="submissions"&&<><div><dt>Candidate</dt><dd>{relatedLink("candidates",row.candidate_id,row.candidates?.name??"Candidate")}</dd></div><div><dt>Requirement</dt><dd>{relatedLink("requirements",row.requirement_id,row.requirements?.title??"Role")}</dd></div><div><dt>Partner</dt><dd>{row.requirements?.partners?.name??"Not recorded"}</dd></div><div><dt>Assigned scout</dt><dd>{row.scouts?.name??"Unassigned"}</dd></div>
          <div><dt>Tracker stage</dt><dd>{row.display_stage??"Not recorded"}</dd></div><div><dt>Original source stage</dt><dd>{row.source_stage??"Not recorded"}</dd></div><div><dt>Original source date</dt><dd>{row.source_date_text??"Not recorded"}</dd></div></>}
        {(section==="interviews"||section==="placements")&&<><div><dt>Linked submission</dt><dd>{relatedLink("submissions",row.submission_id,recordTitle(row))}</dd></div>
          {section==="interviews"?<><div><dt>Round</dt><dd>{row.round_label??"Not recorded"}</dd></div><div><dt>Interview date</dt><dd>{row.scheduled_at?new Date(row.scheduled_at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})+" IST":row.scheduled_on??"Not recorded"}</dd></div></>:<div><dt>Recorded joining</dt><dd>{row.joined_on??"Not recorded"}</dd></div>}</>}
        <div><dt>Created</dt><dd>{row.created_at?new Date(row.created_at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})+" IST":"Not recorded"}</dd></div>
      </dl>
      {row.source_url?.startsWith("https://docs.google.com/spreadsheets/")&&<a className="record-link" href={row.source_url} target="_blank" rel="noreferrer">Open original source tracker ↗</a>}
    </section>
    {section==="candidates"&&member.role!=="partner"&&<CandidateProfile row={row} view={view}/>}
    {section==="placements"&&executive&&row.submissions?.requirements?.partner_id&&<PlacementAgreement id={id} partnerId={row.submissions.requirements.partner_id} token={token} view={view}/>}
    {section==="partners"&&executive&&<PartnerContext token={token} id={id} view={view}/>}
    {section==="requirements"&&executive&&<RequirementStatePanel key={states[0]?.version??0} id={id} history={states} view={view}/>}
    {section==="requirements"&&<CriteriaPanel id={id} criteria={criteria} view={view} canWrite={executive}/>}
    {section==="submissions"&&<AssessmentPanel key={reviews[0]?.id??"none"} id={id} criteria={criteria} history={reviews} view={view} requestId={randomUUID()}/>}
    {isOutcomeSection(section)&&(section!=="requirements"||executive)&&<OutcomePanel key={outcomeEntries[0]?.id??"none"} section={section} id={id} view={view} history={outcomeEntries} canWrite={executive||section==="submissions"||section==="interviews"} requestId={randomUUID()}/>}
    {section==="submissions"&&executive&&<section className="section"><h2>Partner sharing</h2><p>Only share the candidate name, role and recorded stage with the relevant partner. Verify that sharing is appropriate for this hiring process before proceeding. Assessment and outcome notes stay internal.</p>
      <form action={releaseSubmission} className="card workflow-card"><input type="hidden" name="id" value={id}/><label className="check-field"><input type="checkbox" name="confirm" value="yes" required/> Confirm release to {row.requirements?.partners?.name??"the linked partner"}</label><SaveButton>Share with partner</SaveButton></form>
      {releases.length>0&&<ol className="history-list">{releases.map(r=><li className="history-entry" key={r.id}>{r.event_type==="released"?"Released to partner":"Sharing revoked"}<br/><Actor id={r.actor} at={r.recorded_at}/></li>)}</ol>}
      <a className="record-link" href={href("partner","profiles")+(row.requirements?.partner_id?"&partner="+row.requirements.partner_id:"")}>Inspect partner release view</a>
    </section>}
    <section className="section" id="related-actions"><div className="section-head"><h2>Related actions</h2><a className="record-link" href={href(view,"actions")+"&add=1&related="+section+"&related_id="+id}>Add action</a></div><ActionList items={actions.items} view={view}/>{actions.more&&<a className="record-link" href={href(view,"actions")}>View all actions</a>}</section>
    <section className="section"><h2>Record history</h2>
      {events.length?<ul className="history-list">{events.map(event=><li key={event.id} className="history-entry"><strong>{event.event_type==="created"?"Record created":event.event_type}</strong><br/><Actor id={event.actor} at={event.recorded_at}/></li>)}</ul>:<p className="notice">No new creation history available for this record; earlier tracker data is retained.</p>}
    </section>
  </>;
}
