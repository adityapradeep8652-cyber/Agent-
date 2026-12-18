import Link from "next/link";
import { History } from "lucide-react";
import { fmtDateFull } from "@/lib/format";
import { getDb } from "@/lib/store";

export const dynamic = "force-dynamic";

export default function HistoryPage() {
  const db = getDb();
  const attempts = [...db.publishAttempts].sort((a, b) => new Date(b.attemptedAt).getTime() - new Date(a.attemptedAt).getTime());
  const titleOf = (pinId: string) => db.pins.find((p) => p.id === pinId)?.title || "(deleted pin)";
  const successes = attempts.filter((a) => a.outcome === "success").length;
  const failures = attempts.filter((a) => a.outcome === "failure").length;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-3xl font-extrabold tracking-tight"><History className="text-rose-600" /> Publishing history</h1>
        <p className="mt-1 text-sm text-stone-500">
          Every attempt, forever: {attempts.length} total · <span className="font-bold text-emerald-700">{successes} succeeded</span> ·{" "}
          <span className="font-bold text-red-700">{failures} failed</span>. Request snapshots never contain tokens.
        </p>
      </div>

      <section className="card overflow-x-auto p-2 sm:p-4">
        {attempts.length === 0 ? (
          <p className="p-6 text-center text-sm text-stone-500">No publishing attempts yet.</p>
        ) : (
          <table className="tbl w-full min-w-[720px]">
            <thead>
              <tr><th>When</th><th>Pin</th><th>Mode</th><th>Result</th><th>HTTP</th><th>Detail</th></tr>
            </thead>
            <tbody>
              {attempts.map((a) => (
                <tr key={a.id}>
                  <td className="whitespace-nowrap font-semibold">{fmtDateFull(a.attemptedAt)}</td>
                  <td>
                    <Link href={`/pins/${a.pinId}`} className="font-semibold hover:text-rose-700">{titleOf(a.pinId)}</Link>
                    {a.pinterestPinId && <span className="block font-mono text-[11px] text-stone-400">{a.pinterestPinId}</span>}
                  </td>
                  <td><span className="chip" style={{ fontSize: ".7rem" }}>{a.mode}</span></td>
                  <td>
                    <span className={`st ${a.outcome === "success" ? "st-published" : a.outcome === "failure" ? "st-failed" : "st-publishing"}`}>{a.outcome}</span>
                    {a.retryable && <span className="ml-1 text-xs font-bold text-amber-700">retryable</span>}
                  </td>
                  <td className="font-mono">{a.httpStatus ?? "—"}</td>
                  <td className="max-w-[320px] text-xs text-stone-600">
                    {a.errorCode && <span className="font-mono font-bold text-red-700">{a.errorCode} · </span>}
                    {a.errorMessage || (a.request ? JSON.stringify(a.request) : "—")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
