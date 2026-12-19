import Link from "next/link";
import { BarChart3 } from "lucide-react";
import { AmazonReportImport } from "@/components/AmazonReportImport";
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

  // Best categories — grouped by the pin taxonomy (Pinterest metrics only).
  const byCategory = new Map<string, { label: string; pins: number; impressions: number; saves: number; clicks: number }>();
  for (const p of published) {
    const label = p.taxonomy?.label || "Uncategorized";
    const agg = byCategory.get(label) || { label, pins: 0, impressions: 0, saves: 0, clicks: 0 };
    agg.pins += 1; agg.impressions += p.metrics.impressions; agg.saves += p.metrics.saves; agg.clicks += p.metrics.outboundClicks;
    byCategory.set(label, agg);
  }
  const categoryRows = [...byCategory.values()].sort((a, b) => b.impressions - a.impressions);
  const reportCurrency = [...new Set(db.amazonReportImports.map((r) => r.currencySymbol).filter(Boolean))] as string[];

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
        <h2 className="px-2 pt-2 font-extrabold">Best categories <span className="kbd-note">(Pinterest metrics by pin category)</span></h2>
        {categoryRows.length === 0 ? (
          <p className="p-6 text-center text-sm text-stone-500">No published pins yet — publish a few across categories and this ranking fills in.</p>
        ) : (
          <table className="tbl w-full min-w-[560px]">
            <thead><tr><th>Category</th><th>Pins</th><th>Impressions</th><th>Saves</th><th>Outbound clicks</th></tr></thead>
            <tbody>
              {categoryRows.map((c) => (
                <tr key={c.label}>
                  <td className="font-bold">{c.label}</td><td>{c.pins}</td>
                  <td className="font-bold">{fmtNum(c.impressions)}</td><td>{fmtNum(c.saves)}</td><td>{fmtNum(c.clicks)}</td>
                </tr>
              ))}
            </tbody>
          </table>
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

      <section className="card p-5">
        <h2 className="font-extrabold">Affiliate earnings — Amazon report imports</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3 text-sm">
          <p className="rounded-xl bg-stone-50 p-3"><b>A · Pinterest analytics</b><br/><span className="text-stone-500">Impressions, saves and outbound clicks from Pinterest (synced by the worker). Clicks are not sales.</span></p>
          <p className="rounded-xl bg-stone-50 p-3"><b>B · PinPilot click analytics</b><br/><span className="text-stone-500">Landing-page outbound clicks counted here (see Affiliate page product cards), plus Pinterest outbound clicks above.</span></p>
          <p className="rounded-xl bg-stone-50 p-3"><b>C · Amazon Associates reporting</b><br/><span className="text-stone-500">Orders and commission exist only in Amazon’s reports. Import your permitted earnings CSV — figures below are exactly what your file reported, never estimated.</span></p>
        </div>
        <div className="mt-4"><AmazonReportImport /></div>
        {db.amazonReportImports.length === 0 ? (
          <p className="mt-4 text-sm text-stone-500">No Amazon reports imported yet. Nothing here fabricates conversions or commission.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="tbl w-full min-w-[620px]">
              <thead><tr><th>Imported</th><th>File</th><th>Rows</th><th>Clicks (Amazon)</th><th>Orders</th><th>Earnings (Amazon)</th></tr></thead>
              <tbody>
                {db.amazonReportImports.map((r) => (
                  <tr key={r.id}>
                    <td className="whitespace-nowrap font-semibold">{fmtDate(r.importedAt)}</td>
                    <td className="font-mono text-xs">{r.fileName}</td>
                    <td>{r.totals.rows}</td><td>{fmtNum(r.totals.clicks)}</td><td className="font-bold">{fmtNum(r.totals.orders)}</td>
                    <td className="font-bold">{r.currencySymbol || ""}{fmtNum(r.totals.earnings)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {reportCurrency.length > 1 && <p className="hint mt-2">Imports span multiple currencies ({reportCurrency.join(", ")}) — totals are shown per import, not merged.</p>}
          </div>
        )}
      </section>
    </div>
  );
}
