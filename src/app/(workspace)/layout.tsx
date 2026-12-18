import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Bot, Lock, LogOut, Plane } from "lucide-react";
import { SidebarNav } from "@/components/SidebarNav";
import { ModePill } from "@/components/ui";
import { aiProviderName } from "@/lib/ai";
import { timeAgo } from "@/lib/format";
import { pinterestMode } from "@/lib/pinterest";
import { isAuthEnabled, SESSION_COOKIE, validSessionToken } from "@/lib/session";
import { getDb } from "@/lib/store";

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  if (isAuthEnabled()) {
    const store = await cookies();
    if (!validSessionToken(store.get(SESSION_COOKIE)?.value)) redirect("/login");
  }
  const db = getDb();
  const pending = db.pins.filter((p) => p.status === "pending_review").length;
  const scheduled = db.pins.filter((p) => p.status === "scheduled").length;
  const pinMode = pinterestMode();
  const aiMode = aiProviderName();

  return (
    <div className="min-h-screen lg:flex">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 flex-col bg-[#171321] px-4 py-5 lg:flex">
        <Brand />
        <div className="mt-6 flex-1 overflow-y-auto">
          <SidebarNav pending={pending} scheduled={scheduled} />
        </div>
        <PolicyNote />
        {isAuthEnabled() && <LogoutButton />}
      </aside>

      <div className="min-w-0 flex-1">
        {/* Mobile header */}
        <header className="lg:hidden">
          <div className="flex items-center justify-between bg-[#171321] px-4 py-3 text-white">
            <Brand compact />
            {isAuthEnabled() && <LogoutButton compact />}
          </div>
          <div className="border-b border-[#ede4d8] bg-white">
            <SidebarNav pending={pending} scheduled={scheduled} mobile />
          </div>
        </header>

        {/* Desktop top bar */}
        <header className="sticky top-0 z-20 hidden items-center gap-2 border-b border-[#ede4d8] bg-[#faf6f0]/90 px-6 py-3 backdrop-blur lg:flex">
          <ModePill mode={pinMode} />
          <span className="chip">
            <Bot size={13} /> AI: <b>{aiMode}</b>
            <span className="kbd-note">{aiMode === "mock" ? "· local generation" : "· API configured"}</span>
          </span>
          <span className="chip" title={db.settings.lastTickSummary || ""}>
            <span style={{ width: 8, height: 8, borderRadius: 99, background: db.settings.workerEnabled ? "#12b76a" : "#98a2b3", display: "inline-block" }} />
            Worker {db.settings.workerEnabled ? "on" : "paused"} · tick {timeAgo(db.settings.lastTickAt)}
          </span>
          <span className="ml-auto text-xs text-stone-500">{db.users[0]?.name} · {db.users[0]?.email}</span>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 text-white">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#e60023] to-[#ff5a3c] shadow-lg shadow-rose-900/40">
        <Plane size={18} strokeWidth={2.4} />
      </span>
      {!compact && (
        <span className="leading-tight">
          <span className="block text-[17px] font-extrabold tracking-tight">PinPilot AI</span>
          <span className="block text-[11px] font-semibold text-stone-400">Pinterest automation</span>
        </span>
      )}
      {compact && <span className="text-[16px] font-extrabold">PinPilot AI</span>}
    </div>
  );
}

function PolicyNote() {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3 text-xs leading-relaxed text-stone-300">
      <p className="flex items-center gap-1.5 font-bold text-white">
        <Lock size={13} /> Human approval is mandatory
      </p>
      <p className="mt-1 text-stone-400">
        Automation generates and schedules. Only you can approve a pin for publishing — enforced in the API and the worker.
      </p>
    </div>
  );
}

function LogoutButton({ compact = false }: { compact?: boolean }) {
  return (
    <form action="/api/auth/logout" method="post" className={compact ? "" : "mt-3"}>
      <button type="submit" className={compact ? "text-xs font-bold text-stone-300" : "nav-link w-full justify-start"}>
        <LogOut size={16} /> Sign out
      </button>
    </form>
  );
}
