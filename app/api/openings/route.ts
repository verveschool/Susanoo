import { request } from "../../../lib/workspace";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const r = await request(
      "/rest/v1/public_openings?select=id,company,profile,title,city,experience,schedule,pay,summary,duties,criteria,learning,fresh,deadline&state=eq.published&order=deadline.asc,id.asc",
    );
    if (r.ok)
      return Response.json(await r.json(), {
        headers: { "Cache-Control": "no-store" },
      });
  } catch {}
  return Response.json([], { status: 503 });
}
