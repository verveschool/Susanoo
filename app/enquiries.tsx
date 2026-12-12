import { session, request, validId, membership } from "../lib/workspace";
import { revalidatePath } from "next/cache";
import Link from "next/link";
const labels = {
  candidate: "Candidate",
  hiring: "Hiring brief",
  terms: "Commercial terms",
  contact: "General",
};
type Row = {
  id: string;
  kind: keyof typeof labels;
  name: string;
  email: string;
  subject: string;
  note: string;
  profile: string;
  created_at: string;
  reviewed: boolean;
};
async function mark(data: FormData) {
  "use server";
  const token = await session(),
    id = String(data.get("id"));
  if (!token || !validId(id) || (await membership(token))?.role !== "executive")
    throw Error("Executive access required");
  const res = await request(
    "/rest/v1/website_enquiries?id=eq." + id,
    token,
    { reviewed: data.get("reviewed") === "true" },
    "PATCH",
  );
  if (!res.ok) throw Error("Could not update enquiry");
  revalidatePath("/");
}
export async function Inbox({ token, page }: { token: string; page: number }) {
  const result = await request(
    "/rest/v1/website_enquiries?select=id,kind,name,email,subject,note,profile,reviewed,created_at&order=created_at.desc&limit=26&offset=" +
      page * 25,
    token,
  );
  if (!result.ok)
    return <p role="alert">Enquiries couldn’t load. Refresh to retry.</p>;
  const rows: Row[] = await result.json();
  return (
    <section className="inbox">
      <h1>Website enquiries</h1>
      <p>Applications, hiring briefs and requests from verveschool.com</p>
      {!rows.length && <p className="notice">No enquiries on this page.</p>}
      {rows.slice(0, 25).map((row) => (
        <details className="card" key={row.id}>
          <summary>
            <small>
              {labels[row.kind]} ·{" "}
              {new Date(row.created_at).toLocaleString("en-IN", {
                timeZone: "Asia/Kolkata",
              })}{" "}
              IST · {row.reviewed ? "Reviewed" : "New"}
            </small>
            <strong>
              {row.name} · {row.subject}
            </strong>
          </summary>
          <a
            href={"mailto:" + encodeURIComponent(row.email).replace("%40", "@")}
          >
            {row.email}
          </a>
          {row.note && <p>{row.note}</p>}
          {row.profile.startsWith("https://") && (
            <a
              target="_blank"
              rel="noreferrer noopener nofollow"
              href={row.profile}
            >
              {row.profile} ↗
            </a>
          )}
          <form action={mark}>
            <input type="hidden" name="id" value={row.id} />
            <button
              className="outline"
              name="reviewed"
              value={String(!row.reviewed)}
            >
              {row.reviewed ? "Mark as new" : "Mark reviewed"}
            </button>
          </form>
        </details>
      ))}
      <nav>
        {page > 0 && (
          <Link href={"/?section=enquiries&page=" + (page - 1)}>← Newer</Link>
        )}{" "}
        {rows.length > 25 && (
          <Link href={"/?section=enquiries&page=" + (page + 1)}>Older →</Link>
        )}
      </nav>
    </section>
  );
}
