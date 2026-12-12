import { records, request, type Section } from "../lib/workspace";
import { href, type View } from "./workspace-shell";
import { actionRecords } from "../lib/operational-records";
import { ActionList } from "./action-queue";
import { FinancialSummary } from "./finance";
import { backendConfig } from "../lib/workspace";

async function total(section: Section, token: string) {
  const res = await request(
    "/rest/v1/" + section + "?select=id&limit=1",
    token,
    undefined,
    "HEAD",
    { Prefer: "count=exact" },
  );
  const count = res.headers.get("content-range")?.split("/").pop();
  if (!res.ok || !count || !/^\d+$/.test(count))
    throw new Error("Workspace total unavailable");
  return Number(count).toLocaleString("en-IN");
}
const notes: Record<string, string> = {
  partners: "Hiring companies",
  requirements: "Recorded hiring briefs",
  submissions: "Candidates linked to roles",
  placements: "Recorded joinings",
  candidates: "People in the pipeline",
  interviews: "Recorded interview rounds",
};
export async function Overview({ view, token, enhanced }: { view: View; token: string; enhanced:boolean }) {
  const team = view === "team";
  const keys: Section[] = team
    ? ["candidates", "submissions", "interviews"]
    : ["partners", "requirements", "submissions", "placements"];
  const [counts, latest, actions] = await Promise.all([
    Promise.all(keys.map((k) => total(k, token))),
    records(team ? "interviews" : "placements", token),
    enhanced ? actionRecords(token,{limit:5}) : request(
      "/rest/v1/actions?select=id,title&complete=eq.false&order=created_at.desc&limit=5",
      token,
    ),
  ]);
  if (actions instanceof Response && !actions.ok) throw new Error("Workspace actions unavailable");
  const queue: {id:string;title:string}[] = actions instanceof Response ? await actions.json() : [];
  const actionItems=actions instanceof Response?null:actions.items;
  return (
    <>
      <div className="page-title">
        <div><h1>{team ? "My work" : "Company overview"}</h1><p>{backendConfig()?.mode==="synthetic"?"Synthetic hiring records":"Authenticated hiring records"} · all recorded activity · as of page load (IST)</p></div>
        {team && (
          <a

            className="verve-primary primary"
            href={href(view, "candidates") + "&add=1"}
          >
            Add candidate
          </a>
        )}
      </div>
      <div className={"stats " + (team ? "three" : "four")}>
        {keys.map((key, i) => (
          <a

            className="stat"
            href={href(key === "submissions" ? "team" : view, key)}
            key={key}
          >
            <span>{key[0].toUpperCase() + key.slice(1)}</span>
            <strong>{counts[i]}</strong>
            <small>{notes[key]}</small>
          </a>
        ))}
      </div>
      <section className="section">
        <div className="section-head">
          <h2>{team ? "Your next actions" : "Needs a decision"}</h2>
          <a href={href(view, "actions")}>
            View actions
          </a>
        </div>
        {actionItems?<ActionList items={actionItems} view={view}/>:queue.length ? (
          <ul>
            {queue.map((a) => (
              <li key={a.id}><a className="record-link" href={href(view,"actions")}>{a.title}</a> · context not yet connected</li>
            ))}
          </ul>
        ) : (
          <p>No open actions.</p>
        )}
      </section>
      {!team&&<FinancialSummary view={view} compact/>}
      <section className="section">
        <div className="section-head">
          <h2>
            {team
              ? "Recently recorded interviews"
              : "Recently recorded placements"}
          </h2>
          <a

            href={href(view, team ? "interviews" : "placements")}
          >
            View all
          </a>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {[
                  "Candidate",
                  "Role",
                  "Partner",
                  team ? "Interview" : "Joined",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {latest.items.slice(0, 6).map((r) => (
                <tr key={r.id}>
                  {[r.person, r.role, r.partner, r.detail].map((val, i) => (
                    <td
                      data-label={
                        [
                          "Candidate",
                          "Role",
                          "Partner",
                          team ? "Interview" : "Joined",
                        ][i]
                      }
                      key={i}
                    >
                      {i===0&&enhanced?<a className="record-link" href={href(view,team?"interviews":"placements")+"&record="+r.id}>{val||"Record"}</a>:val}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {!latest.items.length && <p>No records yet.</p>}
        </div>
      </section>
    </>
  );
}
