import { partnerContext, partnerRequirements, partnerPlacements } from "../lib/operational-records";
import { humanize } from "../lib/operational-types";
import { savePartnerContext } from "./workflow-mutations";
import { Actor, MutationForm } from "./workflow-forms";
import { AgreementRulesPanel } from "./agreement-rules";
import { href, type View } from "./workspace-shell";
export async function PartnerContext({token,id,view}:{token:string;id:string;view:View}){
  const [[owners,entities],requirements,placements]=await Promise.all([partnerContext(token,id),partnerRequirements(token,id),partnerPlacements(token,id)]);
  const shared=<><input type="hidden" name="view" value={view}/><input type="hidden" name="record_id" value={id}/></>;
  return <section className="section" id="partner-context">
    <h2>Relationship & commercial context</h2>
    <p>The display brand, legal entity and executed agreement are distinct. Nothing is inferred from a brand name.</p>
    <section className="card workflow-card">
      <h3>Relationship owner</h3>
      <p>{owners[0]?.owner_label??"Not recorded"}</p>
      {owners[0]&&<><p>Source: {owners[0].source}</p><Actor id={owners[0].recorded_by} at={owners[0].recorded_at}/></>}
      <details className="workflow-disclosure"><summary>Record relationship owner</summary><MutationForm action={savePartnerContext} label="Record owner">{shared}<input type="hidden" name="context_kind" value="owner"/><label className="field">Person or team<input name="owner_label" required maxLength={200}/></label><label className="field">Source<input name="source" required maxLength={300}/></label></MutationForm></details>
      {owners.length>1&&<details className="workflow-disclosure"><summary>Previous owner entries</summary><ol className="history-list">{owners.slice(1).map(o=><li key={o.id} className="history-entry">{o.owner_label} · {o.source}<br/><Actor id={o.recorded_by} at={o.recorded_at}/></li>)}</ol></details>}
    </section>
    <section className="section"><h3>Legal entities & agreement versions</h3>
      {!entities.length&&<p className="notice">No legal entity is recorded. Agreement execution and fee entitlement are not verified.</p>}
      {entities.map(e=><article key={e.id} className="card workflow-card">
        <div className="entry-heading"><h3>{e.legal_name}</h3><span className="status-chip">{humanize(e.verification)}</span></div>
        <p>Source: {e.source}{e.reference&&" · Reference: "+e.reference}</p><Actor id={e.recorded_by} at={e.recorded_at}/>
        {e.workspace_agreement_versions?.length?<ul className="history-list">{[...e.workspace_agreement_versions].sort((a,b)=>b.recorded_at.localeCompare(a.recorded_at)).map(v=><li key={v.id} className="history-entry"><strong>{v.agreement_reference} · {v.version_label}</strong><p>{humanize(v.status)} · Effective: {v.effective_on||"Not recorded"}</p><p>Source: {v.source}{v.evidence&&" · Evidence: "+v.evidence}</p><Actor id={v.recorded_by} at={v.recorded_at}/><AgreementRulesPanel agreement={v} partnerId={id} view={view}/></li>)}</ul>:<p>No agreement versions recorded for this entity.</p>}
        <details className="workflow-disclosure"><summary>Record agreement version</summary>
          <MutationForm action={savePartnerContext} label="Save agreement version">{shared}<input type="hidden" name="context_kind" value="agreement"/><input type="hidden" name="entity_id" value={e.id}/>
            <label className="field">Agreement reference<input name="agreement_reference" required maxLength={200}/></label><label className="field">Version reference<input name="version_label" required maxLength={120}/></label>
            <label className="field">Recorded status<select name="status" defaultValue="unknown">{["unknown","draft","executed","expired","terminated"].map(v=><option key={v} value={v}>{humanize(v)}</option>)}</select></label>
            <label className="field">Effective date (required if executed)<input name="effective_on" type="date"/></label>
            <label className="field">Source<input name="source" required maxLength={300}/></label><label className="field">Document / evidence reference (required if executed)<textarea name="evidence" maxLength={1000}/></label>
            <p className="small-note">Record a new version; previous versions are retained. This does not post a commercial obligation.</p>
          </MutationForm>
        </details>
      </article>)}
      <details className="workflow-disclosure"><summary>Add legal entity</summary>
        <MutationForm action={savePartnerContext} label="Save legal entity">{shared}<input type="hidden" name="context_kind" value="entity"/>
          <label className="field">Legal entity name<input name="legal_name" required maxLength={200}/></label><label className="field">Registration or other reference<input name="reference" maxLength={300}/></label><label className="field">Verification<select name="verification" defaultValue="unknown">{["unknown","reported","confirmed"].map(v=><option key={v} value={v}>{humanize(v)}</option>)}</select></label>
          <label className="field">Source<input name="source" required maxLength={300}/></label>
        </MutationForm>
      </details>
    </section>
    <section className="section"><h3>Hiring requirements ({requirements.length})</h3>
      {requirements.length?<ul className="linked-records">{requirements.map(r=><li key={r.id}><a className="record-link" href={href(view,"requirements")+"&record="+r.id}>{r.title}</a></li>)}</ul>:<p>No requirements recorded.</p>}
      <h3>Placements ({placements.length})</h3>
      {placements.length?<ul className="linked-records">{placements.map(p=><li key={p.id}><a className="record-link" href={href(view,"placements")+"&record="+p.id}>{p.submissions?.candidates?.name??"Candidate"} · {p.submissions?.requirements?.title??"Role"}</a> · {p.joined_on}</li>)}</ul>:<p>No placements recorded.</p>}
      <p className="notice">Commercial obligations are not reconciled. No invoice or payment amount is inferred from these placements.</p>
    </section>
  </section>;
}
