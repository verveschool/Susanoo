import { randomUUID } from "node:crypto";
import { actionById, actionHistory, actionRecords, actionBuckets, type ActionBucket } from "../lib/operational-records";
import { actionOwner, actionStates, activeStatuses, humanize, isRelatedSection, relatedAction, todayIndia, type ActionRecord, type RelatedSection } from "../lib/operational-types";
import { recordById, recordTitle, validId, sections, directory, type Membership } from "../lib/workspace";
import { ActionForm, Actor } from "./workflow-forms";
import { href, type View } from "./workspace-shell";

const scopedHref=(view:View,scout:string)=>href(view,"actions")+(scout?"&scout="+encodeURIComponent(scout):"");
export function ActionList({items,view,scout=""}:{items:ActionRecord[];view:View;scout?:string}){
  const today=todayIndia();
  return items.length?<ul className="action-list">
    {items.map(record=>{
      const related=relatedAction(record),active=activeStatuses.includes(record.status);
      const attention=record.attention_on??(record.status==="blocked"?record.review_on:record.due_on);
      const overdue=active&&attention&&attention<today;
      return <li className="action-row" key={record.id}>
        <div className="action-row-main">
          <div className="entry-heading"><a className="record-link" href={scopedHref(view,scout)+"&record="+record.id}>{record.title}</a>
          <span className={"status-chip "+record.status}>{actionStates[record.status]}</span></div>
          <p>{record.reason||"Reason not recorded — review legacy item."}</p>
          <p className="action-next"><strong>Next:</strong> {record.next_step||"Needs a next action"}</p>
          {related&&<small className="record-kind">Related: {sections[related.section]}</small>}
          {record.status==="blocked"&&<p className="attention-text">Blocker: {record.blocker||"Not recorded"}</p>}
          {!active&&record.outcome_reason&&<p>Outcome: {humanize(record.outcome_reason)}</p>}
        </div>
        <dl className="action-meta">
          <div><dt>Owner</dt><dd>{actionOwner(record)}</dd></div>
          <div><dt>{record.status==="blocked"?"Review":"Due"}</dt><dd className={overdue?"attention-text":undefined}>{attention?<><time dateTime={attention}>{attention}</time>{overdue?" · Overdue":active&&attention===today?" · Today":""}</>:"Not recorded"}</dd></div>
        </dl>
      </li>
    })}
  </ul>:<p className="notice">No actions match this view.</p>;
}

export async function ActionsPage({token,member,view,scout,params,notice}:{
  token:string;member:Membership;view:View;scout:string;params:Record<string,string|string[]|undefined>;notice?:string;
}){
  const base=scopedHref(view,scout),id=typeof params.record==="string"?params.record:"";
  const rawBucket=typeof params.bucket==="string"?params.bucket:"active";
  const bucket=actionBuckets.includes(rawBucket as ActionBucket)?rawBucket as ActionBucket:"active";
  const query=typeof params.q==="string"?params.q.trim().slice(0,150):"";
  const page=Math.max(0,Math.min(1000000,Math.floor(Number(params.page)||0)));
  const viewer=member.role==="scout"?"scout":"executive";
  if(id){
    const action=await actionById(token,id);
    if(!action)return <><a href={base}>Back to actions</a><div className="page-title"><h1>Action unavailable</h1></div><p className="notice">The action does not exist or is outside your workspace access.</p></>;
    const related=relatedAction(action);
    const [history,scouts,linked]=await Promise.all([
      actionHistory(token,id),directory(token,"scouts"),related?recordById(related.section,related.id,token):null
    ]);
    return <>
      <a className="back-link" href={base}>← Back to actions</a>
      <div className="page-title"><div><h1>{action.title}</h1><p>Action record · {actionOwner(action)}</p></div><div className="entry-heading"><span className={"status-chip "+action.status}>{actionStates[action.status]}</span><a className="primary verve-primary" href="#edit-action">Update action</a></div></div>
      {notice&&<p role="status" className="notice">{notice}</p>}
      <div className="action-detail-layout">
        <div>
          <section className="card workflow-card"><h2>Action context</h2>
            <dl className="detail-grid">
              <div><dt>Owner</dt><dd>{actionOwner(action)}</dd></div><div><dt>Due date</dt><dd>{action.due_on||"Not recorded"}</dd></div>
              <div><dt>Reason</dt><dd>{action.reason||"Not recorded"}</dd></div><div><dt>Next action</dt><dd>{action.next_step||"Not recorded"}</dd></div>
              {related&&<div><dt>Related record</dt><dd>{linked?<a className="record-link" href={href(view,related.section)+"&record="+related.id}>{recordTitle(linked)}</a>:"Record unavailable in this view"}</dd></div>}
              <div><dt>Source</dt><dd>{action.source||"Not recorded"}</dd></div><div><dt>Evidence</dt><dd>{action.evidence||"Not recorded"}</dd></div>
              {action.status==="blocked"&&<><div><dt>Blocker</dt><dd>{action.blocker}</dd></div><div><dt>Responsible party</dt><dd>{action.blocker_owner}</dd></div><div><dt>Review date</dt><dd>{action.review_on}</dd></div></>}
              {!activeStatuses.includes(action.status)&&<><div><dt>Closure reason</dt><dd>{humanize(action.outcome_reason)}</dd></div><div><dt>Outcome</dt><dd>{action.outcome_note||"Not recorded"}</dd></div><div><dt>Verification</dt><dd>{humanize(action.verification)}</dd></div><div><dt>Outcome source</dt><dd>{action.outcome_source||"Not recorded"}</dd></div><div><dt>Outcome evidence</dt><dd>{action.outcome_evidence||"Not recorded"}</dd></div></>}
            </dl>
            <p className="small-note">Created {new Date(action.created_at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST</p>
            <p className="small-note">Last updated <Actor id={action.updated_by} at={action.updated_at}/></p>
            {!action.created_by&&<p className="notice">Imported action: missing original actor or context is not inferred.</p>}
          </section>
          <section className="section"><h2>Action history</h2>
            {history.length?<ol className="history-list">{history.map(event=><li className="history-entry" key={event.version}>
              <strong>{event.previous_record?actionStates[event.previous_record.status]+" → ":"Created · "}{actionStates[event.current_record.status]}</strong>
              <p>{event.current_record.outcome_note||event.current_record.blocker||event.current_record.next_step||"Context updated"}</p>
              {event.current_record.outcome_reason&&<p>Reason: {humanize(event.current_record.outcome_reason)} · {humanize(event.current_record.verification)}</p>}
              <Actor id={event.actor} at={event.recorded_at}/>
              <details className="workflow-disclosure"><summary>Inspect recorded context</summary>
                <dl className="detail-grid compact"><div><dt>Title</dt><dd>{event.current_record.title}</dd></div><div><dt>Reason</dt><dd>{event.current_record.reason||"Not recorded"}</dd></div><div><dt>Next step</dt><dd>{event.current_record.next_step||"Not recorded"}</dd></div><div><dt>Due / review</dt><dd>{event.current_record.attention_on||event.current_record.due_on||"Not recorded"}</dd></div><div><dt>Evidence</dt><dd>{event.current_record.evidence||"Not recorded"}</dd></div><div><dt>Outcome evidence</dt><dd>{event.current_record.outcome_evidence||"Not recorded"}</dd></div></dl>
                {event.previous_record&&<p className="small-note">Prior next step: {event.previous_record.next_step||"Not recorded"}</p>}
              </details>
            </li>)}</ol>:<p className="notice">No new history entries. Previous tracker status was retained during migration.</p>}
          </section>
        </div>
        <section className="card workflow-card edit-action" id="edit-action"><h2>Update action</h2><ActionForm key={action.version} action={action} viewer={viewer} scouts={scouts} requestId={randomUUID()} view={view}/></section>
      </div>
    </>;
  }
  const adding=params.add==="1";
  const linkSection=typeof params.related==="string"?params.related:"",linkId=typeof params.related_id==="string"?params.related_id:"";
  const linked=adding&&isRelatedSection(linkSection)&&validId(linkId)?await recordById(linkSection,linkId,token):null;
  const scouts=adding?await directory(token,"scouts"):[];
  const list=await actionRecords(token,{bucket,page,query,scout});
  return <>
    <div className="page-title"><div><h1>Actions</h1><p>Review due work, ownership, blocked items and recorded outcomes.</p></div>
      <a className="primary verve-primary" href={adding?base:base+"&add=1"}>{adding?"Close form":"Add action"}</a>
    </div>
    {notice&&<p role="status" className="notice">{notice}</p>}
    {adding&&<section className="card workflow-card"><h2>Create action</h2>
      {linkSection&&!linked?<p role="alert" className="form-error">The requested related record is unavailable. Return to the record or create an unlinked action.</p>:null}
      <ActionForm viewer={viewer} scouts={scouts} requestId={randomUUID()} initialScout={scout} view={view} related={linked&&isRelatedSection(linkSection)?{section:linkSection,id:linkId,label:recordTitle(linked)}:undefined}/>
      {!linked&&<p className="small-note">To link a follow-up to a requirement, candidate, partner, interview or placement, open that record and choose Create follow-up.</p>}
    </section>}
    <section className="section" aria-label="Action queue">
      <nav className="record-tabs" aria-label="Action filters">{actionBuckets.map(b=><a key={b} href={base+"&bucket="+b+(query?"&q="+encodeURIComponent(query):"")} aria-current={bucket===b?"page":undefined}>{({active:"Needs attention",blocked:"Blocked",closed:"Closed",all:"All"})[b]}</a>)}</nav>
      <form className="record-search" role="search">
        <input type="hidden" name="view" value={view}/><input type="hidden" name="section" value="actions"/><input type="hidden" name="scout" value={scout}/><input type="hidden" name="bucket" value={bucket}/>
        <input type="search" aria-label="Search action titles" name="q" placeholder="Search action titles" defaultValue={query}/><button className="outline">Search</button>{query&&<a href={base+"&bucket="+bucket}>Clear</a>}
      </form>
      <p className="small-note">{bucket==="active"||bucket==="blocked"?"Ordered by next due or review date (India). Missing dates appear last.":"Most recently updated first."}</p>
      <ActionList items={list.items} view={view} scout={scout}/>
      <nav className="pagination" aria-label="Action pages">
        {page>0&&<a href={base+"&bucket="+bucket+"&q="+encodeURIComponent(query)+"&page="+(page-1)}>← Previous</a>}
        <span>Page {page+1}</span>{list.more&&<a href={base+"&bucket="+bucket+"&q="+encodeURIComponent(query)+"&page="+(page+1)}>Next →</a>}
      </nav>
    </section>
  </>;
}
