import type { ReactNode } from "react";
import { Bot, Inbox, Lock } from "lucide-react";
import { fmtDate } from "@/lib/format";
import type { Board, Pin } from "@/lib/types";

export function StatusPill({ status }: { status: Pin["status"] }) {
  const labels: Record<Pin["status"], string> = {
    draft: "Draft",
    pending_review: "Needs review",
    approved: "Approved",
    rejected: "Rejected",
    scheduled: "Scheduled",
    publishing: "Publishing…",
    published: "Published",
    failed: "Failed",
  };
  return (
    <span className={`st st-${status}`}>
      {status === "pending_review" && <Inbox size={12} />}
      {(status === "approved" || status === "scheduled") && <Lock size={12} />}
      {labels[status]}
    </span>
  );
}

export function ModePill({ mode }: { mode: string }) {
  const styles: Record<string, string> = {
    mock: "background:#fff4d6;color:#92600a;border-color:#fedf89",
    sandbox: "background:#e3ecff;color:#175cd3;border-color:#b2ccff",
    live: "background:#e6f8ee;color:#067647;border-color:#a6f4c5",
  };
  return (
    <span className="chip" style={{}} >
      <span className="chip" style={{ border: "none", padding: 0, background: "transparent" }}>
        <span style={{ width: 8, height: 8, borderRadius: 99, display: "inline-block", background: mode === "live" ? "#12b76a" : mode === "sandbox" ? "#2e90fa" : "#f79009" }} />
      </span>
      <b style={undefined}>{mode}</b>
      <span className="kbd-note" style={{ border: "none" }}>{mode === "mock" ? "· demo mode" : mode === "sandbox" ? "· Pinterest sandbox" : "· Pinterest live"}</span>
      <span style={{ display: "none" }}>{styles[mode]}</span>
    </span>
  );
}

export function StatCard({ label, value, sub, icon }: { label: string; value: ReactNode; sub?: string; icon?: ReactNode }) {
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-stone-500">{label}</p>
        {icon}
      </div>
      <p className="mt-1 text-3xl font-extrabold tracking-tight">{value}</p>
      {sub && <p className="text-xs text-stone-500 mt-1">{sub}</p>}
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="card p-10 text-center">
      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
        <Bot size={22} />
      </div>
      <h3 className="font-bold text-lg">{title}</h3>
      <p className="mx-auto mt-1 max-w-md text-sm text-stone-500">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function boardName(boards: Board[], boardId: string | null): string {
  return boards.find((b) => b.id === boardId)?.name || "No board";
}

export function PinRowMeta({ pin, boards }: { pin: Pin; boards: Board[] }) {
  return (
    <span className="text-xs text-stone-500">
      {boardName(boards, pin.boardId)}
      {pin.scheduledAt && pin.status === "scheduled" ? ` · ${fmtDate(pin.scheduledAt)}` : ""}
      {pin.publishedAt ? ` · published ${fmtDate(pin.publishedAt)}` : ""}
    </span>
  );
}
