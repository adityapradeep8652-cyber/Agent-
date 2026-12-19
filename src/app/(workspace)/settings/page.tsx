import { Settings } from "lucide-react";
import { AmazonSettingsPanel } from "@/components/AmazonSettingsPanel";
import { SettingsPanel } from "@/components/SettingsPanel";
import { getAiStatus } from "@/lib/ai";
import { hasStrongEncryptionKey } from "@/lib/crypto";
import { getPinterestStatus } from "@/lib/pinterest";
import { isAuthEnabled } from "@/lib/session";
import { getDb } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const db = getDb();
  const params = await searchParams;
  const pinStatus = getPinterestStatus(db.pinterestAppConfig);
  const aiStatus = getAiStatus();
  const conn = db.connections[0] || null;
  const lastBoardSync = db.boards.reduce((max, b) => (b.lastSyncedAt > max ? b.lastSyncedAt : max), "");
  const lastFailure = db.publishAttempts.find((a) => a.outcome === "failure") || null;
  const failedPins = db.pins.filter((p) => p.status === "failed").length;
  type RegistryRow = { name: string; status: string; tone: string; detail: string; action: string };
  const registry: RegistryRow[] = [
    {
      name: "Pinterest API v5 (OAuth 2.0)",
      status: pinStatus.mode === "mock" ? "Working (mock)" : pinStatus.ready ? "Configured" : "Needs credentials",
      tone: pinStatus.mode === "mock" ? "#92600a" : pinStatus.ready ? "#067647" : "#b42318",
      detail: conn ? `@${conn.username} · ${conn.mode} · ${conn.status} · scopes: ${conn.scopes.join(", ")}` : "No connection",
      action: `Last board sync: ${lastBoardSync ? new Date(lastBoardSync).toLocaleString() : "never"}. ${lastFailure ? `Last API error: ${lastFailure.errorCode || ""} ${lastFailure.errorMessage || ""}` : "No API errors recorded."} Action: ${pinStatus.mode === "mock" ? "set PINTEREST_MODE=sandbox|live with a Trial/Standard developer app to go real." : "keep tokens fresh (auto-refresh on)."}`,
    },
    {
      name: "AI text generation",
      status: aiStatus.provider === "openai" ? (aiStatus.hasApiKey ? "Configured" : "Key missing — mock fallback") : "Working (mock)",
      tone: aiStatus.provider === "openai" && aiStatus.hasApiKey ? "#067647" : "#92600a",
      detail: `Provider: ${aiStatus.provider} · model: ${aiStatus.textModel}`,
      action: "Set AI_PROVIDER=openai + OPENAI_API_KEY for model copy; mock templates work with no key.",
    },
    {
      name: "AI image generation",
      status: aiStatus.provider === "openai" ? (aiStatus.hasApiKey ? "Configured" : "Key missing — mock fallback") : "Working (mock)",
      tone: aiStatus.provider === "openai" && aiStatus.hasApiKey ? "#067647" : "#92600a",
      detail: `Provider: ${aiStatus.provider} · model: ${aiStatus.imageModel} · output 1000x1500`,
      action: "Mock renders real local pin visuals; OpenAI writes PNGs Pinterest can ingest directly.",
    },
    {
      name: "Amazon Associates (tagged links)",
      status: db.amazon.enabled && db.amazon.trackingId ? "Configured" : "Not configured",
      tone: db.amazon.enabled && db.amazon.trackingId ? "#067647" : "#b42318",
      detail: db.amazon.enabled && db.amazon.trackingId ? `Tag ${db.amazon.trackingId} · ${db.amazon.marketplace} · disclosure ${db.amazon.disclosureEnabled ? "on" : "OFF"}` : "No tracking ID saved — links earn nothing until you add yours below",
      action: "Join Associates India, copy your tag from Manage Tracking IDs, save above. Tracking IDs are public in links (not secrets); no Amazon API secret is stored.",
    },
    {
      name: "Amazon Creators API (product data)",
      status: "Not implemented",
      tone: "#6941c6",
      detail: "Replaced PA-API in 2026. Requires approved Associates account + 10 qualifying sales in past 30 days (primary owner credentials).",
      action: "Manual workflow is live instead: paste Amazon URLs (ASIN extracted, no invented price/rating/availability). Add CREATORS_API_* credentials here later if eligible.",
    },
    {
      name: "Cloud storage (pin images)",
      status: "Local (standalone)",
      tone: "#92600a",
      detail: "Assets in data/generated served at /generated/*. Production target: S3/R2 + CDN (docs/PRODUCTION.md).",
      action: "Point PINPILOT_ASSETS_DIR / bucket at object storage when deploying publicly.",
    },
    {
      name: "Notifications",
      status: "In-app only",
      tone: "#92600a",
      detail: `Failed pins visible on Dashboard/History (${failedPins} failed). Last tick: ${db.settings.lastTickSummary || "—"}`,
      action: "Email/webhook notifications not implemented — check History. Zapier can call /api/worker/tick as a trigger.",
    },
    {
      name: "Automation worker / cron",
      status: db.settings.workerEnabled ? "Working" : "Paused",
      tone: db.settings.workerEnabled ? "#067647" : "#b42318",
      detail: `In-process 10s tick (or cron POST /api/worker/tick) · timezone ${db.settings.timezone || "Asia/Kolkata"} · max attempts ${db.settings.maxPublishAttempts}`,
      action: "In production set WORKER_SECRET and call the tick endpoint from cron/an always-on worker — browser tabs are never required.",
    },
  ];
  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-3xl font-extrabold tracking-tight"><Settings className="text-rose-600" /> Settings &amp; connections</h1>
        <p className="mt-1 text-sm text-stone-500">Pinterest OAuth connections, provider credentials, and security posture.</p>
      </div>
      <SettingsPanel
        connections={db.connections}
        pinterest={getPinterestStatus()}
        ai={getAiStatus()}
        strongEncryption={hasStrongEncryptionKey()}
        authEnabled={isAuthEnabled()}
        settings={db.settings}
        flash={params.error || null}
      />
      <AmazonSettingsPanel initial={db.amazon} />

      <section className="card p-5 sm:p-6">
        <h2 className="font-extrabold">Integration registry</h2>
        <p className="mt-1 text-sm text-stone-500">Actual status of every external connection — a settings form alone never counts as “working”.</p>
        <div className="mt-4 overflow-x-auto">
          <table className="tbl w-full min-w-[760px]">
            <thead><tr><th>Integration</th><th>Status</th><th>Configuration</th><th>Last error / required action</th></tr></thead>
            <tbody>
              {registry.map((r) => (
                <tr key={r.name}>
                  <td className="font-bold">{r.name}</td>
                  <td><span className="st" style={{ background: "#f6f3ec", color: r.tone, border: `1px solid ${r.tone}` }}>{r.status}</span></td>
                  <td className="max-w-[300px] text-xs text-stone-600">{r.detail}</td>
                  <td className="max-w-[340px] text-xs text-stone-600">{r.action}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
