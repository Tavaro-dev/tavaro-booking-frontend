import { getImage } from "@tavaro/core/events";
import { requireStaff } from "@/lib/session";

export async function GET(_request: Request, ctx: RouteContext<"/photos/[id]">) {
  await requireStaff();
  const image = await getImage((await ctx.params).id, true);
  if (!image) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(image.bytes), { headers: { "Content-Type": image.type, "Cache-Control": "private, max-age=31536000, immutable" } });
}
