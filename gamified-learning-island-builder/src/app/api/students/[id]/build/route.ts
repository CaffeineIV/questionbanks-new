import { Ctx, body, handle, sid } from "@/lib/api";
import { placeBuilding, removeBuilding } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: Ctx) {
  const b = await body(req);
  return handle(async () => placeBuilding(await sid(ctx), Number(b.x), Number(b.y), String(b.building ?? "")));
}

export async function DELETE(req: Request, ctx: Ctx) {
  const b = await body(req);
  return handle(async () => removeBuilding(await sid(ctx), Number(b.x), Number(b.y)));
}
