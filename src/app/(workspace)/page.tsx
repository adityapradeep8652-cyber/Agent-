import Link from "next/link";
import { AlertTriangle, ArrowRight, CalendarClock, CheckCircle2, History, Inbox, Rocket, Sparkles } from "lucide-react";
import { boardName, StatCard, StatusPill } from "@/components/ui";
import { fmtDate, fmtNum, timeAgo } from "@/lib/format";
import { getDb } from "@/lib/store";

export const dynamic = "force-dynamic";

export default function DashboardPage() {
  const db = getDb();
  const byStatus = (s: string) => db.pins.filter((p) => p.status === s).length;
  const published = db.pins.filter((p) => p.status === "published");
  const totals = published.reduce(
    (a, p) => ({ impressions: a.impressions + p.metrics.impressions, saves: a.saves + p.metrics.saves, clicks: a.clicks + p.metrics.outboundClicks }),
    { impressions: 0, saves: 0, clicks: 0 }
  );
  const now = Date.now();
  const dueNow = db.pins.filter((p) => p.status === "scheduled" && p.scheduledAt && new Date(p.scheduledAt).getTime() <= now).length;
  const upcoming = db.pins
    .filter((p) => p.status === "scheduled")
    .sort((a, b) => new Date(a.scheduledAt || 0).getTime() - new Date(b.scheduledAt || 0).getTime())
    .slice(0, 5);
  const recentPublished = [...published].sort((a, b) => new Date(b.publishedAt || 0).getTime() - new Date(a.publishedAt || 0).getTime()).slice(0, 5);
  const needsAttention = db.pins.filter((p) => p.status === "failed");
  const conn = db.connections.find((c) => c.status === "connected");

  // Last-14-days impressions from snapshots (for the mini chart).
  const days: Array<{ label: string; impressions: number }> = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now - i * 86400000);
    const key = d.toISOString().slice(0, 10);
    const impressions = db.analyticsSnapshots
      .filter((s) => s.capturedAt.slice(0, 10) === key)
      .reduce((a, s) => a + s.impressions, 0);
    days.push({ label: d.toLocaleDateString(undefined, { weekday: "narrow" }), impressions });
  }
  const maxImp = Math.max(1, ...days.map((d) => d.impressions));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Good to see you</h1>
          <p className="mt-1 text-sm text-stone-500">
            {conn && conn.mode !== "mock" ? (
              <>Connected to your Pinterest account <b>@{conn.username}</b> ({conn.mode}) · </>
            ) : conn ? (
              <>Demo account <b>@{conn.username}</b> (sample data, not connected to Pinterest) — <Link href="/pinterest" className="font-bold text-rose-600 hover:underline">connect your real Pinterest account</Link> · </>
            ) : (
              <>No Pinterest account connected — <Link href="/pinterest" className="font-bold text-rose-600 hover:underline">connect yours</Link> · </>
            )}
            Worker {db.settings.workerEnabled ? <span className="font-bold text-emerald-700">running</span> : <span className="font-bold text-stone-500">paused</span>} · last tick {timeAgo(db.settings.lastTickAt)}
          </p>
        </div>
        <div className="ml-auto flex gap-2">
          <Link href="/generate" className="btn btn-primary"><Sparkles size={16} /> Generate pins</Link>
          <Link href="/pins" className="btn btn-dark"><Inbox size={16} /> Review queue{byStatus("pending_review") > 0 ? ` (${byStatus("pending_review")})` : ""}</Link>
        </div>
      </div>

      {db.settings.lastTickSummary && (
        <p className="flash flash-ok flex items-center gap-2" role="status">
          <Rocket size={15} className="shrink-0" /> <span><b>Latest automation:</b> {db.settings.lastTickSummary}</span>
        </p>
      )}
      {!db.amazon.trackingId && (
        <p className="flash flash-warn" role="status">
          💰 <b>Monetize your pins with Amazon:</b> add your Associates tracking ID once, then create product pins whose clicks earn commission.{" "}
          <Link className="underline font-bold" href="/affiliate">Set up Amazon Affiliate →</Link>
        </p>
      )}
      {dueNow > 0 && (
        <p className="flash flash-warn" role="status">
          {dueNow} approved pin(s) are due — the worker publishes them on its next tick (every ~10s), or <Link className="underline font-bold" href="/schedule">run it now</Link>.
        </p>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Needs review" value={byStatus("pending_review")} sub="Waiting for your approval" icon={<Inbox size={18} className="text-amber-600" />} />
        <StatCard label="Scheduled" value={byStatus("scheduled")} sub={`${byStatus("approved")} approved & ready`} icon={<CalendarClock size={18} className="text-blue-600" />} />
        <StatCard label="Published" value={published.length} sub={`${fmtNum(totals.impressions)} impressions · ${fmtNum(totals.saves)} saves`} icon={<CheckCircle2 size={18} className="text-emerald-600" />} />
        <StatCard label="Outbound clicks" value={fmtNum(totals.clicks)} sub={needsAttention.length ? `${needsAttention.length} pin(s) need attention` : "No failures waiting"} icon={<History size={18} className="text-rose-600" />} />
      </section>

      <section className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-extrabold">Impressions — last 14 days</h2>
            <Link href="/analytics" className="text-sm font-bold text-rose-600 hover:underline">Analytics <ArrowRight size={13} className="inline" /></Link>
          </div>
          <div className="mt-4 flex h-36 items-end gap-1.5">
            {days.map((d, i) => (
              <div key={i} className="group flex flex-1 flex-col items-center gap-1" title={`${fmtNum(d.impressions)} impressions`}>
                <div
                  className="w-full rounded-t-md bg-gradient-to-t from-[#e60023] to-[#ff8a5c] transition-all group-hover:opacity-80"
                  style={{ height: `${Math.max(3, (d.impressions / maxImp) * 100)}%`, minHeight: 4 }}
                />
                <span className="text-[10px] font-semibold text-stone-400">{d.label}</span>
              </div>
            ))}
          </div>
          <p className="hint">From analytics snapshots synced by the worker ({conn?.mode || "mock"} mode).</p>
        </div>

        <div className="card p-5">
          <h2 className="font-extrabold">Coming up</h2>
          {upcoming.length === 0 ? (
            <p className="mt-2 text-sm text-stone-500">Nothing scheduled. Approve a pin and give it a time.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {upcoming.map((p) => (
                <li key={p.id} className="flex items-center gap-3">
                  <span className="h-12 w-9 shrink-0 overflow-hidden rounded-md bg-stone-100">
                    {p.imageUrl && <img src={p.imageUrl} alt="" className="pin-img" loading="lazy" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <Link href={`/pins/${p.id}`} className="block truncate text-sm font-bold hover:text-rose-700">{p.title}</Link>
                    <span className="text-xs text-stone-500">{boardName(db.boards, p.boardId)} · {fmtDate(p.scheduledAt)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Link href="/schedule" className="mt-4 inline-block text-sm font-bold text-rose-600 hover:underline">Open schedule <ArrowRight size={13} className="inline" /></Link>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="font-extrabold">Recently published</h2>
          {recentPublished.length === 0 ? (
            <p className="mt-2 text-sm text-stone-500">No published pins yet — approve one in the review queue and hit “Publish now”.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[#f3ede3]">
              {recentPublished.map((p) => (
                <li key={p.id} className="flex items-center gap-2 py-2">
                  <StatusPill status={p.status} />
                  <Link href={`/pins/${p.id}`} className="min-w-0 flex-1 truncate text-sm font-semibold hover:text-rose-700">{p.title}</Link>
                  <span className="text-xs text-stone-400">{fmtNum(p.metrics.impressions)} impr.</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="card p-5">
          <h2 className="font-extrabold">Automation rules</h2>
          {db.automationRules.length === 0 ? (
            <p className="mt-2 text-sm text-stone-500">No rules. <Link href="/automation" className="font-bold text-rose-600 hover:underline">Create one</Link> to auto-generate pins daily.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {db.automationRules.slice(0, 4).map((r) => (
                <li key={r.id} className="flex items-center gap-2 text-sm">
                  <span className={`h-2 w-2 rounded-full ${r.enabled ? "bg-emerald-500" : "bg-stone-300"}`} />
                  <span className="font-semibold">{r.name}</span>
                  <span className="ml-auto text-xs text-stone-400">{r.enabled && r.nextRunAt ? `next ${fmtDate(r.nextRunAt)}` : "paused"}</span>
                </li>
              ))}
            </ul>
          )}
          {needsAttention.length > 0 && (
            <p className="flash flash-err mt-4 flex items-center gap-2">
              <AlertTriangle size={15} className="shrink-0" />
              <span>{needsAttention.length} failed pin(s) need a fix — <Link className="underline" href="/pins?status=failed">review them</Link>.</span>
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
