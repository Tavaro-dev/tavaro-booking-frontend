import { findGuests, setArrived } from "@tavaro/core/gate";
import { maybeStaff } from "@/lib/session";

const headers = { "Cache-Control": "no-store" };

/** Who is asking and what they sent, or the refusal. JSON only, so no other site can send it. */
async function read(request: Request) {
  const me = await maybeStaff();
  if (!me) return new Response(null, { status: 401 });
  if (!request.headers.get("content-type")?.startsWith("application/json")) return new Response(null, { status: 415 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  return { me, body: body ?? {} };
}

/** Finds guests. A POST, so names and phone numbers typed in stay out of addresses and server logs. */
export async function POST(request: Request, ctx: RouteContext<"/api/gate/[id]/guests">) {
  const got = await read(request);
  if (got instanceof Response) return got;
  if (typeof got.body.search !== "string") return new Response(null, { status: 400 });
  return Response.json(await findGuests((await ctx.params).id, got.body.search.slice(0, 100)), { headers });
}

/** Lets tickets in by hand, or undoes it. */
export async function PUT(request: Request, ctx: RouteContext<"/api/gate/[id]/guests">) {
  const got = await read(request);
  if (got instanceof Response) return got;
  const { tickets, arrived } = got.body;
  // 200: the most people one booking can hold.
  if (!Array.isArray(tickets) || tickets.length > 200 || !tickets.every((t) => typeof t === "string") || typeof arrived !== "boolean") return new Response(null, { status: 400 });
  return Response.json(await setArrived(got.me.id, (await ctx.params).id, tickets, arrived), { headers });
}
