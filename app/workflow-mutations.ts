"use server";

import {randomUUID} from "node:crypto";
import { revalidatePath } from "next/cache";
import { membership, request, session, validId, workflowReady, type Membership } from "../lib/workspace";
import {
  actionStates, outcomeReasons, terminalActionStates, isRelatedSection, relatedFields, isOutcomeSection, targetFields,
  outcomeKinds, outcomes, verifications, hiringRequirementTransitions, validHiringStage, workflowDate, todayIndia
} from "../lib/operational-types";

export type MutationResult = { error: string; href?: string };
type Values = Record<string, string | number | boolean | null>;
type Context = {token:string; member:Membership};
const text=(form:FormData,key:string)=>String(form.get(key)??"").trim();
const optional=(form:FormData,key:string)=>text(form,key)||null;
const validText=(value:string|null,max:number,required=false)=>value===null?!required:(!required||value.length>0)&&value.length<=max;
const date=(form:FormData,key:string)=>text(form,key);
const recordedDate=(value:string)=>workflowDate(value)&&value<=todayIndia();
const failure=(error:string):MutationResult=>({error});
const view=(form:FormData)=>form.get("view")==="team"?"team":"executive";
const destination=(form:FormData,section:string,id:string)=>"/?view="+view(form)+"&section="+section+"&record="+id;
const memberContext=async(executiveOnly=false):Promise<Context|MutationResult>=>{
  try {
    const token=await session();
    if(!token)return failure("Your session has ended. Sign in again before saving.");
    const member=await membership(token);
    if(!member||member.role==="partner"||(executiveOnly&&member.role!=="executive"))return failure("You do not have permission to change this record.");
    if(!await workflowReady(token))return failure("Operational workflow migration has not been enabled for this workspace.");
    return {token,member};
  } catch {return failure("Workspace connection unavailable. Your change was not submitted.");}
};
async function write(token:string,path:string,values:Values,method="POST"):Promise<MutationResult|null>{
  try {
    const res=await request(path,token,values,method,{"Prefer":"return=representation"});
    if(res.ok){
      const changed=await res.json();
      if(!Array.isArray(changed)||changed.length!==1)return failure("No record changed. It may be stale or outside your access. Refresh and review before retrying.");
      revalidatePath("/");
      return null;
    }
    if(res.status===401)return failure("Your session has ended. Sign in again.");
    if(res.status===403)return failure("This record or linked record is outside your access.");
    const payload=await res.json().catch(()=>({}));
    if(res.status===409||payload.code==="40001")return failure("The record already exists or changed since you opened it. Refresh and review before retrying.");
    if(res.status===400||payload.code==="23514")return failure("The change violates the workflow or record rules. Check the required fields, allowed transition and related record.");
    return failure("The change could not be saved. Review the record before trying again.");
  }catch{return failure("The connection was interrupted; the save result is unknown. Refresh and check the record before retrying.");}
}
export async function saveAction(_previous:MutationResult,form:FormData):Promise<MutationResult>{
  const ctx=await memberContext();
  if("error" in ctx)return ctx;
  const {token,member}=ctx;
  const existing=text(form,"id"),id=existing||text(form,"request_id");
  if(!validId(id))return failure("Invalid action record.");
  const title=text(form,"title"),reason=text(form,"reason"),next=text(form,"next_step"),due=date(form,"due_on");
  if(!validText(title,200,true)||!validText(reason,600,true)||!validText(next,600,true)||!workflowDate(due))
    return failure("Enter a title, reason, next step and valid due date.");
  const values:Values={title,reason,next_step:next,due_on:due,source:optional(form,"source"),evidence:optional(form,"evidence")};
  if(!validText(values.source as string|null,300)||!validText(values.evidence as string|null,1000))return failure("Source or evidence is too long.");
  const owner=text(form,"owner");
  if(member.role==="scout"){
    if(!member.scout_id)return failure("Your scout identity is unavailable.");
    values.scout_id=member.scout_id; values.owner_team=null;
  } else if(validId(owner)){
    values.scout_id=owner;values.owner_team=null;
  }else if(["Executive team","Talent Operations"].includes(owner)){
    values.scout_id=null;values.owner_team=owner;
  }else return failure("Assign an owner before saving.");
  if(!existing){
    values.id=id;
    const section=text(form,"related_section"),relatedId=text(form,"related_id");
    if(section||relatedId){
      if(!isRelatedSection(section)||!validId(relatedId))return failure("Invalid related record.");
      values[relatedFields[section]]=relatedId;
    }
    const error=await write(token,"/rest/v1/actions?select=id",values);
    if(error)return error;
  }else{
    const status=text(form,"status"),version=Number(form.get("version"));
    if(!Object.hasOwn(actionStates,status)||!Number.isSafeInteger(version)||version<0)return failure("Invalid action state or version.");
    values.status=status;values.version=version+1;
    if(status==="blocked"){
      const blocker=text(form,"blocker"),owner=text(form,"blocker_owner"),review=date(form,"review_on");
      if(!validText(blocker,600,true)||!validText(owner,200,true)||!workflowDate(review))return failure("Blocked actions need a blocker, responsible party and review date.");
      Object.assign(values,{blocker,blocker_owner:owner,review_on:review});
    }
    if(terminalActionStates.includes(status)){
      const outcomeReason=text(form,"outcome_reason"),note=text(form,"outcome_note"),verification=text(form,"verification");
      const source=optional(form,"outcome_source"),evidence=optional(form,"outcome_evidence");
      if(!outcomeReasons.action.includes(outcomeReason)||!validText(note,1000,true)||!verifications.some(v=>v===verification)||
        !validText(source,300,verification!=="unknown")||!validText(evidence,1000,verification==="confirmed"))
        return failure("Choose a closure reason and describe the outcome. Reported outcomes require a source; confirmed outcomes also need evidence.");
      Object.assign(values,{outcome_reason:outcomeReason,outcome_note:note,verification,outcome_source:source,outcome_evidence:evidence});
    }
    const error=await write(token,"/rest/v1/actions?id=eq."+id+"&version=eq."+version+"&select=id",values,"PATCH");
    if(error)return error;
  }
  return {error:"",href:destination(form,"actions",id)+"&notice=saved&rev="+(existing?Number(form.get("version"))+1:0)};
}

export async function recordOutcome(_previous:MutationResult,form:FormData):Promise<MutationResult>{
  const section=text(form,"section"),id=text(form,"record_id"),requestId=text(form,"request_id");
  if(!isOutcomeSection(section)||!validId(id)||!validId(requestId))return failure("Invalid record.");
  const ctx=await memberContext(section==="requirements"||section==="placements");
  if("error" in ctx)return ctx;
  const kind=text(form,"kind"),outcome=text(form,"outcome"),reason=text(form,"reason_code");
  if(!(outcomeKinds[section] as readonly string[]).includes(kind)||!outcomes.some(o=>o===outcome)||!outcomeReasons[kind]?.includes(reason))
    return failure("Choose an outcome and a reason appropriate to the selected stage.");
  const stage=text(form,"stage"),verification=text(form,"verification"),occurredOn=date(form,"occurred_on");
  const context=optional(form,"context"),source=optional(form,"source"),evidence=optional(form,"evidence");
  const followUp=optional(form,"follow_up"),owner=optional(form,"follow_up_owner"),prior=optional(form,"supersedes");
  if(!validText(stage,120,true)||!recordedDate(occurredOn)||!verifications.some(v=>v===verification)||
    !validText(context,1000,reason==="other")||!validText(source,300,verification!=="unknown")||
    !validText(evidence,1000,verification==="confirmed")||!validText(followUp,600,!!owner)||!validText(owner,200,!!followUp)||prior&&!validId(prior))
    return failure("Check the stage, event date, factual context, source and evidence. Other needs detail; a follow-up needs an owner.");
  if (!prior && !validHiringStage(kind,stage)) return failure("Choose a hiring stage for this outcome.");
  const error=await write(ctx.token,"/rest/v1/workspace_outcomes?select=id",{
    id:requestId,kind,[targetFields[section]]:id,stage,outcome,reason_code:reason,context,source,evidence,verification,occurred_on:occurredOn,
    follow_up:followUp,follow_up_owner:owner,supersedes:prior
  });
  if(error)return error;
  return {error:"",href:destination(form,section,id)+"&notice=saved&event="+requestId+"#outcomes"};
}

export async function changeRequirement(_previous:MutationResult,form:FormData):Promise<MutationResult>{
  const ctx=await memberContext(true);
  if("error" in ctx)return ctx;
  const id=text(form,"record_id"),version=Number(form.get("version")),status=text(form,"status"),reason=text(form,"reason");
  if(!validId(id)||!Number.isSafeInteger(version)||version<0||!Object.hasOwn(hiringRequirementTransitions,status)||!validText(reason,1000,true))return failure("Choose a state and record the reason.");
  const error=await write(ctx.token,"/rest/v1/workspace_requirement_states?select=version",{requirement_id:id,version:version+1,status,reason,is_correction:form.get("correction")==="yes"});
  if(error)return error;
  return {error:"",href:destination(form,"requirements",id)+"&notice=saved&rev="+(version+1)+"#requirement-state"};
}

export async function addCriterion(_previous:MutationResult,form:FormData):Promise<MutationResult>{
  const ctx=await memberContext(true);
  if("error" in ctx)return ctx;
  const id=text(form,"record_id"),criterion=text(form,"criterion"),relevance=text(form,"relevance");
  if(!validId(id)||!validText(criterion,200,true)||!validText(relevance,600,true))return failure("Enter the criterion and its relevance to the role.");
  const error=await write(ctx.token,"/rest/v1/workspace_assessment_criteria?select=id",{requirement_id:id,criterion,relevance});
  if(error)return error;
  return {error:"",href:destination(form,"requirements",id)+"&notice=saved&event="+randomUUID()+"#criteria"};
}

export async function saveAssessment(_previous:MutationResult,form:FormData):Promise<MutationResult>{
  const ctx=await memberContext();
  if("error" in ctx)return ctx;
  const id=text(form,"record_id"),criterion=text(form,"criterion_id"),requestId=text(form,"request_id"),prior=optional(form,"supersedes");
  const observation=text(form,"observation"),evidence=text(form,"evidence"),reviewed=date(form,"reviewed_on");
  const uncertainty=optional(form,"uncertainty"),recommendation=text(form,"recommendation"),reason=optional(form,"recommendation_reason");
  if(![id,criterion,requestId].every(validId)||prior&&!validId(prior)||!validText(observation,1000,true)||!validText(evidence,1000,true)||
    !recordedDate(reviewed)||!validText(uncertainty,600)||!["no_recommendation","proceed","review_further","do_not_proceed"].includes(recommendation)||
    !validText(reason,1000,recommendation!=="no_recommendation"))return failure("Give job-relevant evidence and observation, a valid review date, and a reason for any recommendation.");
  const error=await write(ctx.token,"/rest/v1/workspace_assessments?select=id",{id:requestId,submission_id:id,criterion_id:criterion,observation,evidence,reviewed_on:reviewed,uncertainty,recommendation,recommendation_reason:reason,supersedes:prior});
  if(error)return error;
  return {error:"",href:destination(form,"submissions",id)+"&notice=saved&event="+requestId+"#assessments"};
}

export async function savePartnerContext(_previous:MutationResult,form:FormData):Promise<MutationResult>{
  const ctx=await memberContext(true);
  if("error" in ctx)return ctx;
  const id=text(form,"record_id"),kind=text(form,"context_kind"),source=text(form,"source");
  if(!validId(id)||!validText(source,300,true))return failure("Choose the record and give a factual source.");
  let table:string,values:Values;
  if(kind==="owner"){
    const owner=text(form,"owner_label");
    if(!validText(owner,200,true))return failure("Enter the relationship owner.");
    table="workspace_partner_owners";values={partner_id:id,owner_label:owner,source};
  }else if(kind==="entity"){
    const name=text(form,"legal_name"),reference=optional(form,"reference"),verification=text(form,"verification");
    if(!validText(name,200,true)||!validText(reference,300)||!verifications.some(v=>v===verification))return failure("Enter the legal entity and its verification state.");
    table="workspace_legal_entities";values={partner_id:id,legal_name:name,reference,verification,source};
  }else if(kind==="agreement"){
    const entity=text(form,"entity_id"),ref=text(form,"agreement_reference"),version=text(form,"version_label"),status=text(form,"status"),
      effective=optional(form,"effective_on"),evidence=optional(form,"evidence");
    if(!validId(entity)||!validText(ref,200,true)||!validText(version,120,true)||!["unknown","draft","executed","expired","terminated"].includes(status)||
      effective&&!workflowDate(effective)||status==="executed"&&!effective||!validText(evidence,1000,status==="executed"))
      return failure("Record the agreement version, status and source. An executed agreement needs an effective date and evidence.");
    // The supplied entity must belong to the displayed partner.
    const check=await request("/rest/v1/workspace_legal_entities?select=id&id=eq."+entity+"&partner_id=eq."+id,ctx.token).catch(()=>null);
    if(!check?.ok||(await check.json()).length!==1)return failure("The legal entity is not available for this partner.");
    table="workspace_agreement_versions";values={entity_id:entity,agreement_reference:ref,version_label:version,status,effective_on:effective,source,evidence};
  }else return failure("Invalid context type.");
  const error=await write(ctx.token,"/rest/v1/"+table+"?select=id",values);
  if(error)return error;
  return {error:"",href:destination(form,"partners",id)+"&notice=saved&event="+randomUUID()+"#partner-context"};
}

// A rule snapshot is a factual transcription tied to ONE agreement version, not a
// global rate and not a financial posting instruction. Missing parameters stay null.
export async function saveAgreementRules(_previous:MutationResult,form:FormData):Promise<MutationResult>{
  const ctx=await memberContext(true);
  if("error" in ctx)return ctx;
  const partner=text(form,"record_id"),agreement=text(form,"agreement_version_id"),requestId=text(form,"request_id"),prior=optional(form,"supersedes");
  if(![partner,agreement,requestId].every(validId)||prior&&!validId(prior))return failure("Choose the correct agreement version.");
  const source=text(form,"source"),evidence=optional(form,"evidence"),verification=text(form,"verification");
  if(!validText(source,300,true)||!validText(evidence,1000,verification==="confirmed")||!verifications.some(v=>v===verification))
    return failure("Record the source and verification; confirmed transcription requires evidence.");
  const currency=optional(form,"currency");
  if(currency&&!/^[A-Z]{3}$/.test(currency))return failure("Use an explicit three-letter currency code or leave unknown.");
  const rawRate=text(form,"fee_rate_percent");
  let rate:number|null=null;
  if(rawRate){
    if(!/^\d{1,3}(\.\d{1,2})?$/.test(rawRate))return failure("Enter the fee rate as a percentage with at most two decimal places.");
    const [whole,decimal=""]=rawRate.split(".");
    rate=Number(whole)*100+Number(decimal.padEnd(2,"0"));
    if(rate>10000)return failure("Enter a fee rate from 0 to 100 percent.");
  }
  const values:Values={id:requestId,agreement_version_id:agreement,currency,fee_rate_bps:rate,source,evidence,verification,supersedes:prior};
  const prose=["fee_basis","basis_inclusions","basis_exclusions","earning_conditions","due_conditions","replacement_eligible_events","replacement_exclusions","replacement_remedy","refund_treatment","introduction_scope","prior_consideration_exception","billing_dispute_terms","tax_treatment","late_payment_terms"];
  for(const field of prose){
    const value=optional(form,field);
    if(!validText(value,1000))return failure("A commercial term is too long.");
    values[field]=value;
  }
  const enumerations:Record<string,string[]>={
    earning_event:["actual_joining","continuous_employment","other"],
    due_event:["actual_joining","fee_entitlement","invoice_issue","invoice_receipt","other"],
    replacement_start:["actual_joining","fee_entitlement","other"]
  };
  for(const [field,allowed] of Object.entries(enumerations)){
    const value=optional(form,field);
    if(value&&!allowed.includes(value))return failure("Select a valid contractual event.");
    values[field]=value;
  }
  for(const [count,basis,allowed] of [
    ["qualifying_days","qualifying_day_basis",["calendar","business"]],
    ["due_offset_days","due_day_basis",["calendar","business"]],
    ["replacement_days","replacement_day_basis",["calendar","business"]],
    ["introduction_window_value","introduction_window_unit",["calendar_days","business_days","calendar_months"]]
  ] as [string,string,string[]][]){
    const number=optional(form,count),unit=optional(form,basis);
    if(Boolean(number)!==Boolean(unit)||number&&(!/^\d+$/.test(number)||Number(number)>36500)||unit&&!allowed.includes(unit))
      return failure("For a recorded period, enter both the number and its calendar/business-day or month basis.");
    values[count]=number===null?null:Number(number);values[basis]=unit;
  }
  const limit=optional(form,"replacement_limit");
  if(limit&&(!/^\d+$/.test(limit)||Number(limit)>1000))return failure("Enter a whole replacement limit or leave unknown.");
  values.replacement_limit=limit===null?null:Number(limit);
  for(const f of ["continuous_employment_required","replacement_requires_earned_fee"]){
    const value=text(form,f);
    if(!["","yes","no"].includes(value))return failure("Choose yes, no or not recorded.");
    values[f]=value===""?null:value==="yes";
  }
  // Confirm the agreement belongs to the selected partner; never attach terms to a
  // similarly named brand or assumed legal entity.
  try{
    const v=await request("/rest/v1/workspace_agreement_versions?select=id,entity_id&id=eq."+agreement,ctx.token);
    if(!v.ok)return failure("Agreement version unavailable.");
    const [row]=await v.json();
    if(!row||!validId(row.entity_id))return failure("Agreement version unavailable.");
    const entity=await request("/rest/v1/workspace_legal_entities?select=id&id=eq."+row.entity_id+"&partner_id=eq."+partner,ctx.token);
    if(!entity.ok||(await entity.json()).length!==1)return failure("Agreement version is not linked to this partner.");
  }catch{return failure("Could not verify the entity and agreement relationship.");}
  const error=await write(ctx.token,"/rest/v1/workspace_agreement_rules?select=id",values);
  if(error)return error;
  return {error:"",href:destination(form,"partners",partner)+"&notice=saved&event="+requestId+"#agreement-"+agreement};
}

export async function linkPlacementAgreement(_previous:MutationResult,form:FormData):Promise<MutationResult>{
  const ctx=await memberContext(true);if("error" in ctx)return ctx;
  const id=text(form,"record_id"),agreement=text(form,"agreement_version_id"),req=text(form,"request_id"),prior=optional(form,"supersedes"),
    source=text(form,"source"),evidence=optional(form,"evidence"),verification=text(form,"verification");
  if(![id,agreement,req].every(validId)||prior&&!validId(prior)||!validText(source,300,true)||!verifications.some(v=>v===verification)||!validText(evidence,1000,verification==="confirmed"))
    return failure("Select an agreement version and record its source and evidence.");
  // Access and matching partner/entity are also enforced atomically in the DB trigger.
  const error=await write(ctx.token,"/rest/v1/workspace_placement_agreement_links?select=id",{id:req,placement_id:id,agreement_version_id:agreement,source,evidence,verification,supersedes:prior});
  if(error)return error;
  return {error:"",href:destination(form,"placements",id)+"&notice=saved&event="+req+"#placement-agreement"};
}
