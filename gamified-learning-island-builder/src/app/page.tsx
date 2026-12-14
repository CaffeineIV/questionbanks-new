import Landing from "@/components/Landing";
import { listStudents } from "@/lib/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const students = await listStudents();
  return <Landing students={students} />;
}
