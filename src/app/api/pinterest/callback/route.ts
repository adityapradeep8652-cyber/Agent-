import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  connectionFromToken,
  exchangeCode,
  fetchUserAccount,
  getClientConfig,
  getPinterestStatus,
  listBoards,
} from "@/lib/pinterest";
import { encryptSecret } from "@/lib/crypto";
import { audit, getDb, ownerId, saveDb } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * OAuth callback: verifies `state`, exchanges the code for tokens
 * (HTTP Basic auth with App ID/Secret), stores them encrypted,
 * then syncs the account's boards.
 */
export async function GET(req: Request) {
  const base = process.env.APP_BASE_URL || new URL(req.url).origin;
  const url = new URL(req.url);
  const fail = (msg: string) =>
    NextResponse.redirect(new URL(`/pinterest?error=${encodeURIComponent(msg)}`, base));

  const providerError = url.searchParams.get("error");
  if (providerError) return fail(`Pinterest authorization failed: ${providerError}`);

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookieStore = await cookies();
  const expectedState = cookieStore.get("pinpilot_oauth_state")?.value;
  cookieStore.delete("pinpilot_oauth_state");
  if (!code) return fail("No authorization code returned by Pinterest.");
  if (!state || !expectedState || state !== expectedState) {
    return fail("OAuth state mismatch — please start the connection again.");
  }

  const db = getDb();
  const cfg = getClientConfig(db.pinterestAppConfig);
  const mode = cfg.mode;
  if (mode === "mock") return fail("Demo mode is on. Choose Sandbox or Live in the Pinterest API section first.");
  const status = getPinterestStatus(db.pinterestAppConfig);
  if (!status.ready) return fail(`Missing Pinterest configuration: ${status.missing.join(", ")}`);

  try {
    const tok = await exchangeCode(mode, code, cfg);
    // Temporary connection view so fetchUserAccount can call /user_account.
    const probe = connectionFromToken(mode, tok, { id: "probe", username: "probe" }, ownerId());
    probe.accessTokenEnc = encryptSecret(tok.access_token);
    const account = await fetchUserAccount(db, probe);
    const conn = connectionFromToken(mode, tok, account, ownerId());

    const existingIdx = db.connections.findIndex(
      (c) => c.mode === mode && c.pinterestUserId === conn.pinterestUserId
    );
    if (existingIdx >= 0) {
      db.connections[existingIdx] = { ...conn, id: db.connections[existingIdx].id, createdAt: db.connections[existingIdx].createdAt };
    } else {
      db.connections.push(conn);
    }
    const saved = existingIdx >= 0 ? db.connections[existingIdx] : conn;
    audit(db, "pinterest.connected", "connection", saved.id, { mode, username: saved.username });

    // Initial board sync.
    try {
      const boards = await listBoards(db, saved);
      for (const b of boards) {
        const found = db.boards.find((x) => x.connectionId === saved.id && x.pinterestBoardId === b.pinterestBoardId);
        if (found) Object.assign(found, b);
        else db.boards.push({ id: `board-${crypto.randomUUID().slice(0, 10)}`, connectionId: saved.id, ...b });
      }
    } catch {
      // Connection still succeeds; boards can be synced from the Boards page.
    }
    saveDb(db);
    return NextResponse.redirect(new URL("/pinterest?connected=1", base));
  } catch (e) {
    return fail(e instanceof Error ? e.message.slice(0, 300) : "OAuth exchange failed.");
  }
}
