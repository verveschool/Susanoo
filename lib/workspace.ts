import "server-only";
import { cookies } from "next/headers";

import { backendConfig } from "./backend-config.mjs";
export { backendConfig };

export const sessionCookie = "susanoo_access";

export async function request(
  path: string,
  token?: string,
  body?: object,
  method = body ? "POST" : "GET",
  headers: Record<string, string> = {},
) {
  const config = backendConfig();
  if (!config) throw new Error("Workspace backend is not configured");
  return fetch(config.endpoint + path, {
    method,
    cache: "no-store",
    headers: {
      ...headers,
      apikey: config.publishableKey,
      ...(token ? { Authorization: "Bearer " + token } : {}),
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

export async function session() {
  return (await cookies()).get(sessionCookie)?.value;
}

export type Membership = {
  role: "executive" | "scout" | "partner";
  scout_id: string | null;
  partner_id: string | null;
};
export async function membership(token: string): Promise<Membership | null> {
  const res = await request(
    "/rest/v1/workspace_members?select=role,scout_id,partner_id&limit=1",
    token,
  );
  if (!res.ok) return null;
  return (await res.json())[0] ?? null;
}

// Missing migration is a distinct readiness state; other API failures are errors.
export async function candidatePortfolioReady(token: string) {
  const response = await request("/rest/v1/rpc/candidate_portfolio_version", token);
  if (response.status === 404) return false;
  if (!response.ok) throw new Error("Candidate portfolio readiness unavailable");
  return Number(await response.json()) >= 1;
}

export async function workflowReady(token: string) {
  const response = await request("/rest/v1/rpc/workspace_workflow_version", token);
  if (response.status === 404) return false;
  if (!response.ok) throw new Error("Workflow readiness unavailable");
  return Number(await response.json()) >= 2;
}

export function validId(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export const sections = {
  partners: "Partners",
  requirements: "Requirements",
  candidates: "Candidates",
  submissions: "Submissions",
  interviews: "Interviews",
  placements: "Placements",
  actions: "Actions",
} as const;
export type Section = keyof typeof sections;
export function isSection(key: string): key is Section {
  return Object.hasOwn(sections, key);
}

const projections: Record<Section, string> = {
  partners: "id,name,created_at",
  candidates: "id,name,email,created_at",
  actions: "id,title,complete,created_at",
  requirements: "id,title,partner_id,created_at,partners(name)",
  submissions:
    "id,display_stage,source_url,source_date_text,source_stage,requirement_id,candidate_id,created_at,scout_id,scouts(name),candidates(name),requirements(title,partner_id,partners(name))",
  interviews:
    "id,scheduled_at,scheduled_on,round_label,submission_id,created_at,submissions(candidates(name),requirements(title,partner_id,partners(name)))",
  placements:
    "id,joined_on,submission_id,created_at,submissions(candidates(name),requirements(title,partner_id,partners(name)))",
};
type RecordLabel = { name: string };
type Requirement = { title: string; partners: RecordLabel | null; partner_id?: string };
type Submission = { candidates: RecordLabel | null; requirements: Requirement | null };
export type WorkspaceRow = Partial<Requirement & Submission> & {
  id: string;
  created_at?: string;
  partner_id?: string;
  requirement_id?: string;
  candidate_id?: string;
  submission_id?: string;
  scout_id?: string;
  source_stage?: string;
  source_date_text?: string;
  name?: string;
  email?: string;
  scheduled_at?: string;
  scheduled_on?: string;
  round_label?: string;
  display_stage?: string;
  source_url?: string;
  scouts?: RecordLabel;
  joined_on?: string;
  submissions?: Submission;
  complete?: boolean;
  phone?: string | null;
  city?: string | null;
  current_company?: string | null;
  current_title?: string | null;
  total_experience?: number | null;
  education?: string | null;
  graduation_year?: number | null;
  current_ctc?: number | null;
  expected_ctc?: number | null;
  notice_period?: string | null;
  skills?: string[];
  industries?: string[];
  preferred_locations?: string[];
  work_mode?: string | null;
  employment_status?: string | null;
  resume_url?: string | null;
  portfolio_url?: string | null;
  profile_summary?: string | null;
  profile_updated_at?: string | null;
  profile_verified_at?: string | null;
};
function submissionLabel(submission: Submission) {
  return [
    submission.candidates?.name,
    submission.requirements?.title,
    submission.requirements?.partners?.name,
  ].filter(Boolean).join(" · ");
}

export async function records(
  table: Section,
  token: string,
  page = 0,
  query = "",
  pageSize = 50,
  scoutFilter = "",
) {
  const searchColumn =
    table === "candidates" || table === "partners" ? "name" : "title";
  const filter = query
    ? "&" +
      searchColumn +
      "=ilike." +
      encodeURIComponent("%" + query.replace(/[%_*\\]/g, "\\$&") + "%")
    : "";
  const res = await request(
    "/rest/v1/" +
      table +
      "?select=" +
      projections[table] +
      filter +
      (scoutFilter ? "&scout_id=eq." + encodeURIComponent(scoutFilter) : "") +
      "&order=created_at.desc,id.desc&limit=" +
      (pageSize + 1) +
      "&offset=" +
      page * pageSize,
    token,
  );
  if (!res.ok) throw new Error("Workspace records could not be loaded");
  const rows: WorkspaceRow[] = await res.json();
  return {
    more: rows.length > pageSize,
    items: rows.slice(0, pageSize).map((r) => ({
      id: r.id,
      complete: r.complete,
      scout: r.scouts?.name,
      source: r.source_url?.startsWith("https://docs.google.com/spreadsheets/")
        ? r.source_url
        : undefined,
      person: (r.submissions ?? r).candidates?.name,
      role: (r.submissions ?? r).requirements?.title,
      partner: (r.submissions ?? r).requirements?.partners?.name,
      label: r.submissions
        ? submissionLabel(r.submissions)
        : r.candidates && r.requirements
          ? submissionLabel({
              candidates: r.candidates,
              requirements: r.requirements,
            })
          : (r.name ?? r.title ?? ""),
      detail: r.scheduled_at
        ? [r.round_label, new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"}).format(new Date(r.scheduled_at))+" IST"].filter(Boolean).join(" · ")
        : r.scheduled_on
          ? [r.round_label, r.scheduled_on].filter(Boolean).join(" · ")
          : (r.email ??
            r.display_stage ??
            r.joined_on ??
            r.partners?.name ??
            (r.complete === undefined ? "" : r.complete ? "Complete" : "Open")),
    })),
  };
}

export async function recordById(table: Section, id: string, token: string): Promise<WorkspaceRow | null> {
  if (!validId(id)) return null;
  const portfolioFields = "phone,city,current_company,current_title,total_experience,education,graduation_year,current_ctc,expected_ctc,notice_period,skills,industries,preferred_locations,work_mode,employment_status,resume_url,portfolio_url,profile_summary,profile_updated_at,profile_verified_at";
  const projection = table === "candidates" && await candidatePortfolioReady(token)
    ? projections[table] + "," + portfolioFields
    : projections[table];
  const response = await request("/rest/v1/" + table + "?select=" + projection + "&id=eq." + id + "&limit=1", token);
  if (!response.ok) throw new Error("Record unavailable");
  return (await response.json())[0] ?? null;
}
export function recordTitle(row: WorkspaceRow) {
  return row.submissions ? submissionLabel(row.submissions) :
    row.candidates && row.requirements ? submissionLabel({candidates:row.candidates,requirements:row.requirements}) :
    row.name ?? row.title ?? "Record";
}

export type DirectoryEntry = {id:string;name:string};
export async function directory(token:string,table:"scouts"|"partners"):Promise<DirectoryEntry[]> {
  const res=await request("/rest/v1/"+table+"?select=id,name&order=name.asc",token);
  if(!res.ok)throw new Error("Directory unavailable");
  return res.json();
}
