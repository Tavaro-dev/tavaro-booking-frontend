import { getPublicEvents } from "@tavaro/core/events";

export const dynamic = "force-dynamic";

/** Published public events, for the landing site's Experiences pages. */
export async function GET() {
  return Response.json(await getPublicEvents(), { headers: { "Cache-Control": "public, max-age=30" } });
}
