import Link from "next/link";
import { BarChart3 } from "lucide-react";
import { StatCard, StatusPill } from "@/components/ui";
import { fmtDate, fmtNum } from "@/lib/format";
import { getDb } from "@/lib/store";

export const dynamic = "force-dynamic";

export default function AnalyticsPage() {
  const db = getDb();
  const published = db.pins.filter((p) => p.status === "published");
  const totals = published.reduce(
    (a, p) => ({ impressions: a.impressions + p.metrics.impressions, saves: a.saves + p.metrics.saves, clicks: a.clicks + p.metrics.outboundClicks }),
    { impressions: 0, saves: 0, clicks: 0 }
  );
  const saveRate = totals.impressions ? (totals.saves / totals.impressions) * 100 : 0;

  // Per-day totals across all snapshots (latest snapshot per pin per day wins roughly — sums are indicative).
  const byDay = new Map<string, number>();
  for (const s of db.analyticsSnapshots) {
    const key = s.capturedAt.slice(0, 10);
    byDay.set(key, (byDay.get(key) || 0) + s.impressions);
  }
  const recentDays = Array.from(byDay.entries()).sort((a, b) => a[0].localeCompare(b[0])).slice(-14);
  const maxDay = Math.max(1, ...recentDays.map(([, v]) => v));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-3xl font-extrabold tracking-tight"><BarChart3 className="text-rose-600" /> Analytics</h1>
        <p className="mt-1 text-sm text-stone-500">
          Synced by the automation worker from Pinterest ({db.connections[0]?.mode || "mock"} mode) · {db.analyticsSnapshots.length} snapshot(s) stored.
          Raw provider payloads are kept per snapshot for audit.
        </p>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total impressions" value={fmtNum(totals.impressions)} sub={`Across ${published.length} published pin(s)`} />
        <StatCard label="Total saves" value={fmtNum(totals.saves)} sub={`${saveRate.toFixed(1)}% save rate`} />
        <StatCard label="Outbound clicks" value={fmtNum(totals.clicks)} sub="Clicks to your destination links" />
        <StatCard label="Snapshots synced" value={db.analyticsSnapshots.length} sub="Hourly per published pin" />
      </section>

      <section className="card p-5">
        <h2 className="font-extrabold">Impressions by day (snapshots)</h2>
        {recentDays.length === 0 ? (
          <p className="mt-2 text-sm text-stone-500">No snapshots yet — publish a pin and the worker will start syncing.</p>
        ) : (
          <div className="mt-4 flex h-40 items-end gap-2">
            {recentDays.map(([day, v]) => (
              <div key={day} className="group flex flex-1 flex-col items-center gap-1" title={`${day}: ${fmtNum(v)}`}>
                <div className="w-full rounded-t-md bg-gradient-to-t from-[#e60023] to-[#ff8a5c] group-hover:opacity-80" style={{ height: `${Math.max(3, (v / maxDay) * 100)}%`, minHeight: 4 }} />
                <span className="text-[10px] font-semibold text-stone-400">{new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { day: "numeric" })}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="card overflow-x-auto p-2 sm:p-4">
        <h2 className="px-2 pt-2 font-extrabold">Per-pin performance</h2>
        {published.length === 0 ? (
          <p className="p-6 text-center text-sm text-stone-500">Nothing published yet — metrics appear here after the first successful publish.</p>
        ) : (
          <table className="tbl w-full min-w-[680px]">
            <thead><tr><th>Pin</th><th>Status</th><th>Published</th><th>Impressions</th><th>Saves</th><th>Save rate</th><th>Outbound clicks</th></tr></thead>
            <tbody>
              {published
                .sort((a, b) => b.metrics.impressions - a.metrics.impressions)
                .map((p) => (
                  <tr key={p.id}>
                    <td className="max-w-[260px]">
                      <Link href={`/pins/${p.id}`} className="font-semibold hover:text-rose-700">{p.title}</Link>
                    </td>
                    <td><StatusPill status={p.status} /></td>
                    <td className="whitespace-nowrap">{fmtDate(p.publishedAt)}</td>
                    <td className="font-bold">{fmtNum(p.metrics.impressions)}</td>
                    <td>{fmtNum(p.metrics.saves)}</td>
                    <td>{p.metrics.impressions ? `${((p.metrics.saves / p.metrics.impressions) * 100).toFixed(1)}%` : "—"}</td>
                    <td>{fmtNum(p.metrics.outboundClicks)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
