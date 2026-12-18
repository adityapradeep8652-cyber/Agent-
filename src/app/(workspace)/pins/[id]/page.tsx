import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PinEditor } from "@/components/PinEditor";
import { StatCard, StatusPill } from "@/components/ui";
import { fmtDateFull, fmtNum } from "@/lib/format";
import { getDb } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function PinDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = getDb();
  const pin = db.pins.find((p) => p.id === id);
  if (!pin) notFound();

  const attempts = db.publishAttempts.filter((a) => a.pinId === pin.id);
  const snapshots = db.analyticsSnapshots.filter((s) => s.pinId === pin.id).slice(0, 5);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/pins" className="inline-flex items-center gap-1 text-sm font-bold text-rose-600 hover:underline">
          <ArrowLeft size={15} /> Review queue
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{pin.title}</h1>
          <StatusPill status={pin.status} />
          <span className="chip">{pin.ai.provider}</span>
        </div>
        {pin.pinterestPinUrl && (
          <p className="mt-1 text-sm">
            <a className="font-bold text-rose-600 hover:underline" href={pin.pinterestPinUrl} target="_blank" rel="noreferrer">
              View live pin on Pinterest
            </a>{" "}
            <span className="text-stone-400">({pin.pinterestPinId})</span>
          </p>
        )}
      </div>

      {pin.status === "published" && (
        <section className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Impressions" value={fmtNum(pin.metrics.impressions)} sub="All-time synced" />
          <StatCard label="Saves" value={fmtNum(pin.metrics.saves)} sub="All-time synced" />
          <StatCard label="Outbound clicks" value={fmtNum(pin.metrics.outboundClicks)} sub={pin.publishedAt ? `Published ${fmtDateFull(pin.publishedAt)}` : ""} />
        </section>
      )}

      <PinEditor pin={pin} boards={db.boards} amazonConfigured={Boolean(db.amazon.enabled && db.amazon.trackingId)} affiliateProducts={db.affiliateProducts} />

      <section className="card p-5">
        <h2 className="font-extrabold">Publishing attempts</h2>
        {attempts.length === 0 ? (
          <p className="mt-2 text-sm text-stone-500">No publish attempts yet. Approve this pin, then publish now or schedule it.</p>
        ) : (
          <ul className="mt-3 divide-y divide-[#f3ede3]">
            {attempts.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
                <span className={`st ${a.outcome === "success" ? "st-published" : a.outcome === "failure" ? "st-failed" : "st-publishing"}`}>
                  {a.outcome === "success" ? `Published ${a.httpStatus ?? ""}` : a.outcome === "failure" ? `Failed ${a.httpStatus ?? ""}` : "In progress"}
                </span>
                <span className="font-semibold">{fmtDateFull(a.attemptedAt)}</span>
                <span className="chip" style={{ fontSize: ".68rem" }}>{a.mode}</span>
                {a.errorCode && <span className="font-mono text-xs text-red-700">{a.errorCode}</span>}
                {a.errorMessage && <span className="w-full text-xs text-stone-500">{a.errorMessage}</span>}
                {a.retryable && a.outcome === "failure" && <span className="text-xs font-bold text-amber-700">retryable</span>}
                {a.request && <span className="w-full font-mono text-[11px] text-stone-400">{JSON.stringify(a.request)}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {snapshots.length > 0 && (
        <section className="card p-5">
          <h2 className="font-extrabold">Recent analytics snapshots</h2>
          <ul className="mt-3 divide-y divide-[#f3ede3] text-sm">
            {snapshots.map((s) => (
              <li key={s.id} className="flex flex-wrap gap-x-4 gap-y-1 py-2">
                <span className="font-semibold">{fmtDateFull(s.capturedAt)}</span>
                <span>{fmtNum(s.impressions)} impressions</span>
                <span>{fmtNum(s.saves)} saves</span>
                <span>{fmtNum(s.outboundClicks)} outbound clicks</span>
                <span className="chip" style={{ fontSize: ".68rem" }}>{s.source}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
