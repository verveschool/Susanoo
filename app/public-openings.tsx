import { session, membership, request, validId } from "../lib/workspace";
import { todayIndia } from "../lib/operational-types";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
const fields = [
  ["company", "Employer", 120],
  ["profile", "About the employer", 600],
  ["title", "Job title", 120],
  ["city", "City or remote", 120],
  ["experience", "Experience", 120],
  ["schedule", "Working hours and days", 160],
  ["pay", "Pay range and split", 200],
  ["summary", "Role summary", 600],
  ["duties", "Responsibilities", 2000],
  ["criteria", "Requirements", 2000],
  ["learning", "How people learn on the job", 2000],
] as const;
type Opening = Record<(typeof fields)[number][0], string> & {
  id: string;
  deadline: string;
  state: string;
  fresh: boolean;
  revision: number;
};
const route = "/?view=executive&section=requirements";
async function update(data: FormData) {
  "use server";
  const token = await session();
  if (!token || (await membership(token))?.role !== "executive")
    throw Error("Executive access required");
  const id = String(data.get("id") || ""),
    revision = Number(data.get("revision")),
    intent = String(data.get("intent"));
  const payload: Record<string, string | boolean | number> = {};
  if (id) {
    if (!validId(id) || !Number.isSafeInteger(revision) || revision < 1)
      throw Error("Invalid record");
    payload.revision = revision + 1;
  }
  if (intent === "draft") {
    for (const [name, , limit] of fields) {
      const value = String(data.get(name) || "").trim();
      if (!value || value.length > limit)
        throw Error("Check all public fields");
      payload[name] = value;
    }
    payload.fresh = data.has("fresh");
    payload.deadline = String(data.get("deadline"));
    payload.state = "draft";
  } else if (id && ["published", "paused", "closed"].includes(intent)) {
    if (intent === "published" && !data.has("approval"))
      throw Error("Confirm employer approval");
    payload.state = intent;
  } else throw Error("Invalid action");
  const filter = id
    ? "?id=eq." +
      id +
      "&revision=eq." +
      revision +
      (intent === "published" ? "&deadline=gte." + todayIndia() : "")
    : "";
  const res = await request(
    "/rest/v1/public_openings" + filter,
    token,
    payload,
    id ? "PATCH" : "POST",
    { Prefer: "return=representation" },
  );
  const ok = res.ok && (await res.json()).length === 1;
  revalidatePath("/");
  redirect(route + "&publication=" + (ok ? intent : "retry") + "#publishing");
}
function Editor({ row }: { row?: Opening }) {
  return (
    <details>
      <summary>{row ? "Edit public copy" : "Create a public listing"}</summary>
      <form action={update}>
        {row && (
          <>
            <input type="hidden" name="id" value={row.id} />
            <input type="hidden" name="revision" value={row.revision} />
          </>
        )}
        <p>
          Use approved public wording only. Enter one item per line for duties,
          requirements and learning. Saving a draft takes a live listing
          offline.
        </p>
        {fields.map(([key, label, max]) => (
          <label key={key}>
            {label}
            {max > 200 ? (
              <textarea
                name={key}
                rows={4}
                required
                maxLength={max}
                defaultValue={row?.[key]}
              />
            ) : (
              <input
                required
                name={key}
                maxLength={max}
                defaultValue={row?.[key]}
              />
            )}
          </label>
        ))}
        <label>
          <input type="checkbox" name="fresh" defaultChecked={row?.fresh} />{" "}
          Open to freshers
        </label>
        <label>
          Apply through (India time)
          <input
            type="date"
            required
            name="deadline"
            min={todayIndia()}
            defaultValue={row?.deadline}
          />
        </label>
        <button className="primary" name="intent" value="draft">
          Save as draft
        </button>
      </form>
    </details>
  );
}
export async function Publications({
  token,
  notice,
}: {
  token: string;
  notice: unknown;
}) {
  let rows: Opening[];
  try {
    const r = await request(
      "/rest/v1/public_openings?select=*&order=deadline.desc",
      token,
    );
    if (!r.ok) return null;
    rows = await r.json();
  } catch {
    return null;
  }
  return (
    <section className="card publication" id="publishing">
      <details open={!!notice}>
        <summary>Website openings · {rows.length}</summary>
        {notice === "retry" ? (
          <p role="alert">
            Listing changed or deadline passed. Review the current version and
            try again.
          </p>
        ) : (
          !!notice && <p role="status">Listing updated.</p>
        )}
        <Editor />
        {rows.map((row) => {
          const expired = row.deadline < todayIndia();
          return (
            <details key={row.id}>
              <summary>
                {row.title} · {row.company} · {expired ? "expired" : row.state}
              </summary>
              <p>
                {row.city} · {row.pay} · {row.deadline}
              </p>
              <Editor row={row} />
              <form action={update}>
                <input type="hidden" name="id" value={row.id} />
                <input type="hidden" name="revision" value={row.revision} />
                {row.state === "published" && !expired ? (
                  <>
                    <a
                      href={
                        "https://www.verveschool.com/jobs/opening-" + row.id
                      }
                    >
                      View on website ↗
                    </a>
                    <button name="intent" value="paused">
                      Pause
                    </button>
                  </>
                ) : expired ? (
                  <p>Edit the application deadline to reopen.</p>
                ) : (
                  <>
                    <label>
                      <input type="checkbox" name="approval" required /> I
                      verified the public wording, employer approval and
                      availability.
                    </label>
                    <button className="primary" name="intent" value="published">
                      {row.state === "draft" ? "Publish" : "Reopen"}
                    </button>
                  </>
                )}
                {row.state !== "closed" && (
                  <button formNoValidate name="intent" value="closed">
                    Close listing
                  </button>
                )}
              </form>
            </details>
          );
        })}
      </details>
    </section>
  );
}
