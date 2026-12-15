import {Inbox} from "./enquiries";
import {Publications} from "./public-openings";
import { ChoiceField, SaveButton } from "./form-controls";
import { RecordTable } from "./record-table";
import { Shell, href, type View } from "./workspace-shell";
import { Overview } from "./overview";
import { ActionsPage } from "./action-queue";
import { RecordDetail } from "./record-detail";
import { FinancePage } from "./finance";
import { isRelatedSection, humanize, currentHiringRequirementState, todayIndia } from "../lib/operational-types";
import { currentRequirementStates } from "../lib/operational-records";
import {Calendar} from "./calendar";
import { ScoutWorkspace, PartnerWorkspace } from "./role-views";
import { randomUUID } from "node:crypto";
import { save } from "./operations";
import { SignInForm, SignOutButton } from "./account-controls";
import {
  isSection,
  backendConfig, workflowReady, validId, directory,
  records,
  request,
  sections,
  session,
  type Section,
  type Membership,
} from "../lib/workspace";

const notices: Record<string, string> = {
  signin: "Check your email and password and try again.",
  expired: "Your session has ended. Sign in again.",
  saved: "Saved to the workspace.",
  duplicate: "This record already exists.",
  invalid: "Complete all required fields.",
  failed: "The record could not be saved. Check your access and try again.",
  conflict: "No record changed. It may have changed or be outside your access.",
};
const dependencies: Partial<Record<Section, Section[]>> = {
  requirements: ["partners"],
  submissions: ["candidates", "requirements"],
  interviews: ["submissions"],
  placements: ["submissions"],
};
const fieldNames: Partial<Record<Section, string>> = {
  partners: "partner_id",
  candidates: "candidate_id",
  requirements: "requirement_id",
  submissions: "submission_id",
};
const singular: Record<Section, string> = {
  partners: "partner",
  requirements: "requirement",
  candidates: "candidate",
  submissions: "submission",
  interviews: "interview",
  placements: "placement",
  actions: "action",
};

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const key = typeof params.section === "string" ? params.section : "overview";
  let view: View =
    params.view === "partner"
      ? "partner"
      : params.view === "team" ||
          (!params.view &&
            ["candidates", "submissions", "interviews"].includes(key))
        ? "team"
        : "executive";
  const notice =
    typeof params.notice === "string" ? notices[params.notice] : "";
  const config=backendConfig();
  if(!config)return <main><section className="card entry"><h1>Workspace unavailable</h1><p>This environment has no approved backend configured. Production records are not accessible from a preview or local environment.</p></section></main>;
  const token = await session();
  const access = token
    ? await request(
        "/rest/v1/workspace_members?select=role,scout_id,partner_id&limit=1",
        token,
      )
    : null;
  if (!token || access?.status === 401)
    return (
      <main>
        <section className="card entry">
          <h1>VerveSchool Workspace</h1>
          <p>Sign in with your workspace account.</p>
          {config.mode==="synthetic"&&<p className="notice synthetic-notice">Synthetic test workspace. Only fictional records; do not enter real information.</p>}
          <SignInForm />
          {notice&&<p role="status" className="notice">{notice}</p>}
        </section>
      </main>
    );
  if (!access?.ok) throw new Error("Workspace connection unavailable");
  const members: Membership[] = await access.json();
  if (!members.length && config.mode==="synthetic") return <main><section className="card entry"><h1>Member access</h1><a href="/portfolio">Open my profile</a><SignOutButton /></section></main>;
  if (!members.length)
    return (
      <main>
        <section className="card entry">
          <h1>Workspace access required</h1>
          <p>Ask your workspace administrator to enable your account.</p>
          <SignOutButton />
        </section>
      </main>
    );
  const member = members[0];
  if (member.role === "scout") view = "team";
  if (member.role === "partner") view = "partner";
  if (view === "partner") {
    if (member.role === "scout") view = "team";
    else {
      const partnerSection=["overview","requirements","profiles"].includes(key)?key:"overview";
      return (
        <Shell
          view="partner"
          section={partnerSection}
          member={member}
          partner={
            member.partner_id ??
            (typeof params.partner === "string" ? params.partner : undefined)
          }
        >
          <PartnerWorkspace
            token={token}
            member={member}
            selected={
              typeof params.partner === "string" ? params.partner : undefined
            }
            section={partnerSection}
            notice={partnerSection!==key?"This destination is not available in the partner workspace.":notice}
          />
        </Shell>
      );
    }
  }
  if(key==="enquiries"&&member.role==="executive"&&view==="executive")return <Shell view={view} section={key} member={member}><Inbox token={token} page={Math.min(100000,Math.max(0,Math.floor(Number(params.page)||0)))}/></Shell>
  const enhanced=await workflowReady(token);
  if (view === "team" && key === "overview")
    return (
      <Shell view={view} section="overview" member={member}>
        {config.mode==="synthetic" && member.role==="scout" && <a className="primary" href="/portfolio">My portfolio</a>}
        <ScoutWorkspace
          token={token}
          member={member}
          enhanced={enhanced}
          notice={notice}
          selected={typeof params.scout === "string" ? params.scout : undefined}
        />
      </Shell>
    );
  if(key==="calendar") return <Shell view={view} section="calendar" member={member}><Calendar token={token} view={view} month={typeof params.month==="string"?params.month:undefined}/></Shell>;
  if (
    member.role === "scout" &&
    ["partners", "finance", "collections", "readiness"].includes(key)
  )
    return (
      <Shell view="team" section="overview" member={member}>
        <div className="page-title"><h1>Access unavailable</h1></div>
        <p className="notice">This destination is not available to your scout account. Return to your assigned hiring work.</p>
        <a className="record-link" href={href("team","overview")}>Go to My work</a>
      </Shell>
    );
  if(enhanced&&key==="actions") {
    const scope=member.role==="executive"&&view==="team"&&typeof params.scout==="string"&&validId(params.scout)?params.scout:"";
    return <Shell view={view} section="actions" member={member}><ActionsPage token={token} member={member} view={view} scout={scope} params={params} notice={notice}/></Shell>;
  }
  if(enhanced&&isRelatedSection(key)&&typeof params.record==="string")return <Shell view={view} section={key} member={member}><RecordDetail section={key} id={params.record} token={token} member={member} view={view} notice={notice}/></Shell>;
  if((key==="finance"||key==="collections")&&member.role==="executive")return <Shell view={view} section={key} member={member}><FinancePage view={view} collections={key==="collections"}/></Shell>;
  if (["finance", "collections", "readiness", "earnings"].includes(key)) {
    const info: Record<string, [string, string]> = {
      partner: [
        "Partner workspace",
        "Partner access is pending. Candidate profiles can be shared here once release permissions are connected.",
      ],
      finance: [
        "Finance",
        "Fee and invoice records have not been reconciled with the workspace yet.",
      ],
      collections: [
        "Collections",
        "Receipt allocations are pending reconciliation.",
      ],
      earnings: ["My earnings", "Verified commission records are pending."],
      readiness: [
        "Rules & readiness",
        "Authenticated hiring records and explicit partner releases are connected. Commercial posting, reconciliation, and commission calculations are pending.",
      ],
    };
    const [title, body] = info[key];
    return (
      <Shell view={view} section={key} member={member}>
        <div className="page-title">
          <h1>{title}</h1>
        </div>
        <p className="notice">{body}</p>
        {key==="readiness"&&<section className="section"><h2>Readiness checks</h2><ul className="rules"><li>Role membership controls server and database access; workspace switching is only navigation.</li><li>{enhanced?"Action, outcome, assessment and record history schema is available.":"Enhanced action, outcome and assessment schema has not been installed."}</li><li>Verify partner release and revocation controls for each authorized account.</li><li>Commercial definitions, finance access and reconciliation require business approval.</li></ul></section>}
      </Shell>
    );
  }
  if (!isSection(key))
    return (
      <Shell view={view} section="overview" member={member}>
        <Overview view={view} token={token} enhanced={enhanced} />
      </Shell>
    );
  const section = key;
  const scoutFilter =
    member.role === "executive" &&
    view === "team" &&
    ["submissions", "actions"].includes(section) &&
    typeof params.scout === "string" &&
    /^[0-9a-f-]{36}$/i.test(params.scout)
      ? params.scout
      : "";
  const canAdd =
    member.role === "executive" ||
    ["candidates", "submissions", "interviews", "actions"].includes(section);
  const adding = canAdd && params.add === "1";
  const scoutOptions =
    adding &&
    member.role === "executive" &&
    ["candidates", "submissions", "actions"].includes(section)
      ? await directory(token, "scouts")
      : [];
  const page = Math.max(
    0,
    Math.min(1000000, Math.floor(Number(params.page) || 0)),
  );
  const searchable = [
    "candidates",
    "partners",
    "requirements",
    "actions",
  ].includes(section);
  const query =
    searchable && typeof params.q === "string"
      ? params.q.trim().slice(0, 150)
      : "";
  const [list, choices] = await Promise.all([
    records(section, token, page, query, 50, scoutFilter),
    Promise.all(
      (adding ? (dependencies[section] ?? []) : []).map(async (table) => {
        const options = [];
        let next = 0;
        while (true) {
          const result = await records(table, token, next++, "", 500);
          options.push(...result.items);
          if (!result.more) break;
        }
        return { table, options };
      }),
    ),
  ]);
  const showRequirementStates=enhanced&&section==="requirements"&&member.role==="executive";
  const requirementStates=showRequirementStates?await currentRequirementStates(token,list.items.map(r=>r.id)):null;
  const linked = ["submissions", "interviews", "placements"].includes(section);
  const headers = linked
    ? [
        "Candidate",
        "Role",
        "Partner",
        section === "submissions"
          ? "Tracker stage"
          : section === "placements"
            ? "Joining date"
            : "Interview",
        ...(section === "submissions" ? ["Scout"] : []),
      ]
    : section === "requirements"
      ? ["Role", "Partner", ...(showRequirementStates?["Workflow status"]:[])]
      : section === "actions"
        ? ["Action", "Status"]
        : section === "candidates"
          ? ["Candidate", "Email"]
          : ["Name"];
  const ready = choices.every((c) => c.options.length > 0);
  return (
    <Shell view={view} section={section} member={member}>
      <div className="page-title">
        <h1>{sections[section]}</h1>
        {canAdd && (
          <a
            className="verve-primary primary"
            href={
              href(view, section) +
              (scoutFilter ? "&scout=" + scoutFilter : "") +
              (adding ? "" : "&add=1")
            }
          >
            {adding ? "Close form" : "Add " + singular[section]}
          </a>
        )}
      </div>
      {notice&&<p role="status" className="notice">{notice}</p>}
      {section==="requirements"&&view==="executive"&&member.role==="executive"&&!adding&&<Publications token={token} notice={params.publication}/>}
      {!enhanced&&section==="actions"&&<p className="notice">Legacy action records are available. Detailed status, ownership and audit histories require the operational workflow migration.</p>}
      {adding && (
        <section className="card">
          <h2>Add {singular[section]}</h2>
          {!ready ? (
            <p>
              First add{" "}
              {choices
                .filter((c) => !c.options.length)
                .map((c) => singular[c.table])
                .join(" and ")}
              .
            </p>
          ) : (
            <form action={save}>
              <input type="hidden" name="section" value={section} />
              <input type="hidden" name="view" value={view} />
              <input type="hidden" name="request_id" value={randomUUID()} />
              {["partners", "candidates", "requirements", "actions"].includes(
                section,
              ) && (
                <label className="field">
                  {section === "partners" || section === "candidates"
                    ? "Name"
                    : "Title"}
                  <input
                    name={
                      section === "partners" || section === "candidates"
                        ? "name"
                        : "title"
                    }
                    required
                    maxLength={200}
                  />
                </label>
              )}
              {choices.map(({ table, options }) => (
                <ChoiceField
                  key={table}
                  name={fieldNames[table]!}
                  label={singular[table]}
                  options={options}
                />
              ))}
              {section === "candidates" && (
                <label className="field">
                  Email (optional)
                  <input type="email" name="email" />
                </label>
              )}
              {scoutOptions.length > 0 && (
                <label className="field">
                  Assigned scout
                  <select name="scout_id" defaultValue={scoutFilter}>
                    <option value="">Unassigned</option>
                    {scoutOptions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {section === "interviews" && (
                <>
                  <label className="field">
                    Interview round
                    <input name="round_label" placeholder="e.g. R2 or final" maxLength={120} required />
                  </label>
                  <label className="field">
                    Scheduled time (India)
                    <input type="datetime-local" name="scheduled_at" required />
                  </label>
                </>
              )}
              {section === "placements" && (
                <label className="field">
                  Actual joining date
                  <input type="date" name="joined_on" max={todayIndia()} required />
                </label>
              )}
              <SaveButton>{"Save " + singular[section]}</SaveButton>
            </form>
          )}
        </section>
      )}
      <section className="section" aria-label={sections[section]}>
        {searchable && (
          <form className="record-search" role="search">
            <input type="hidden" name="scout" value={scoutFilter} />
            <input type="hidden" name="view" value={view} />
            <input type="hidden" name="section" value={section} />
            <input
              type="search"
              name="q"
              aria-label={"Search all " + sections[section]}
              defaultValue={query}
              placeholder={"Search all " + sections[section].toLowerCase()}
            />
            <button className="outline">Search</button>
            {query && (
              <a
                href={
                  href(view, section) +
                  (scoutFilter ? "&scout=" + scoutFilter : "")
                }
              >
                Clear
              </a>
            )}
          </form>
        )}
        {!list.items.length ? (
          <p>
            {query
              ? "No matches for “" + query + "”."
              : "No " + sections[section].toLowerCase() + " on this page."}
          </p>
        ) : (
          <RecordTable
            view={view}
            filterPage={!searchable}
            headers={headers}
            rows={list.items.map((row) => ({
              id: row.id,
              detailHref: enhanced&&isRelatedSection(section) ? href(view,section)+"&record="+row.id : undefined,
              source: row.source,
              openAction: section === "actions" && !row.complete,
              canRelease:section==="submissions"&&member.role==="executive",
              cells: (linked
                ? [
                    row.person,
                    row.role,
                    row.partner,
                    row.detail,
                    ...(section === "submissions" ? [row.scout] : []),
                  ]
                : [row.label, ...(headers.length > 1 ? [row.detail] : []), ...(showRequirementStates?[humanize(currentHiringRequirementState(requirementStates?.get(row.id)))]:[])]
              ).map((v) => v ?? ""),
            }))}
          />
        )}
        {page > 0 && (
          <a
            href={
              href(view, section) +
              (scoutFilter ? "&scout=" + scoutFilter : "") +
              "&q=" +
              encodeURIComponent(query) +
              "&page=" +
              (page - 1)
            }
          >
            Previous page{" "}
          </a>
        )}
        {list.more && (
          <a
            href={
              href(view, section) +
              (scoutFilter ? "&scout=" + scoutFilter : "") +
              "&q=" +
              encodeURIComponent(query) +
              "&page=" +
              (page + 1)
            }
          >
            Next page
          </a>
        )}
      </section>
    </Shell>
  );
}
