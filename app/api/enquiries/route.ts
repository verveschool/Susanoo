import { backendConfig, request, validId } from "../../../lib/workspace";
function headers(req: Request) {
  const origin = req.headers.get("origin") || "";
  if (
    !["https://www.verveschool.com", "https://verveschool.com"].includes(
      origin,
    ) &&
    !(
      backendConfig()?.mode === "synthetic" &&
      /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)
    )
  )
    return null;
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    Vary: "Origin",
    "Cache-Control": "no-store",
  };
}
export function OPTIONS(req: Request) {
  const h = headers(req);
  return new Response(null, { status: h ? 204 : 403, headers: h || {} });
}
export async function POST(req: Request) {
  const h = headers(req);
  if (!h) return new Response(null, { status: 403 });
  const reply = (status: number) => new Response(null, { status, headers: h });
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    Number(req.headers.get("content-length")) > 16384
  )
    return reply(400);
  let data;
  try {
    data = await req.json();
  } catch {
    return reply(400);
  }
  if (
    !data ||
    data.website ||
    data.consent !== true ||
    !validId(String(data.id)) ||
    !["candidate", "terms", "hiring", "contact"].includes(data.kind)
  )
    return reply(400);
  const { id, kind } = data;
  const read = (k: string) =>
    typeof data[k] === "string" ? data[k].trim() : "";
  const name = read("name"),
    email = read("email").toLowerCase(),
    subject = read("subject"),
    note = read("note"),
    profile = read("profile");
  if (
    !name ||
    !subject ||
    !/^\S+@\S+\.\S+$/.test(email) ||
    (profile && !/^https:\/\/[^\s/]+/i.test(profile))
  )
    return reply(400);
  try {
    const res = await request(
      "/rest/v1/website_enquiries",
      undefined,
      { id, kind, name, email, subject, note, profile, consent: true },
      "POST",
      { Prefer: "return=minimal" },
    );
    return reply(
      res.ok ? 201 : res.status === 429 ? 429 : res.status === 400 ? 400 : 503,
    );
  } catch {
    return reply(503);
  }
}
