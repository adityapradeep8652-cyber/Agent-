"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LayoutGrid, Loader2, Plus, RefreshCw } from "lucide-react";
import { createBoardAction, syncBoardsAction, type ActionResult } from "@/lib/actions";
import { ActionButton } from "@/components/ActionButton";
import { timeAgo } from "@/lib/format";
import type { Board, BoardPrivacy, PinterestConnection } from "@/lib/types";

export function BoardsPanel({ boards, connections }: { boards: Board[]; connections: PinterestConnection[] }) {
  const router = useRouter();
  const connected = connections.filter((c) => c.status === "connected");
  const [connectionId, setConnectionId] = useState(connected[0]?.id || "");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [privacy, setPrivacy] = useState<BoardPrivacy>("PUBLIC");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const result: ActionResult = await createBoardAction(connectionId, name, description, privacy);
    setMsg({ ok: result.ok, text: result.message });
    setBusy(false);
    if (result.ok) { setName(""); setDescription(""); router.refresh(); }
  }

  return (
    <div className="space-y-6">
      {msg && <p className={`flash ${msg.ok ? "flash-ok" : "flash-err"}`} role="status">{msg.text}</p>}

      <section className="card p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-extrabold">Connected accounts</h2>
          <span className="ml-auto flex flex-wrap gap-2">
            {connections.map((c) => (
              <ActionButton key={c.id} className="btn btn-ghost btn-sm" run={() => syncBoardsAction(c.id)}>
                <RefreshCw size={14} /> Sync @{c.username} ({c.mode})
              </ActionButton>
            ))}
          </span>
        </div>
        {connections.length === 0 && (
          <p className="mt-2 text-sm text-stone-500">No Pinterest connection yet. Connect one in <a className="font-bold text-rose-600 hover:underline" href="/settings">Settings</a>.</p>
        )}
      </section>

      <section>
        <h2 className="mb-3 font-extrabold">{boards.length} board(s)</h2>
        {boards.length === 0 ? (
          <div className="card p-10 text-center text-sm text-stone-500">No boards synced yet — hit “Sync” above.</div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {boards.map((b) => {
              const conn = connections.find((c) => c.id === b.connectionId);
              return (
                <div key={b.id} className="card p-4">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600"><LayoutGrid size={18} /></span>
                    <div className="min-w-0">
                      <p className="font-bold leading-tight">{b.name}</p>
                      <p className="text-xs text-stone-500">{b.description || "No description"}</p>
                    </div>
                    <span className="chip ml-auto shrink-0" style={{ fontSize: ".68rem" }}>{b.privacy}</span>
                  </div>
                  <p className="mt-3 text-xs text-stone-500">
                    {conn ? `@${conn.username} · ${conn.mode}` : ""} · {b.pinCount ?? "—"} pins · synced {timeAgo(b.lastSyncedAt)}
                  </p>
                  <p className="mt-1 break-all font-mono text-[11px] text-stone-400">Pinterest ID: {b.pinterestBoardId}</p>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <form onSubmit={create} className="card p-5 sm:p-6">
        <h2 className="font-extrabold">Create a board</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div><label className="label" htmlFor="cb-conn">Account</label>
            <select id="cb-conn" className="select" value={connectionId} onChange={(e) => setConnectionId(e.target.value)}>
              {connected.length === 0 && <option value="">No connected account</option>}
              {connected.map((c) => <option key={c.id} value={c.id}>@{c.username} ({c.mode})</option>)}
            </select>
          </div>
          <div><label className="label" htmlFor="cb-priv">Privacy</label>
            <select id="cb-priv" className="select" value={privacy} onChange={(e) => setPrivacy(e.target.value as BoardPrivacy)}>
              <option value="PUBLIC">Public</option><option value="PRIVATE">Private</option><option value="SECRET">Secret (needs secret scopes)</option>
            </select>
          </div>
          <div><label className="label" htmlFor="cb-name">Board name</label><input id="cb-name" className="input" required placeholder="Weeknight Dinner Wins" value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div><label className="label" htmlFor="cb-desc">Description</label><input id="cb-desc" className="input" placeholder="What belongs on this board?" value={description} onChange={(e) => setDescription(e.target.value)} /></div>
        </div>
        <button type="submit" disabled={busy || !connectionId || !name.trim()} className="btn btn-primary btn-sm mt-4">
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Create board
        </button>
      </form>
    </div>
  );
}
