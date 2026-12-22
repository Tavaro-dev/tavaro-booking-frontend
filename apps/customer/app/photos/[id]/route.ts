import { getImage } from "@tavaro/core/events";

/** An event photo. A new upload gets a new id, so each one can be cached for good. */
export async function GET(_request: Request, ctx: RouteContext<"/photos/[id]">) {
  const image = await getImage((await ctx.params).id);
  if (!image) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(image.bytes), { headers: { "Content-Type": image.type, "Cache-Control": "public, max-age=31536000, immutable" } });
}
