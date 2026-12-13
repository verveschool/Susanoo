"use server";
import { cookies } from "next/headers";
import { todayIndia, workflowDate } from "../lib/operational-types";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  isSection,
  validId, workflowReady, backendConfig,
  membership,
  request,
  session,
  sessionCookie,
} from "../lib/workspace";

export async function signIn(form: FormData):Promise<{error:string;href?:string}> {
  const config=backendConfig();
  if(!config)return {error:"Workspace backend is unavailable."};
  const email=String(form.get("email")??"").trim(),password=String(form.get("password")??"");
  if(!email||!password||email.length>254||password.length>4096)return {error:"Check your email and password."};
  try{
    const res=await request("/auth/v1/token?grant_type=password",undefined,{email,password});
    if(!res.ok)return {error:"Check your email and password and try again."};
    const {access_token,expires_in}=await res.json();
    if(typeof access_token!=="string"||typeof expires_in!=="number"||expires_in<=0)return {error:"Sign-in could not be completed."};
    (await cookies()).set(sessionCookie,access_token,{
      httpOnly:true,secure:process.env.NODE_ENV==="production"&&!(config.mode==="synthetic"&&config.endpoint.startsWith("http://127.0.0.1")),
      sameSite:"lax",path:"/",maxAge:expires_in,
    });
    revalidatePath("/");
    return {error:"",href:"/?section=overview"};
  }catch{return {error:"Workspace connection unavailable. Try again."};}
}

export async function signOut():Promise<{error:string;href?:string}> {
  const token=await session();
  (await cookies()).delete(sessionCookie);
  if(token)await request("/auth/v1/logout?scope=local",token,{},"POST").catch(()=>undefined);
  revalidatePath("/");
  return {error:"",href:"/?signed_out=1"};
}

export async function save(form: FormData) {
  const table = String(form.get("section"));
  if (!isSection(table)) throw new Error("Unknown section");
  const token = await session();
  if (!token) redirect("/?notice=expired");
  const member = await membership(token);
  if (!member || member.role === "partner") redirect("/");
  if(member.role==="scout"&&!["candidates","submissions","interviews","actions"].includes(table))redirect("/?notice=failed");
  if(table==="actions"&&await workflowReady(token))redirect("/?section=actions&add=1");
  const fields = {
    partners: ["name"],
    candidates: ["name"],
    requirements: ["title", "partner_id"],
    submissions: ["candidate_id", "requirement_id"],
    interviews: ["submission_id", "round_label", "scheduled_at"],
    placements: ["submission_id", "joined_on"],
    actions: ["title"],
  }[table];
  const destination =
    "/?view=" +
    (form.get("view") === "team" ? "team" : "executive") +
    "&section=" +
    table;
  const values: Record<string, string> = { id: String(form.get("request_id")) };
  if(!validId(values.id))redirect(destination+"&add=1&notice=invalid");
  if (
    member.scout_id &&
    ["candidates", "submissions", "actions"].includes(table)
  )
    values.scout_id = member.scout_id;
  if (
    member.role === "executive" &&
    ["submissions", "actions", "candidates"].includes(table)
  ) {
    const scout = String(form.get("scout_id") ?? "");
    if (scout) values.scout_id = scout;
  }
  if (table === "candidates") {
    const email = String(form.get("email") ?? "")
      .trim()
      .toLowerCase();
    if (email) values.email = email;
  }
  for (const field of fields) {
    const value = String(form.get(field) ?? "").trim();
    if (!value || value.length>200 || (field.endsWith("_id")&&!validId(value))) redirect(destination + "&add=1&notice=invalid");
    if(field==="joined_on"&&(!workflowDate(value)||value>todayIndia()))redirect(destination+"&add=1&notice=invalid");
    if(field==="round_label"&&value.length>120)redirect(destination+"&add=1&notice=invalid");
    if(field==="scheduled_at"){
      if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)||Number.isNaN(Date.parse(value+":00+05:30")))redirect(destination+"&add=1&notice=invalid");
      values[field]=new Date(value+":00+05:30").toISOString();
    } else values[field]=value;
  }
  const res = await request("/rest/v1/" + table, token, values);
  redirect(
    destination +
      (res.ok ? "" : "&add=1") +
      "&notice=" +
      (res.ok
        ? "saved"
        : res.status === 409
          ? "duplicate"
          : res.status === 401
            ? "expired"
            : "failed"),
  );
}

export async function completeAction(form: FormData) {
  const token = await session();
  if (!token) redirect("/?notice=expired");
  const member=await membership(token);
  if(!member||member.role==="partner")redirect("/");
  const id=String(form.get("id"));
  const destination="/?view="+(form.get("view")==="team"?"team":"executive")+"&section=actions";
  if(!validId(id))redirect(destination+"&notice=invalid");
  if(await workflowReady(token))redirect(destination+"&record="+id);
  const res=await request("/rest/v1/actions?id=eq."+id+"&complete=eq.false&select=id",token,{complete:true},"PATCH",{"Prefer":"return=representation"});
  const changed=res.ok&&(await res.json()).length===1;
  redirect(destination+"&notice="+(changed?"saved":res.ok?"conflict":"failed"));
}
export async function sendScoutMessage(form: FormData) {
  const token = await session();
  if (!token) redirect("/?notice=expired");
  const member = await membership(token);
  if (!member || member.role === "partner") redirect("/");
  const scout = member.scout_id ?? String(form.get("scout_id") ?? "");
  const body = String(form.get("body") ?? "").trim();
  const destination =
    "/?view=team&section=overview&scout=" + encodeURIComponent(scout);
  if (!body || body.length > 2000 || !/^[\da-f-]{36}$/i.test(scout))
    redirect(destination + "&notice=invalid");
  const res = await request("/rest/v1/scout_messages", token, {
    scout_id: scout,
    body,
  });
  redirect(destination + "&notice=" + (res.ok ? "saved" : "failed"));
}

export async function releaseSubmission(form: FormData) {
  const token = await session();
  if (!token) redirect("/?notice=expired");
  const member = await membership(token);
  if (member?.role !== "executive") redirect("/");
  const id = String(form.get("id") ?? "");
  const destination = "/?view=team&section=submissions"+(validId(id)?"&record="+id:"");
  if (!/^[\da-f-]{36}$/i.test(id) || form.get("confirm") !== "yes")
    redirect(destination + "&notice=invalid");
  const res = await request(
    "/rest/v1/submissions?select=id,display_stage,candidates(name),requirements(title,partner_id)&id=eq." +
      id,
    token,
  );
  if (!res.ok) redirect(destination + "&notice=failed");
  const [s] = await res.json();
  if (!s?.candidates?.name || !s?.requirements?.partner_id)
    redirect(destination + "&notice=invalid");
  const saved = await request("/rest/v1/partner_releases", token, {
    submission_id: id,
    partner_id: s.requirements.partner_id,
    candidate_name: s.candidates.name,
    requirement: s.requirements.title,
    stage: s.display_stage ?? (await workflowReady(token) ? "Shared" : "Introduced"),
  });
  redirect(
    destination +
      "&notice=" +
      (saved.ok ? "saved" : saved.status === 409 ? "duplicate" : "failed"),
  );
}

export async function revokeRelease(form: FormData) {
  const token = await session();
  if (!token) redirect("/?notice=expired");
  const member = await membership(token);
  if (member?.role !== "executive") redirect("/");
  const id = String(form.get("id") ?? ""),
    partner = String(form.get("partner") ?? "");
  if (!/^[\da-f-]{36}$/i.test(id) || !/^[\da-f-]{36}$/i.test(partner))
    redirect("/");
  const res = await request(
    "/rest/v1/partner_releases?id=eq." + id + "&partner_id=eq." + partner,
    token,
    undefined,
    "DELETE",
    {"Prefer":"return=representation"},
  );
  const changed=res.ok&&(await res.json()).length===1;
  redirect(
    "/?view=partner&section=profiles&partner=" +
      partner +
      "&notice=" +
      (changed ? "saved" : res.ok?"conflict":"failed"),
  );
}


export async function saveCandidateProfile(form: FormData) {
  const token = await session();
  if (!token) redirect("/?notice=expired");
  const member = await membership(token);
  if (!member || member.role === "partner") redirect("/");
  const id = String(form.get("id") ?? "");
  const view = form.get("view") === "team" ? "team" : "executive";
  const destination = "/?view=" + view + "&section=candidates&record=" + encodeURIComponent(id);
  if (!validId(id)) redirect("/?notice=invalid");
  const value = (key: string, max: number) => String(form.get(key) ?? "").trim().slice(0, max);
  const numeric = (key: string, max: number) => {
    const raw = value(key, 32);
    if (!raw) return null;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0 || n > max) return undefined;
    return n;
  };
  const url = (key: string) => {
    const raw = value(key, 1000);
    if (!raw) return null;
    try { return new URL(raw).protocol === "https:" ? raw : undefined; }
    catch { return undefined; }
  };
  const experience = numeric("total_experience", 60);
  const currentCtc = numeric("current_ctc", 1000000000);
  const expectedCtc = numeric("expected_ctc", 1000000000);
  const graduation = value("graduation_year", 4);
  const resume = url("resume_url");
  const portfolio = url("portfolio_url");
  if (experience === undefined || currentCtc === undefined || expectedCtc === undefined ||
      (graduation && (!/^\d{4}$/.test(graduation) || Number(graduation) < 1970 || Number(graduation) > 2100)) ||
      resume === undefined || portfolio === undefined) redirect(destination + "&notice=invalid");
  const list = (key: string) => value(key, 1000).split(",").map(s => s.trim()).filter(Boolean).slice(0, 30);
  const workMode = value("work_mode", 20);
  const employment = value("employment_status", 30);
  if ((workMode && !["onsite","hybrid","remote","flexible"].includes(workMode)) ||
      (employment && !["employed","serving_notice","available","student","other"].includes(employment)))
    redirect(destination + "&notice=invalid");
  const payload = {
    phone: value("phone", 40) || null,
    city: value("city", 120) || null,
    current_company: value("current_company", 160) || null,
    current_title: value("current_title", 160) || null,
    total_experience: experience,
    education: value("education", 200) || null,
    graduation_year: graduation ? Number(graduation) : null,
    current_ctc: currentCtc,
    expected_ctc: expectedCtc,
    notice_period: value("notice_period", 100) || null,
    skills: list("skills"),
    industries: list("industries"),
    preferred_locations: list("preferred_locations"),
    work_mode: workMode || null,
    employment_status: employment || null,
    resume_url: resume,
    portfolio_url: portfolio,
    profile_summary: value("profile_summary", 2000) || null,
    profile_updated_at: new Date().toISOString()
  };
  const res = await request("/rest/v1/candidates?id=eq." + id + "&select=id", token, payload, "PATCH", {"Prefer":"return=representation"});
  const changed = res.ok && (await res.json()).length === 1;
  redirect(destination + "&notice=" + (changed ? "saved" : res.status === 401 ? "expired" : "failed"));
}
