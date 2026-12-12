import "server-only";
import { request, validId } from "./workspace";
import {
  relatedFields,targetFields,type ActionRecord,type ActionHistory,type OutcomeRecord,type OutcomeSection,
  type RequirementState,type Criterion,type Assessment,type PartnerOwner,type LegalEntity,type RecordEvent,
  type RelatedSection,type PlacementAgreementLink
} from "./operational-types";

const actionProjection = "id,title,status,complete,scout_id,scouts(name),owner_team,due_on,attention_on,reason,next_step,source,evidence,blocker,blocker_owner,review_on,outcome_reason,outcome_note,verification,outcome_source,outcome_evidence,version,created_at,updated_at,created_by,updated_by,"+Object.values(relatedFields).join(",");
export const actionBuckets = ["active","blocked","closed","all"] as const;
export type ActionBucket = typeof actionBuckets[number];

async function fetchRows<T>(token:string,path:string):Promise<T[]> {
  const response=await request("/rest/v1/"+path,token);
  if(!response.ok)throw new Error("Workspace records unavailable");
  return response.json();
}
// Histories are ordered and complete for the selected record; no unbounded workspace-wide queries.
async function historyRows<T>(token:string,path:string):Promise<T[]> {
  const results:T[]=[];
  for(let offset=0;;offset+=200){
    const page=await fetchRows<T>(token,path+"&limit=200&offset="+offset);
    results.push(...page);
    if(page.length<200)return results;
  }
}
export async function actionRecords(token:string,{bucket="active",page=0,query="",scout="",related,limit=25}:{
  bucket?: ActionBucket;page?: number;query?: string;scout?: string;related?:{section:RelatedSection;id:string};limit?:number;
}={}) {
  const where=bucket==="active"?"&status=in.(open,in_progress,blocked)":bucket==="blocked"?"&status=eq.blocked":bucket==="closed"?"&status=in.(completed,cancelled,failed)":"";
  const scope=scout&&validId(scout)?"&scout_id=eq."+scout:"";
  const relation=related&&validId(related.id)?"&"+relatedFields[related.section]+"=eq."+related.id:"";
  const search=query?"&title=ilike."+encodeURIComponent("%"+query.replace(/[%_*\\]/g,"\\$&")+"%"):"";
  const order=bucket==="active"||bucket==="blocked"?"attention_on.asc.nullslast,created_at.asc,id.asc":"updated_at.desc,id.desc";
  const rows=await fetchRows<ActionRecord>(token,"actions?select="+actionProjection+where+scope+relation+search+"&order="+order+"&limit="+(limit+1)+"&offset="+page*limit);
  return {items:rows.slice(0,limit),more:rows.length>limit};
}
export async function actionById(token:string,id:string){
  if(!validId(id)) return null;
  return (await fetchRows<ActionRecord>(token,"actions?select="+actionProjection+"&id=eq."+id+"&limit=1"))[0]??null;
}
export function actionHistory(token:string,id:string){
  return historyRows<ActionHistory>(token,"workspace_action_history?select=version,actor,recorded_at,previous_record,current_record&action_id=eq."+id+"&order=version.desc");
}
export function outcomeHistory(token:string,section:OutcomeSection,id:string){
  return historyRows<OutcomeRecord>(token,"workspace_outcomes?select=id,kind,stage,outcome,reason_code,context,source,evidence,verification,occurred_on,follow_up,follow_up_owner,supersedes,recorded_by,recorded_at&"+targetFields[section]+"=eq."+id+"&order=recorded_at.desc,id.desc");
}
export function requirementHistory(token:string,id:string){
  return historyRows<RequirementState>(token,"workspace_requirement_states?select=version,status,is_correction,reason,recorded_by,recorded_at&requirement_id=eq."+id+"&order=version.desc");
}
export function criteriaFor(token:string,requirement:string){
  return historyRows<Criterion>(token,"workspace_assessment_criteria?select=id,criterion,relevance,recorded_by,recorded_at&requirement_id=eq."+requirement+"&order=recorded_at.asc,id.asc");
}
export function assessmentHistory(token:string,submission:string){
  return historyRows<Assessment>(token,"workspace_assessments?select=id,criterion_id,observation,evidence,reviewed_on,uncertainty,recommendation,recommendation_reason,supersedes,reviewer,recorded_at&submission_id=eq."+submission+"&order=recorded_at.desc,id.desc");
}
export function recordEvents(token:string,section:RelatedSection,id:string){
  return historyRows<RecordEvent>(token,"workspace_record_events?select=id,event_type,actor,recorded_at&record_type=eq."+section+"&record_id=eq."+id+"&order=recorded_at.desc,id.desc");
}
export function partnerContext(token:string,id:string){
  return Promise.all([
    historyRows<PartnerOwner>(token,"workspace_partner_owners?select=id,owner_label,source,recorded_by,recorded_at&partner_id=eq."+id+"&order=recorded_at.desc,id.desc"),
    historyRows<LegalEntity>(token,"workspace_legal_entities?select=id,legal_name,reference,verification,source,recorded_by,recorded_at,workspace_agreement_versions(id,agreement_reference,version_label,status,effective_on,source,evidence,recorded_by,recorded_at,workspace_agreement_rules(*))&partner_id=eq."+id+"&order=recorded_at.desc,id.desc")
  ]);
}
export function partnerRequirements(token:string,id:string) {
  return historyRows<{id:string;title:string}>(token,"requirements?select=id,title&partner_id=eq."+id+"&order=created_at.desc,id.desc");
}
export function submissionReleases(token:string,id:string){
  return historyRows<{id:string;event_type:string;actor:string|null;recorded_at:string}>(token,"workspace_record_events?select=id,event_type,actor,recorded_at&record_type=eq.partner_releases&submission_id=eq."+id+"&order=recorded_at.desc,id.desc");
}
export function partnerPlacements(token:string,id:string){
  // Scope through the joined requirement's partner, not via an inferred brand name.
  return historyRows<{id:string;joined_on:string;submissions:{candidates:{name:string}|null;requirements:{title:string}}}>(token,"placements?select=id,joined_on,submissions!inner(candidates(name),requirements!inner(title,partner_id))&submissions.requirements.partner_id=eq."+id+"&order=joined_on.desc,id.desc");
}

export async function currentRequirementStates(token:string,ids:string[]){
  const valid=ids.filter(validId);
  if(!valid.length)return new Map<string,string>();
  const rows=await fetchRows<{requirement_id:string;status:string}>(token,"workspace_requirement_current?select=requirement_id,status&requirement_id=in.("+valid.join(",")+")");
  return new Map(rows.map(r=>[r.requirement_id,r.status]));
}

export async function placementAgreementHistory(token:string,id:string){
  return historyRows<PlacementAgreementLink>(token,"workspace_placement_agreement_links?select=id,agreement_version_id,source,evidence,verification,supersedes,recorded_by,recorded_at&placement_id=eq."+id+"&order=recorded_at.desc,id.desc");
}
