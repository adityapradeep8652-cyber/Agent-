import { LayoutGrid } from "lucide-react";
import { BoardsPanel } from "@/components/BoardsPanel";
import { getDb } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function BoardsPage({ searchParams }: { searchParams: Promise<{ connected?: string }> }) {
  const db = getDb();
  const params = await searchParams;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-3xl font-extrabold tracking-tight"><LayoutGrid className="text-rose-600" /> Boards</h1>
        <p className="mt-1 text-sm text-stone-500">Synced from your connected Pinterest account(s). Pins publish to the board you pick at approval time.</p>
      </div>
      {params.connected && (
        <p className="flash flash-ok" role="status">Pinterest account connected and boards synced.</p>
      )}
      <BoardsPanel boards={db.boards} connections={db.connections} />
    </div>
  );
}
