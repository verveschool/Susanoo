import {randomUUID} from "node:crypto";
import {partnerContext,placementAgreementHistory} from "../lib/operational-records";
import {humanize} from "../lib/operational-types";
import {linkPlacementAgreement} from "./workflow-mutations";
import {Actor,MutationForm} from "./workflow-forms";
import {href,type View} from "./workspace-shell";

export async function PlacementAgreement({id,partnerId,token,view}:{id:string;partnerId:string;token:string;view:View}){
  const [[,entities],history]=await Promise.all([partnerContext(token,partnerId),placementAgreementHistory(token,id)]);
  const options=entities.flatMap(e=>e.workspace_agreement_versions.map(v=>({id:v.id,label:e.legal_name+" · "+v.agreement_reference+" · "+v.version_label+" ("+humanize(v.status)+")"})));
  const superseded=new Set(history.map(h=>h.supersedes).filter(Boolean)),current=history.find(h=>!superseded.has(h.id));
  const label=(id:string)=>options.find(v=>v.id===id)?.label??"Agreement version unavailable";
  return <section className="section" id="placement-agreement">
    <h2>Applicable agreement version</h2>
    <p>Identify the agreement actually governing this placement. A link alone does not establish an earned fee, invoice or replacement claim.</p>
    {current?<article className="card workflow-card"><div className="entry-heading"><strong>{label(current.agreement_version_id)}</strong><span className="status-chip">{humanize(current.verification)}</span></div><p>Source: {current.source}{current.evidence&&" · Evidence: "+current.evidence}</p><Actor id={current.recorded_by} at={current.recorded_at}/><a className="record-link" href={href(view,"partners")+"&record="+partnerId+"#agreement-"+current.agreement_version_id}>Inspect agreement rule snapshot</a></article>:<p className="notice">Applicable agreement version not recorded. No entitlement may be inferred from joining alone.</p>}
    {options.length?<details className="workflow-disclosure"><summary>{current?"Correct agreement link":"Link agreement version"}</summary>
      <MutationForm action={linkPlacementAgreement} label={current?"Save link correction":"Save agreement link"}>
        <input type="hidden" name="record_id" value={id}/><input type="hidden" name="view" value={view}/><input type="hidden" name="request_id" value={randomUUID()}/>{current&&<input type="hidden" name="supersedes" value={current.id}/>}
        <label className="field">Agreement version<select name="agreement_version_id" required defaultValue={current?.agreement_version_id??""}><option value="" disabled>Select agreement version</option>{options.map(v=><option key={v.id} value={v.id}>{v.label}</option>)}</select></label>
        <label className="field">Source<input name="source" required maxLength={300} defaultValue={current?.source??""}/></label>
        <label className="field">Evidence reference<textarea name="evidence" maxLength={1000} defaultValue={current?.evidence??""}/></label>
        <label className="field">Verification<select name="verification" defaultValue={current?.verification??"unknown"}>{["unknown","reported","confirmed"].map(v=><option key={v} value={v}>{humanize(v)}</option>)}</select></label>
      </MutationForm>
    </details>:<p><a className="record-link" href={href(view,"partners")+"&record="+partnerId+"#partner-context"}>Record the partner's legal entity and agreement first</a></p>}
    {history.filter(h=>superseded.has(h.id)).length>0&&<details className="workflow-disclosure"><summary>Previous agreement links</summary>{history.filter(h=>superseded.has(h.id)).map(h=><article key={h.id} className="history-entry"><strong>{label(h.agreement_version_id)} · Superseded</strong><p>{h.source}</p><Actor id={h.recorded_by} at={h.recorded_at}/></article>)}</details>}
  </section>;
}
