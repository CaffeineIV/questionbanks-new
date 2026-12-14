import { Ctx, body, handle, sid } from "@/lib/api";
import { completeLesson } from "@/lib/server";

export const dynamic = "force-dynamic";

// POST { lessonId: "math-3" }  → marks the lesson done and grows the student's island.
// Call this from your learning platform whenever a student finishes a lesson.
export async function POST(req: Request, ctx: Ctx) {
  const b = await body(req);
  return handle(async () => completeLesson(await sid(ctx), String(b.lessonId ?? "")));
}
