import { Ctx, handle, sid } from "@/lib/api";
import { GameError, deleteStudent, loadState } from "@/lib/server";

export const dynamic = "force-dynamic";

export const GET = (_req: Request, ctx: Ctx) =>
  handle(async () => {
    const s = await loadState(await sid(ctx));
    if (!s) throw new GameError("Student not found", 404);
    return s;
  });

export const DELETE = (_req: Request, ctx: Ctx) =>
  handle(async () => {
    await deleteStudent(await sid(ctx));
    return { ok: true };
  });
