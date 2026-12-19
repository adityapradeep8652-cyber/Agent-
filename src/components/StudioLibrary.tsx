"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ClipboardCopy, FolderOpen } from "lucide-react";
import {
  STUDIO_STATUS_LABELS,
  STUDIO_STATUSES,
  type StudioStatus,
} from "@/lib/studio";

export interface StudioLibraryItem {
  id: string;
  title: string;
  imageUrl: string | null;
  studioStatus: StudioStatus;
  departmentId: string | null;
  departmentLabel: string;
  categoryLabel: string;
  updatedLabel: string;
  packageText: string;
}

const STATUS_TONE: Record<StudioStatus, string> = {
  researching: "st-draft",
  image_generated: "st-pending_review",
  content_ready: "st-approved",
  approved: "st-published",
  published_manually: "st-published",
};

export function StudioLibrary({ items }: { items: StudioLibraryItem[] }) {
  const [query, setQuery] = useState("");
  const [dept, setDept] = useState("all");
  const [status, setStatus] = useState<string>("all");
  const [msg, setMsg] = useState<string | null>(null);

  const departments = useMemo(() => {
    const seen = new Map<string, string>();
    for (const i of items) if (i.departmentId) seen.set(i.departmentId, i.departmentLabel);
    return [...seen.entries()].map(([id, label]) => ({ id, label }));
  }, [items]);

  const visible = items.filter((i) => {
    if (dept !== "all" && i.departmentId !== dept) return false;
    if (status !== "all" && i.studioStatus !== status) return false;
    if (query) {
      const q = query.toLowerCase();
      if (!`${i.title} ${i.categoryLabel}`.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  async function copyPackage(item: StudioLibraryItem) {
    try {
      await navigator.clipboard.writeText(item.packageText);
      setMsg(`“${item.title.slice(0, 40)}” package copied ✓ — paste it in Pinterest.`);
    } catch {
      setMsg("Copy failed — open the post and use the big COPY COMPLETE PIN PACKAGE button.");
    }
  }

  return (
    <section>
      <h2 className="mb-3 flex items-center gap-2 font-extrabold"><FolderOpen size={18} className="text-rose-600" /> Pin Library — your saved posts</h2>
      {msg && <p className="flash flash-ok mb-3" role="status">{msg}</p>}
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <input
          className="input"
          placeholder="Search saved posts…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search saved posts"
        />
        <select className="select" value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Filter by department">
          <option value="all">All departments</option>
          {departments.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
        </select>
        <select className="select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
          <option value="all">All statuses</option>
          {STUDIO_STATUSES.map((s) => <option key={s} value={s}>{STUDIO_STATUS_LABELS[s]}</option>)}
        </select>
      </div>

      {visible.length === 0 ? (
        <div className="card p-8 text-center text-sm text-stone-500">
          No saved posts match. Pick a product above → <b>Make Pin Package</b> — it is saved here automatically, so nothing is ever lost.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((i) => (
            <article key={i.id} className="card overflow-hidden">
              {i.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={i.imageUrl} alt={i.title} className="h-44 w-full object-cover bg-stone-100" loading="lazy" />
              ) : (
                <div className="flex h-44 items-center justify-center bg-stone-100 text-sm text-stone-400">No image</div>
              )}
              <div className="p-4">
                <p className="font-bold leading-tight">{i.title}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <span className={`st ${STATUS_TONE[i.studioStatus]}`} style={{ fontSize: ".68rem" }}>{STUDIO_STATUS_LABELS[i.studioStatus]}</span>
                  {i.departmentLabel && <span className="chip" style={{ fontSize: ".7rem" }}>{i.departmentLabel}</span>}
                  {i.categoryLabel && <span className="chip" style={{ fontSize: ".7rem" }}>{i.categoryLabel}</span>}
                </div>
                <p className="hint mt-2">Updated {i.updatedLabel}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link href={`/studio/${i.id}`} className="btn btn-primary btn-sm">Open post</Link>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => copyPackage(i)}>
                    <ClipboardCopy size={14} /> Copy package
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
