import { AlertTriangle, CheckCircle2, IndianRupee, Server, Wallet } from "lucide-react";
import { buildCostReport, type CostTier } from "@/lib/costs";
import { getAiStatus } from "@/lib/ai";
import { getDb } from "@/lib/store";

export const dynamic = "force-dynamic";

const TIER_LABEL: Record<CostTier, string> = {
  free: "Free",
  "free-tier": "Free tier",
  "paid-optional": "Paid (optional)",
  variable: "Usage-based ⚠",
};

export default function CostsPage() {
  const db = getDb();
  const ai = getAiStatus();
  const report = buildCostReport(db);
  const u = report.usage;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-3xl font-extrabold tracking-tight"><Wallet className="text-rose-600" /> Costs &amp; free tier</h1>
        <p className="mt-1 max-w-3xl text-sm text-stone-500">
          Zero-budget policy: <b>₹0/month target</b>. Nothing paid is activated without your explicit approval,
          and usage-based services always show a warning instead of a fake ₹0. See <span className="font-mono">docs/COST_POLICY.md</span>.
        </p>
      </div>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="card p-5">
          <p className="flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-stone-400"><IndianRupee size={13} /> Est. fixed monthly cost</p>
          <p className="mt-1 text-3xl font-extrabold">₹{report.estimatedMonthlyInr.toFixed(2)}</p>
          <p className="mt-1 text-xs text-stone-500">Fixed-cost services active right now. Variable (pay-per-use) services are listed separately below — never silently counted as ₹0.</p>
        </div>
        <div className="card p-5">
          <p className="text-xs font-bold uppercase tracking-wide text-stone-400">AI provider</p>
          <p className="mt-1 text-2xl font-extrabold capitalize">{ai.provider === "openai" && ai.hasApiKey ? "OpenAI ⚠ paid" : "Local (built-in)"}</p>
          <p className="mt-1 text-xs text-stone-500">
            {ai.provider === "openai" && ai.hasApiKey
              ? `Text: ${ai.textModel} · Images: ${ai.imageModel} — usage-based billing. Set a hard limit in OpenAI, or AI_PROVIDER=mock for ₹0.`
              : "Template text + locally rendered images. ₹0, no API key, works offline."}
          </p>
        </div>
        <div className="card p-5">
          <p className="text-xs font-bold uppercase tracking-wide text-stone-400">Generation this month</p>
          <p className="mt-1 text-2xl font-extrabold">{u.pinsGeneratedThisMonth} pins</p>
          <p className="mt-1 text-xs text-stone-500">{u.pinsGeneratedTotal} total pins · {u.imagesGenerated} images generated · {u.pinterestPublishes} published</p>
        </div>
      </section>

      {report.warnings.length > 0 && (
        <section className="card border-amber-200 bg-amber-50/60 p-5">
          <h2 className="flex items-center gap-2 font-extrabold"><AlertTriangle size={18} className="text-amber-600" /> Cost &amp; honesty warnings</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-stone-700">
            {report.warnings.map((w) => <li key={w.slice(0, 40)}>{w}</li>)}
          </ul>
        </section>
      )}

      <section>
        <h2 className="mb-3 font-extrabold">Services — free vs paid</h2>
        <div className="space-y-2">
          {report.services.map((s) => (
            <div key={s.name} className="card flex flex-wrap items-start gap-3 p-4">
              {s.active
                ? <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-600" />
                : <span className="mt-0.5 shrink-0 text-stone-300">○</span>}
              <div className="min-w-0 flex-1">
                <p className="font-bold leading-tight">{s.name} <span className="kbd-note">· {s.active ? "ACTIVE" : "not active"}</span></p>
                <p className="text-sm text-stone-500">{s.purpose}</p>
                <p className="mt-0.5 text-xs text-stone-500"><b>Quota/limits:</b> {s.quota}</p>
                <p className="text-xs text-stone-500">{s.note}</p>
              </div>
              <div className="text-right">
                <span className={`st ${s.tier === "free" ? "st-published" : s.tier === "variable" ? "st-rejected" : "st-draft"}`}>{TIER_LABEL[s.tier]}</span>
                <p className="mt-1 text-sm font-extrabold">{s.monthlyInr === null ? "usage-based" : `₹${s.monthlyInr}/mo`}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-3 flex items-center gap-2 font-extrabold"><Server size={18} className="text-rose-600" /> Free hosting options (₹0 paths &amp; their limits)</h2>
        <div className="space-y-2">
          {report.hosting.map((h) => (
            <div key={h.name} className="card p-4">
              <p className="font-bold">{h.name} <span className="kbd-note">· {h.monthlyCost}</span></p>
              <p className="mt-0.5 text-sm text-stone-600"><b>Best for:</b> {h.bestFor}</p>
              <p className="text-sm text-stone-500"><b>Limitations:</b> {h.limitations}</p>
            </div>
          ))}
        </div>
        <p className="hint mt-2">
          Honest bottom line: reliable 24/7 automation at ₹0 is possible on an always-free VM, but <b>not</b> on a PC that is off
          or a sleeping free-tier web service. The cheapest safe always-on path is an always-free VM — never a paid plan by default.
        </p>
      </section>

      <section className="card p-5">
        <h2 className="font-extrabold">Usage counters (this workspace)</h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Pins generated (total)", u.pinsGeneratedTotal],
            ["Images generated", u.imagesGenerated],
            ["Pinterest publishes", u.pinterestPublishes],
            ["Pins scheduled now", u.scheduledPinsNow],
            ["Boards synced", u.boards],
            ["Amazon affiliate clicks", u.affiliateClicks],
            ["Amazon report rows imported", u.amazonReportRowsImported],
            ["AI generations this month", u.pinsGeneratedThisMonth],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl bg-[#fffdf9] p-3 ring-1 ring-[#ede4d8]">
              <dt className="text-[11px] font-bold uppercase tracking-wide text-stone-400">{label}</dt>
              <dd className="mt-0.5 text-xl font-extrabold">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="hint mt-3">Pinterest/Amazon quotas above are platform limits (shown on each service row), not bills — both APIs are free to use within eligibility. AI generations are local (₹0) unless OpenAI is explicitly enabled.</p>
      </section>
    </div>
  );
}
