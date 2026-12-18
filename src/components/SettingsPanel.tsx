"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bot, CheckCircle2, KeyRound, ShieldAlert, TriangleAlert, Unlink } from "lucide-react";
import { connectMockAction, disconnectAction, resetDemoAction, runTickNowAction } from "@/lib/actions";
import { ActionButton } from "@/components/ActionButton";
import { fmtDate, timeAgo } from "@/lib/format";
import type { AutomationSettings, PinterestConnection } from "@/lib/types";

export interface PinterestStatusView {
  mode: string;
  ready: boolean;
  missing: string[];
  scopes: string[];
  hasAppId: boolean;
  hasSecret: boolean;
  hasRedirectUri: boolean;
  hasBaseUrl: boolean;
  redirectUri: string;
}

export interface AiStatusView {
  provider: string;
  hasApiKey: boolean;
  textModel: string;
  imageModel: string;
}

function Row({ label, ok, note }: { label: string; ok: boolean; note: string }) {
  return (
    <div className="flex items-start gap-2.5 py-2">
      {ok ? <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-emerald-600" /> : <TriangleAlert size={17} className="mt-0.5 shrink-0 text-amber-600" />}
      <div>
        <p className="text-sm font-bold leading-tight">{label}</p>
        <p className="text-xs text-stone-500">{note}</p>
      </div>
    </div>
  );
}

export function SettingsPanel({
  connections, pinterest, ai, strongEncryption, authEnabled, settings, flash,
}: {
  connections: PinterestConnection[];
  pinterest: PinterestStatusView;
  ai: AiStatusView;
  strongEncryption: boolean;
  authEnabled: boolean;
  settings: AutomationSettings;
  flash?: string | null;
}) {
  const router = useRouter();
  const [tickMsg, setTickMsg] = useState<string | null>(null);
  const isMock = pinterest.mode === "mock";

  return (
    <div className="space-y-6">
      {flash && <p className="flash flash-err" role="alert">{flash}</p>}

      <section className="card p-5 sm:p-6">
        <h2 className="flex items-center gap-2 font-extrabold"><KeyRound size={18} className="text-rose-600" /> Pinterest connection</h2>
        <p className="mt-1 text-sm text-stone-500">
          Official Pinterest API v5 via OAuth 2.0. Current mode: <b>{pinterest.mode}</b>
          {isMock ? " — boards, publishing and analytics are simulated locally so the whole platform works with zero credentials." : ""}
        </p>

        <div className="mt-4 space-y-3">
          {connections.map((c) => (
            <div key={c.id} className="rounded-xl border border-[#ede4d8] bg-[#fffdf9] p-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-extrabold">@{c.username}</p>
                <span className="chip" style={{ fontSize: ".7rem" }}>{c.mode}</span>
                <span className={`st ${c.status === "connected" ? "st-published" : c.status === "revoked" ? "st-rejected" : "st-pending_review"}`}>{c.status}</span>
                <span className="ml-auto">
                  <ActionButton className="btn btn-danger btn-sm" confirmText={`Disconnect @${c.username}? Scheduled pins on this account will stop until you reconnect.`} run={() => disconnectAction(c.id)}>
                    <Unlink size={14} /> Disconnect
                  </ActionButton>
                </span>
              </div>
              <p className="mt-1 text-sm text-stone-500">{c.displayName}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {c.scopes.map((s) => <span key={s} className="chip font-mono" style={{ fontSize: ".68rem" }}>{s}</span>)}
              </div>
              <p className="hint mt-2">
                Access token expires {fmtDate(c.accessExpiresAt)} · Refresh token expires {fmtDate(c.refreshExpiresAt)} · Last refreshed {timeAgo(c.lastRefreshedAt)} · Tokens are stored AES-256-GCM encrypted.
              </p>
            </div>
          ))}
          {connections.length === 0 && <p className="text-sm text-stone-500">No connections yet.</p>}
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {isMock ? (
            <ActionButton className="btn btn-primary" run={() => connectMockAction()}>
              Connect demo account (mock)
            </ActionButton>
          ) : (
            pinterest.ready ? (
              <a href="/api/pinterest/connect" className="btn btn-primary">Connect with Pinterest (OAuth 2.0)</a>
            ) : (
              <span className="btn btn-ghost" aria-disabled="true" title="Fill the missing configuration first">OAuth unavailable — configuration incomplete</span>
            )
          )}
          <button
            type="button" className="btn btn-dark"
            onClick={async () => {
              setTickMsg("Running worker tick…");
              const r = await runTickNowAction();
              setTickMsg(r.message);
              router.refresh();
            }}
          >
            Run worker tick now
          </button>
        </div>
        {tickMsg && <p className="hint mt-2 font-semibold text-stone-700">{tickMsg}</p>}
        <p className="hint">Last automatic tick: {timeAgo(settings.lastTickAt)}{settings.lastTickSummary ? ` — ${settings.lastTickSummary}` : ""}</p>

        <div className="divider mt-6 pt-4">
          <h3 className="font-bold">Credential checklist ({pinterest.mode})</h3>
          {isMock ? (
            <p className="mt-1 text-sm text-stone-500">
              Mock mode needs no credentials. To go live: register a developer app under a Pinterest <b>Business</b> account,
              get Trial access, then Standard access (demo-video review), and set the variables below.
            </p>
          ) : (
            <div className="mt-1 divide-y divide-[#f3ede3]">
              <Row label="PINTEREST_APP_ID" ok={pinterest.hasAppId} note="From developers.pinterest.com → My apps. There is no standalone API key." />
              <Row label="PINTEREST_APP_SECRET" ok={pinterest.hasSecret} note="Server-side only. Used as HTTP Basic auth when exchanging/refreshing tokens." />
              <Row label="PINTEREST_REDIRECT_URI" ok={pinterest.hasRedirectUri} note={`Registered: ${pinterest.redirectUri} — must match the app profile exactly.`} />
              <Row label="APP_BASE_URL (public image URLs)" ok={pinterest.hasBaseUrl} note="Pinterest must be able to fetch pin images (PNG/JPEG uploads are sent as base64 instead)." />
              <Row label="Access tier" ok={pinterest.mode === "live"} note={pinterest.mode === "sandbox" ? "Sandbox host — pins are test entities, never public. Standard access is required for live publishing." : "Live host selected. Trial access pins are visible only to their creator until Standard approval."} />
            </div>
          )}
          <p className="hint mt-2">Scopes requested: <span className="font-mono">{pinterest.scopes.join(", ")}</span></p>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="flex items-center gap-2 font-extrabold"><Bot size={18} className="text-rose-600" /> AI provider</h2>
          <div className="mt-2">
            <Row label={`Text + image: ${ai.provider}`} ok={ai.provider !== "openai" || ai.hasApiKey}
              note={ai.provider === "openai"
                ? ai.hasApiKey ? `Text model ${ai.textModel} · Image model ${ai.imageModel}. Mock fallback engages on API errors.`
                              : "AI_PROVIDER=openai but OPENAI_API_KEY is missing — generation falls back to mock."
                : "Local templates + locally rendered 1000×1500 SVG pin images. Zero keys, deterministic, works offline."} />
          </div>
        </div>

        <div className="card p-5">
          <h2 className="flex items-center gap-2 font-extrabold"><ShieldAlert size={18} className="text-rose-600" /> Security posture</h2>
          <div className="mt-2">
            <Row label={strongEncryption ? "TOKEN_ENCRYPTION_KEY set" : "Dev encryption key in use"}
              ok={strongEncryption}
              note={strongEncryption ? "Pinterest tokens are encrypted with your configured key." : "Set TOKEN_ENCRYPTION_KEY (32+ chars) before storing real Pinterest tokens."} />
            <Row label={authEnabled ? "App password protection on" : "App password protection off"}
              ok={authEnabled}
              note={authEnabled ? "AUTH_MODE=password — the workspace requires sign-in." : "AUTH_MODE=off (local/single-admin default). Enable password auth before exposing this publicly."} />
            <Row label="Mandatory approval invariant" ok note="API + worker both refuse to publish unapproved or post-approval-edited pins." />
          </div>
        </div>
      </section>

      <section className="card border-red-200 p-5">
        <h2 className="font-extrabold text-red-700">Danger zone</h2>
        <p className="mt-1 text-sm text-stone-500">Reset the workspace to the seeded demo data (pins, boards, connection, rules). Local demo data only.</p>
        <div className="mt-3">
          <ActionButton className="btn btn-danger btn-sm" confirmText="Reset all demo data to the seeded workspace?" run={() => resetDemoAction()}>
            Reset demo data
          </ActionButton>
        </div>
      </section>
    </div>
  );
}
