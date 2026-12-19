import { PlugZap } from "lucide-react";
import { PinterestPanel } from "@/components/PinterestPanel";
import { getClientConfig, getPinterestStatus } from "@/lib/pinterest";
import { getDb } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function PinterestApiPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; connected?: string }>;
}) {
  const db = getDb();
  const params = await searchParams;
  const cfg = getClientConfig(db.pinterestAppConfig);
  const status = getPinterestStatus(db.pinterestAppConfig);
  const realConn = db.connections.find((c) => c.mode !== "mock" && c.status === "connected") || null;
  const anyConn = db.connections.find((c) => c.status === "connected") || db.connections[0] || null;
  const connBoards = realConn ? db.boards.filter((b) => b.connectionId === realConn.id) : [];
  const isMock = cfg.mode === "mock";

  const checklist = [
    {
      label: "Real mode selected",
      done: !isMock,
      detail: isMock ? "Demo mode — switch to Sandbox (testing) or Live (real publishing) below" : `${cfg.mode} mode selected`,
    },
    {
      label: "App ID saved",
      done: Boolean(cfg.appId),
      detail: cfg.appId ? cfg.appId : "not set — paste it from your Pinterest developer app",
    },
    {
      label: "App Secret saved (encrypted)",
      done: Boolean(cfg.appSecret),
      detail: cfg.appSecret ? "saved on this server, never shown again" : "not set",
    },
    {
      label: "Redirect URI set",
      done: Boolean(cfg.redirectUri),
      detail: cfg.redirectUri,
    },
    {
      label: "Pinterest account connected",
      done: Boolean(realConn),
      detail: realConn ? `@${realConn.username} (${realConn.mode})` : isMock && anyConn ? `only demo account @${anyConn.username} — connect yours for real data` : "not connected yet",
    },
    {
      label: "Boards synced from your account",
      done: isMock ? true : connBoards.length > 0,
      detail: isMock ? `${db.boards.length} demo/sample boards (not your real boards)` : `${connBoards.length} board(s) from your account`,
    },
    {
      label: "Ready to publish",
      done: isMock ? true : Boolean(realConn && connBoards.length > 0),
      detail: isMock
        ? "Demo publishing works now with simulated results"
        : realConn && connBoards.length > 0
          ? "Approve a pin and Publish now — it posts to your real board"
          : "Connect + sync boards first (Live public pins also need Standard access approval)",
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-3xl font-extrabold tracking-tight"><PlugZap className="text-rose-600" /> Pinterest API</h1>
        <p className="mt-1 max-w-3xl text-sm text-stone-500">
          Connect <b>your own</b> Pinterest Business account with the official OAuth 2.0 flow, sync your real boards,
          and publish approved pins directly from PinPilot — no passwords stored, no unofficial methods.
        </p>
      </div>
      <PinterestPanel
        config={{
          effectiveMode: cfg.mode,
          savedMode: db.pinterestAppConfig.mode || "",
          appId: cfg.appId,
          hasSecret: Boolean(cfg.appSecret),
          redirectUri: cfg.redirectUri,
          envHasAppId: Boolean(process.env.PINTEREST_APP_ID),
          envHasSecret: Boolean(process.env.PINTEREST_APP_SECRET),
        }}
        status={{ ready: status.ready, missing: status.missing, scopes: status.scopes }}
        connections={db.connections}
        boards={db.boards}
        checklist={checklist}
        flash={params.error || null}
        justConnected={Boolean(params.connected)}
      />
    </div>
  );
}
