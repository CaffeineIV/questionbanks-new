import { handle, body } from "@/lib/api";
import { createStudent, listStudents } from "@/lib/server";

export const dynamic = "force-dynamic";

export const GET = () => handle(() => listStudents());

export async function POST(req: Request) {
  const b = await body(req);
  return handle(async () => {
    const id = await createStudent(String(b.name ?? "Explorer"), String(b.color ?? "#10b981"), String(b.course ?? "math"));
    return { id };
  });
}
