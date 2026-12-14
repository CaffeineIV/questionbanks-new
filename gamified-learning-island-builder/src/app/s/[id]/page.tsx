import { notFound } from "next/navigation";
import WorldApp from "@/components/WorldApp";
import { loadState } from "@/lib/server";

export const dynamic = "force-dynamic";

export default async function StudentWorld({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n)) notFound();
  const state = await loadState(n);
  if (!state) notFound();
  return <WorldApp initial={state} />;
}
