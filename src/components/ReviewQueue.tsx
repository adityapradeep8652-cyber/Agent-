"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Loader2, Search } from "lucide-react";
import { bulkApproveAction } from "@/lib/actions";
import { boardName, StatusPill } from "@/components/ui";
import { fmtDate } from "@/lib/format";
import type { Board, Pin, PinStatus } from "@/lib/types";

type Filter = "all" | PinStatus;

export function ReviewQueue({ pins, boards }: { pins: Pin[]; boards: Board[] }) {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [dept, setDept] = useState("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: pins.length };
    for (const p of pins) c[p.status] = (c[p.status] || 0) + 1;
    return c;
  }, [pins]);

  const visible = pins.filter((p) => {
    if (filter !== "all" && p.status !== filter) return false;
    if (dept !== "all" && p.taxonomy?.departmentId !== dept) return false;
    if (query) {
      const q = query.toLowerCase();
      const hay = `${p.title} ${p.description} ${p.keywords.join(" ")} ${p.ai.topic}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const approvable = visible.filter((p) => ["pending_review", "draft", "rejected", "failed"].includes(p.status));
  const selectedApprovable = approvable.filter((p) => selected.has(p.id));

  async function bulkApprove() {
    if (!selectedApprovable.length) return;
    setBusy(true);
    setMsg(null);
    const result = await bulkApproveAction(selectedApprovable.map((p) => p.id));
    setMsg(result.message);
    setSelected(new Set());
    setBusy(false);
    router.refresh();
  }

  const tabs: Array<{ value: Filter; label: string }> = [
    { value: "all", label: "All" },
    { value: "pending_review", label: "Needs review" },
    { value: "approved", label: "Approved" },
    { value: "scheduled", label: "Scheduled" },
    { value: "draft", label: "Drafts" },
    { value: "published", label: "Published" },
    { value: "failed", label: "Failed" },
    { value: "rejected", label: "Rejected" },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {tabs.map((t) => (
          <button
            key={t.value} type="button" onClick={() => setFilter(t.value)}
            className={`btn btn-xs ${filter === t.value ? "btn-dark" : "btn-ghost"}`}
          >
            {t.label} {counts[t.value] ? `· ${counts[t.value]}` : ""}
          </button>
        ))}
        <select
          className="select w-full sm:w-52"
          value={dept}
          onChange={(e) => setDept(e.target.value)}
          aria-label="Filter by department"
        >
          <option value="all">All departments</option>
          <option value="fashion">Women's & Girls' Fashion</option>
          <option value="tech">Technology & Gadgets</option>
          <option value="lifestyle">Lifestyle & Organization</option>
        </select>
        <label className="relative w-full sm:w-64">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
          <input className="input" style={{ paddingLeft: "2rem" }} placeholder="Search pins…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </div>

      {approvable.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-stone-300 bg-white/60 px-4 py-2.5">
          <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              checked={approvable.length > 0 && approvable.every((p) => selected.has(p.id))}
              onChange={(e) => {
                const next = new Set(selected);
                if (e.target.checked) approvable.forEach((p) => next.add(p.id));
                else approvable.forEach((p) => next.delete(p.id));
                setSelected(next);
              }}
            />
            Select all approvable ({approvable.length})
          </label>
          <button type="button" className="btn btn-primary btn-sm" disabled={busy || selectedApprovable.length === 0} onClick={bulkApprove}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
            Approve selected ({selectedApprovable.length})
          </button>
          <span className="hint" style={{ marginTop: 0 }}>Bulk approve never publishes — scheduling stays per-pin.</span>
        </div>
      )}
      {msg && <p className="flash flash-ok mt-3" role="status">{msg}</p>}

      {visible.length === 0 ? (
        <div className="card mt-4 p-10 text-center text-sm text-stone-500">
          No pins match this filter. <Link className="font-bold text-rose-600 hover:underline" href="/generate">Generate some pins</Link> to get started.
        </div>
      ) : (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((pin) => {
            const canApprove = ["pending_review", "draft", "rejected", "failed"].includes(pin.status);
            return (
              <article key={pin.id} className="card overflow-hidden flex flex-col">
                <Link href={`/pins/${pin.id}`} className="block aspect-[16/10] bg-stone-100">
                  {pin.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={pin.imageUrl} alt={pin.altText || pin.title} className="pin-img" loading="lazy" />
                  ) : (
                    <span className="flex h-full items-center justify-center text-xs text-stone-400">No image</span>
                  )}
                </Link>
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-center gap-2">
                    {canApprove && (
                      <input
                        type="checkbox" aria-label={`Select ${pin.title}`}
                        checked={selected.has(pin.id)}
                        onChange={(e) => {
                          const next = new Set(selected);
                          if (e.target.checked) next.add(pin.id); else next.delete(pin.id);
                          setSelected(next);
                        }}
                      />
                    )}
                    <StatusPill status={pin.status} />
                    <span className="text-xs text-stone-400">{pin.ai.provider}</span>
                  </div>
                  <Link href={`/pins/${pin.id}`} className="mt-2 font-bold leading-snug hover:text-rose-700">{pin.title}</Link>
                  <p className="mt-1 line-clamp-2 flex-1 text-sm text-stone-500">{pin.description}</p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {pin.keywords.slice(0, 3).map((k) => <span key={k} className="keyword-pill">#{k.replace(/\s+/g, "")}</span>)}
                  </div>
                  {pin.taxonomy && <p className="mt-2"><span className="chip" style={{ fontSize: ".68rem" }}>{pin.taxonomy.label}</span></p>}
                  <p className="mt-3 text-xs text-stone-500">
                    {boardName(boards, pin.boardId)}
                    {pin.status === "scheduled" && pin.scheduledAt ? ` · ${fmtDate(pin.scheduledAt)}` : ""}
                    {pin.status === "published" && pin.publishedAt ? ` · ${fmtDate(pin.publishedAt)}` : ""}
                  </p>
                  {pin.lastError && <p className="mt-1 text-xs font-semibold text-red-600 line-clamp-2">{pin.lastError}</p>}
                  <div className="mt-3 flex gap-2">
                    <Link href={`/pins/${pin.id}`} className="btn btn-ghost btn-sm">Review</Link>
                    {canApprove && (
                      <QueueQuickApprove pinId={pin.id} />
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function QueueQuickApprove({ pinId }: { pinId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button" className="btn btn-primary btn-sm" disabled={busy}
      onClick={async () => {
        setBusy(true);
        const { approvePinAction } = await import("@/lib/actions");
        await approvePinAction(pinId);
        setBusy(false);
        router.refresh();
      }}
    >
      {busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Approve
    </button>
  );
}
