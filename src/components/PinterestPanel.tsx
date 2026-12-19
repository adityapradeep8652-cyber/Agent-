"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Loader2,
  PlugZap,
  Rocket,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  connectMockAction,
  createFirstPinAction,
  disconnectAction,
  savePinterestAppConfigAction,
  testPinterestConnectionAction,
  type ActionResult,
} from "@/lib/actions";
import { ActionButton } from "@/components/ActionButton";
import { fmtDate, timeAgo } from "@/lib/format";
import type { Board, PinterestConnection } from "@/lib/types";

export interface PinterestConfigView {
  effectiveMode: string;
  savedMode: string;
  appId: string;
  hasSecret: boolean;
  redirectUri: string;
  envHasAppId: boolean;
  envHasSecret: boolean;
}

export interface ChecklistItem {
  label: string;
  done: boolean;
  detail: string;
}

const MODE_HELP: Record<string, string> = {
  "": "Auto — uses the server environment (PINTEREST_MODE), demo if unset.",
  mock: "Demo mode: sample account, boards and publishing simulated locally. No Pinterest account needed — nothing reaches Pinterest.",
  sandbox: "Sandbox: real OAuth + API calls against Pinterest's test environment. Needs a Trial developer app. Pins are test-only, invisible to the public.",
  live: "Live: real account, real public pins. Needs Standard access (Pinterest demo-video approval) on your developer app.",
};

export function PinterestPanel({
  config, status, connections, boards, checklist, flash, justConnected,
}: {
  config: PinterestConfigView;
  status: { ready: boolean; missing: string[]; scopes: string[] };
  connections: PinterestConnection[];
  boards: Board[];
  checklist: ChecklistItem[];
  flash?: string | null;
  justConnected?: boolean;
}) {
  const router = useRouter();
  const [mode, setMode] = useState(config.savedMode);
  const [appId, setAppId] = useState(config.appId);
  const [appSecret, setAppSecret] = useState("");
  const [redirectUri, setRedirectUri] = useState(config.redirectUri);
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const effectiveMode = config.effectiveMode;
  const isMock = effectiveMode === "mock";

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const result: ActionResult = await savePinterestAppConfigAction({
      mode: mode as "" | "mock" | "sandbox" | "live",
      appId, appSecret, redirectUri,
    });
    setMsg({ ok: result.ok, text: result.message });
    setBusy(false);
    if (result.ok) { setAppSecret(""); router.refresh(); }
  }

  async function createStarterPin() {
    setCreating(true);
    setMsg(null);
    const result = await createFirstPinAction();
    setCreating(false);
    if (result.ok && result.id) {
      router.push(`/pins/${result.id}`);
      router.refresh();
    } else {
      setMsg({ ok: false, text: result.message });
    }
  }

  return (
    <div className="space-y-6">
      {flash && <p className="flash flash-err" role="alert">{flash}</p>}
      {justConnected && <p className="flash flash-ok" role="status">Pinterest account connected. Your real boards are synced below — test the connection or publish your first pin.</p>}
      {msg && <p className={`flash ${msg.ok ? "flash-ok" : "flash-err"}`} role="status">{msg.text}</p>}

      <section className={`card p-5 ${isMock ? "border-amber-200 bg-amber-50/50" : ""}`}>
        <h2 className="flex items-center gap-2 font-extrabold"><PlugZap size={18} className="text-rose-600" /> Connection status: {effectiveMode.toUpperCase()}</h2>
        {isMock ? (
          <p className="mt-1 text-sm leading-relaxed text-stone-700">
            <b>You are in DEMO mode.</b> The account <span className="font-mono font-bold">@pinpilot.demo</span>, its boards and sample pins are
            simulated inside PinPilot so you can learn the workflow — they are <b>not</b> your Pinterest account and nothing posts to Pinterest.
            To see your <b>actual</b> account information and publish for real: switch to Sandbox or Live below, add your developer app
            credentials, connect, and approve on Pinterest. Your real boards will then sync here.
          </p>
        ) : (
          <p className="mt-1 text-sm text-stone-600">
            Real Pinterest mode (<b>{effectiveMode}</b>) is selected. {status.ready
              ? "Credentials look complete — connect below, approve on Pinterest, then test the connection."
              : <>Still missing: <b>{status.missing.join(", ")}</b> — complete the form below and Save.</>}
          </p>
        )}
        <div className="mt-4 space-y-1.5">
          {checklist.map((c) => (
            <p key={c.label} className="flex items-start gap-2 text-sm">
              {c.done ? <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600" /> : <XCircle size={16} className="mt-0.5 shrink-0 text-stone-300" />}
              <span><b>{c.label}</b> <span className="text-stone-500">— {c.detail}</span></span>
            </p>
          ))}
        </div>
      </section>

      <form onSubmit={save} className="card p-5 sm:p-6">
        <h2 className="flex items-center gap-2 font-extrabold"><KeyRound size={18} className="text-rose-600" /> 1 · Your Pinterest developer app credentials</h2>
        <p className="mt-1 text-sm text-stone-500">
          Create the app at{" "}
          <a className="font-bold text-rose-600 hover:underline" href="https://developers.pinterest.com/apps/" target="_blank" rel="noreferrer">developers.pinterest.com/apps <ExternalLink size={12} className="inline" /></a>{" "}
          (Pinterest <b>Business</b> account → My apps → Connect app → submit for Trial access; a public privacy-policy URL is required).
          Then paste the App ID + App Secret here. The secret is encrypted on this server and never shown again — leave the field blank to keep a saved one.
          Hosted deployments may instead set `PINTEREST_APP_ID`/`PINTEREST_APP_SECRET` env vars.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="pp-mode">Mode</label>
            <select id="pp-mode" className="select" value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="">Auto (server default{config.envHasAppId ? "" : ""})</option>
              <option value="mock">Demo (mock) — sample data</option>
              <option value="sandbox">Sandbox — Pinterest test environment</option>
              <option value="live">Live — publish for real</option>
            </select>
            <p className="hint">{MODE_HELP[mode] || MODE_HELP[effectiveMode]}</p>
          </div>
          <div>
            <label className="label" htmlFor="pp-redirect">Redirect URI (must match your app exactly)</label>
            <input id="pp-redirect" className="input font-mono text-xs" value={redirectUri} onChange={(e) => setRedirectUri(e.target.value)} placeholder="https://your-domain.com/api/pinterest/callback" />
            <p className="hint">Register this exact URL in your Pinterest app (My apps → Manage → Redirect URIs). For local testing use http://localhost:3000/api/pinterest/callback.</p>
          </div>
          <div>
            <label className="label" htmlFor="pp-appid">App ID (Client ID)</label>
            <input id="pp-appid" className="input font-mono" value={appId} onChange={(e) => setAppId(e.target.value)} placeholder="e.g. 1234567890123" />
            {config.envHasAppId && <p className="hint">Also present via server environment.</p>}
          </div>
          <div>
            <label className="label" htmlFor="pp-secret">App Secret {config.hasSecret && <span className="kbd-note">· saved ✓ leave blank to keep</span>}</label>
            <input id="pp-secret" type="password" autoComplete="new-password" className="input font-mono" value={appSecret} onChange={(e) => setAppSecret(e.target.value)} placeholder={config.hasSecret ? "•••••••• (saved)" : "Paste secret from Pinterest app page"} />
            <p className="hint flex items-center gap-1"><ShieldCheck size={12} /> Encrypted at rest (AES-256-GCM). Never paste secrets into chat — only here or in your host’s env settings.{config.envHasSecret ? " Also present via environment." : ""}</p>
          </div>
        </div>
        <p className="hint mt-3">Requested scopes: <span className="font-mono">{status.scopes.join(", ")}</span></p>
        <button type="submit" disabled={busy} className="btn btn-dark btn-sm mt-3">
          {busy ? <Loader2 size={14} className="animate-spin" /> : null} Save Pinterest API settings
        </button>
      </form>

      <section className="card p-5 sm:p-6">
        <h2 className="font-extrabold">2 · Connect your Pinterest account</h2>
        {connections.map((c) => (
          <div key={c.id} className="mt-3 rounded-xl border border-[#ede4d8] bg-[#fffdf9] p-4">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-extrabold">@{c.username}</p>
              <span className="chip" style={{ fontSize: ".7rem" }}>{c.mode}{c.mode === "mock" ? " demo" : ""}</span>
              <span className={`st ${c.status === "connected" ? "st-published" : "st-rejected"}`}>{c.status}</span>
              <span className="ml-auto flex gap-2">
                <ActionButton className="btn btn-ghost btn-sm" run={() => testPinterestConnectionAction(c.id)}>Test connection &amp; sync boards</ActionButton>
                <ActionButton className="btn btn-danger btn-sm" confirmText={`Disconnect @${c.username}?`} run={() => disconnectAction(c.id)}>Disconnect</ActionButton>
              </span>
            </div>
            <p className="hint mt-1">{c.displayName} · token expires {fmtDate(c.accessExpiresAt)} · last refreshed {timeAgo(c.lastRefreshedAt)}</p>
          </div>
        ))}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {isMock ? (
            <ActionButton className="btn btn-primary" run={() => connectMockAction()}>Connect demo account (mock)</ActionButton>
          ) : status.ready ? (
            <a href="/api/pinterest/connect" className="btn btn-primary"><PlugZap size={16} /> Connect with Pinterest (OAuth approval)</a>
          ) : (
            <span className="btn btn-ghost" aria-disabled="true">Connect unavailable — missing {status.missing.join(", ")}</span>
          )}
          <span className="hint" style={{ marginTop: 0 }}>
            {isMock ? "Demo connect is instant and local. For your real account: pick Sandbox/Live above → Save → Connect → approve on Pinterest." : "You’ll approve the requested scopes on Pinterest, then land back here with your real boards synced."}
          </span>
        </div>
        <p className="hint mt-2">Never enter your Pinterest password here — Pinterest’s official OAuth page handles login. Trial access pins are visible only to you; public publishing needs Standard access (demo-video approval in the developer portal).</p>
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="font-extrabold">3 · Publish directly (after connecting)</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-stone-600">
          <li>Create a starter pin (or use Generate / Affiliate / Automation rules).</li>
          <li>Open it, check title/description/image/board, click <b>Approve</b>.</li>
          <li>Click <b>Publish now</b> (or <b>Tomorrow 9:00 AM</b> to schedule) — the worker posts it via the Pinterest API; or use the pin page's <b>Copy &amp; Paste pack</b> to post manually for free while your app is in review.</li>
        </ol>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-primary" disabled={creating} onClick={createStarterPin}>
            {creating ? <Loader2 size={16} className="animate-spin" /> : <Rocket size={16} />} Create my first pin (draft)
          </button>
          <a href="/generate" className="btn btn-ghost">Open Generate studio</a>
          <a href="/pins" className="btn btn-ghost">Open review queue</a>
        </div>
        <p className="hint mt-2">Manual approval is always required first — even for the starter pin — so nothing posts to your real account by accident.</p>
      </section>

      <section>
        <h2 className="mb-3 font-extrabold">Boards {isMock ? <span className="kbd-note">(demo samples — your real boards appear here after connecting)</span> : <span className="kbd-note">(from your connected account)</span>}</h2>
        {boards.length === 0 ? (
          <div className="card p-8 text-center text-sm text-stone-500">No boards yet. Connect your account, then Test connection to sync them.</div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {boards.map((b) => {
              const conn = connections.find((c) => c.id === b.connectionId);
              return (
                <div key={b.id} className="card p-4">
                  <p className="font-bold leading-tight">{b.name}</p>
                  <p className="mt-0.5 text-xs text-stone-500">{b.description || "No description"}</p>
                  <p className="mt-2 text-[11px] text-stone-400">{conn ? `@${conn.username} · ${conn.mode}` : ""} · {b.privacy} · {b.pinCount ?? "—"} pins · synced {timeAgo(b.lastSyncedAt)}</p>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
