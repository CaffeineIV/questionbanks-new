import { Ctx, body, handle, sid } from "@/lib/api";
import { expandTile } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: Ctx) {
  const b = await body(req);
  return handle(async () => expandTile(await sid(ctx), Number(b.x), Number(b.y), String(b.island ?? "")));
}
