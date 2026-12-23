import { checkIn, listGateSlots } from "@tavaro/core/gate";
import { maybeStaff } from "@/lib/session";

// Plain requests, not server actions: actions wait in line, so one stuck on a bad signal would hold up every later scan.
const headers = { "Cache-Control": "no-store" };

/** How many are in, counting the other gates. */
export async function GET(_request: Request, ctx: RouteContext<"/api/gate/[id]">) {
  if (!(await maybeStaff())) return new Response(null, { status: 401 });
  const [slot] = await listGateSlots((await ctx.params).id);
  if (!slot) return new Response(null, { status: 404 });
  return Response.json({ arrived: slot.arrived, sold: slot.sold, listArrived: slot.listArrived, listed: slot.listed }, { headers });
}

/** Checks a ticket in. Only this site's pages can send JSON here, so no other site can use a ticket up. */
export async function POST(request: Request, ctx: RouteContext<"/api/gate/[id]">) {
  const me = await maybeStaff();
  if (!me) return new Response(null, { status: 401 });
  if (!request.headers.get("content-type")?.startsWith("application/json")) return new Response(null, { status: 415 });
  const body = (await request.json().catch(() => null)) as { code?: unknown } | null;
  if (typeof body?.code !== "string") return new Response(null, { status: 400 });
  return Response.json(await checkIn(me.id, (await ctx.params).id, body.code), { headers });
}
