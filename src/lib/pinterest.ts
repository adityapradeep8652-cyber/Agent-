import { randomUUID } from "crypto";
import { existsSync, readFileSync } from "fs";
import path from "path";
import { decryptSecret, encryptSecret } from "./crypto";
import { audit, generatedDir } from "./store";
import type { Board, BoardPrivacy, Db, Pin, PinterestConnection, PinterestMode } from "./types";

/**
 * Pinterest API v5 client.
 *
 * Modes (PINTEREST_MODE):
 *  - mock:    fully local simulation (boards, publishing, analytics). Default.
 *  - sandbox: https://api-sandbox.pinterest.com/v5 — needs a Trial developer app.
 *  - live:    https://api.pinterest.com/v5 — needs Standard access.
 *
 * In sandbox/live this performs the real OAuth 2.0 Authorization Code flow,
 * real token refresh, and real POST /v5/pins calls. It has NOT been exercised
 * against a live Pinterest account (no credentials exist in this repo) — the
 * code paths mirror Pinterest's published API reference and fail loudly with
 * the provider's own error body when credentials/scopes are wrong.
 */

export const REQUIRED_SCOPES = [
  "user_accounts:read",
  "boards:read",
  "boards:write",
  "pins:read",
  "pins:write",
];

export function pinterestMode(): PinterestMode {
  const m = (process.env.PINTEREST_MODE || "mock").toLowerCase();
  return m === "sandbox" || m === "live" ? m : "mock";
}

export function apiBase(mode: PinterestMode): string {
  return mode === "sandbox" ? "https://api-sandbox.pinterest.com/v5" : "https://api.pinterest.com/v5";
}

export interface PinterestClientConfig {
  mode: PinterestMode;
  appId: string;
  appSecret: string;
  redirectUri: string;
  scopes: string[];
}

const DEFAULT_REDIRECT = "http://localhost:3000/api/pinterest/callback";

/**
 * Effective Pinterest configuration: values saved in the app (Pinterest API
 * page, secret encrypted at rest) override environment variables, which
 * remain a valid server-side fallback for hosted deployments.
 */
export function getClientConfig(stored?: Db["pinterestAppConfig"] | null): PinterestClientConfig {
  let secret = process.env.PINTEREST_APP_SECRET || "";
  if (stored?.appSecretEnc) {
    try { secret = decryptSecret(stored.appSecretEnc); } catch { /* keep env secret */ }
  }
  const fromEnv = (process.env.PINTEREST_SCOPES || "")
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const appId = stored?.appId?.trim() || process.env.PINTEREST_APP_ID || "";
  const envMode = process.env.PINTEREST_MODE;
  // Demo-off rule: once real developer credentials exist, Auto never falls
  // back to mock — it uses Sandbox (safe real OAuth/API testing). Explicit
  // Sandbox/Live choices (saved mode or env) are always honoured; explicit
  // Mock stays mock only when the owner deliberately picks Demo.
  const mode: PinterestMode =
    stored?.mode === "sandbox" || stored?.mode === "live" || stored?.mode === "mock"
      ? stored.mode
      : envMode === "sandbox" || envMode === "live"
        ? envMode
        : appId
          ? "sandbox"
          : "mock";
  return {
    mode,
    appId,
    appSecret: secret,
    redirectUri: stored?.redirectUri?.trim() || process.env.PINTEREST_REDIRECT_URI || DEFAULT_REDIRECT,
    scopes: stored?.scopes?.length ? [...stored.scopes] : fromEnv.length ? fromEnv : [...REQUIRED_SCOPES],
  };
}

export function requestedScopes(stored?: Db["pinterestAppConfig"] | null): string[] {
  return getClientConfig(stored).scopes;
}

export function getPinterestStatus(stored?: Db["pinterestAppConfig"] | null) {
  const cfg = getClientConfig(stored);
  const missing: string[] = [];
  if (cfg.mode !== "mock") {
    if (!cfg.appId) missing.push("PINTEREST_APP_ID");
    if (!cfg.appSecret) missing.push("PINTEREST_APP_SECRET");
    if (!cfg.redirectUri) missing.push("PINTEREST_REDIRECT_URI");
  }
  return {
    mode: cfg.mode,
    ready: missing.length === 0,
    missing,
    scopes: cfg.scopes,
    hasAppId: Boolean(cfg.appId),
    hasSecret: Boolean(cfg.appSecret),
    hasRedirectUri: Boolean(cfg.redirectUri),
    hasBaseUrl: Boolean(process.env.APP_BASE_URL),
    redirectUri: cfg.redirectUri,
  };
}

export class PinterestError extends Error {
  status: number;
  code: string;
  retryable: boolean;
  constructor(status: number, code: string, message: string, retryable?: boolean) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryable = retryable ?? (status === 429 || status >= 500 || status === 0);
  }
}

export function buildAuthorizationUrl(state: string, cfg: PinterestClientConfig = getClientConfig()): string {
  const params = new URLSearchParams({
    client_id: cfg.appId || "",
    redirect_uri: cfg.redirectUri || DEFAULT_REDIRECT,
    response_type: "code",
    scope: cfg.scopes.join(","),
    state,
  });
  return `https://www.pinterest.com/oauth/?${params.toString()}`;
}

interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
}

async function tokenRequest(mode: PinterestMode, body: URLSearchParams, cfg: PinterestClientConfig = getClientConfig()): Promise<TokenResponse> {
  const res = await fetch(`${apiBase(mode)}/oauth/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${cfg.appId}:${cfg.appSecret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
    signal: AbortSignal.timeout(30000),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new PinterestError(
      res.status,
      String(json.code || "TOKEN_ERROR"),
      `Token request failed (${res.status}): ${String(json.message || JSON.stringify(json))}`,
      res.status >= 500
    );
  }
  return json as unknown as TokenResponse;
}

export async function exchangeCode(mode: PinterestMode, code: string, cfg: PinterestClientConfig = getClientConfig()): Promise<TokenResponse> {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: cfg.redirectUri || DEFAULT_REDIRECT,
  });
  return tokenRequest(mode, body, cfg);
}

export async function refreshTokens(mode: PinterestMode, refreshToken: string, cfg: PinterestClientConfig = getClientConfig()): Promise<TokenResponse> {
  const body = new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken });
  return tokenRequest(mode, body, cfg);
}

function applyTokenResponse(conn: PinterestConnection, tok: TokenResponse): void {
  const now = Date.now();
  conn.accessTokenEnc = encryptSecret(tok.access_token);
  if (tok.refresh_token) conn.refreshTokenEnc = encryptSecret(tok.refresh_token);
  conn.accessExpiresAt = new Date(now + (tok.expires_in || 2592000) * 1000).toISOString();
  // Continuous refresh tokens last ~60 days and renew on each refresh.
  conn.refreshExpiresAt = new Date(now + 60 * 24 * 3600 * 1000).toISOString();
  if (tok.scope) conn.scopes = tok.scope.split(/[\s,]+/).filter(Boolean);
  conn.lastRefreshedAt = new Date(now).toISOString();
  conn.status = "connected";
  conn.updatedAt = new Date(now).toISOString();
}

/** Refreshes the access token if it expires within `withinDays`. Mutates conn. */
export async function ensureFreshToken(db: Db, conn: PinterestConnection, withinDays = 5): Promise<string> {
  if (conn.mode === "mock") return decryptSecret(conn.accessTokenEnc);
  const expiresInMs = new Date(conn.accessExpiresAt).getTime() - Date.now();
  if (expiresInMs > withinDays * 24 * 3600 * 1000) return decryptSecret(conn.accessTokenEnc);
  const tok = await refreshTokens(conn.mode, decryptSecret(conn.refreshTokenEnc), getClientConfig(db.pinterestAppConfig));
  applyTokenResponse(conn, tok);
  audit(db, "pinterest.token_refreshed", "connection", conn.id, { mode: conn.mode });
  return decryptSecret(conn.accessTokenEnc);
}

async function apiFetch(db: Db, conn: PinterestConnection, pathName: string, init: RequestInit = {}): Promise<Record<string, unknown>> {
  const token = await ensureFreshToken(db, conn);
  let res: Response;
  try {
    res = await fetch(`${apiBase(conn.mode)}${pathName}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...(init.headers || {}),
      },
      signal: AbortSignal.timeout(30000),
    });
  } catch (e) {
    throw new PinterestError(0, "NETWORK_ERROR", e instanceof Error ? e.message : "Network error calling Pinterest", true);
  }
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const providerMsg =
      (json as { message?: string }).message ||
      (json as { error?: { message?: string } }).error?.message ||
      JSON.stringify(json);
    throw new PinterestError(res.status, String(json.code || "PINTEREST_ERROR"), `${res.status} · ${providerMsg}`, undefined);
  }
  return json;
}

function mockDelay(ms = 500): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export async function fetchUserAccount(db: Db, conn: PinterestConnection) {
  if (conn.mode === "mock") {
    await mockDelay(200);
    return { id: conn.pinterestUserId, username: conn.username, account_type: "BUSINESS", profile_image: conn.profileImageUrl };
  }
  return apiFetch(db, conn, "/user_account");
}

export async function listBoards(db: Db, conn: PinterestConnection): Promise<Omit<Board, "id" | "connectionId">[]> {
  if (conn.mode === "mock") {
    await mockDelay(250);
    return db.boards
      .filter((b) => b.connectionId === conn.id)
      .map(({ pinterestBoardId, name, description, privacy, pinCount }) => ({
        pinterestBoardId, name, description, privacy, pinCount, lastSyncedAt: new Date().toISOString(),
      }));
  }
  const items: Omit<Board, "id" | "connectionId">[] = [];
  let bookmark: string | null = null;
  for (let page = 0; page < 20; page++) {
    const qs = new URLSearchParams({ page_size: "50" });
    if (bookmark) qs.set("bookmark", bookmark);
    const json = await apiFetch(db, conn, `/boards?${qs.toString()}`);
    const list = (json.items as Array<Record<string, unknown>>) || [];
    for (const b of list) {
      items.push({
        pinterestBoardId: String(b.id || ""),
        name: String(b.name || "Untitled board"),
        description: String(b.description || ""),
        privacy: (String(b.privacy || "PUBLIC").toUpperCase() as BoardPrivacy),
        pinCount: typeof b.pin_count === "number" ? b.pin_count : null,
        lastSyncedAt: new Date().toISOString(),
      });
    }
    bookmark = (json.bookmark as string) || null;
    if (!bookmark || list.length === 0) break;
  }
  return items;
}

export async function createBoard(
  db: Db, conn: PinterestConnection, input: { name: string; description: string; privacy: Board["privacy"] }
): Promise<Omit<Board, "id" | "connectionId">> {
  if (conn.mode === "mock") {
    await mockDelay(300);
    return {
      pinterestBoardId: `mock-board-${randomUUID().slice(0, 8)}`,
      name: input.name, description: input.description, privacy: input.privacy, pinCount: 0,
      lastSyncedAt: new Date().toISOString(),
    };
  }
  const json = await apiFetch(db, conn, "/boards", {
    method: "POST",
    body: JSON.stringify({ name: input.name, description: input.description, privacy: input.privacy }),
  });
  return {
    pinterestBoardId: String(json.id || ""),
    name: String(json.name || input.name),
    description: String(json.description || input.description),
    privacy: (String(json.privacy || input.privacy).toUpperCase() as BoardPrivacy),
    pinCount: null,
    lastSyncedAt: new Date().toISOString(),
  };
}

export interface CreatePinResult {
  pinterestPinId: string;
  pinterestPinUrl: string;
  requestSnapshot: Record<string, unknown>;
}

function localAssetPath(url: string): string | null {
  if (!url.startsWith("/generated/")) return null;
  const full = path.join(generatedDir(), path.basename(url));
  return existsSync(full) ? full : null;
}

/** Builds the POST /v5/pins payload. Pinterest has no `keywords` field — keywords are internal planning data. */
export function buildPinPayload(db: Db, pin: Pin, board: Board) {
  const asset = db.imageAssets.find((a) => a.id === pin.imageAssetId) || null;
  const imageUrl = pin.imageUrl || asset?.url || "";
  const mediaSource: Record<string, unknown> = {};

  if (/^https?:\/\//i.test(imageUrl)) {
    mediaSource.source_type = "image_url";
    mediaSource.url = imageUrl;
  } else if (asset && (asset.mime === "image/png" || asset.mime === "image/jpeg")) {
    const file = localAssetPath(imageUrl);
    if (!file) throw new PinterestError(400, "IMAGE_NOT_FOUND", "Local image file not found for base64 upload.", false);
    mediaSource.source_type = "image_base64";
    mediaSource.content_type = asset.mime;
    mediaSource.data = readFileSync(file).toString("base64");
  } else if (asset?.mime === "image/svg+xml") {
    throw new PinterestError(
      400, "IMAGE_FORMAT_UNSUPPORTED",
      "This pin uses a local mock SVG image, which Pinterest cannot ingest. Switch AI_PROVIDER=openai to generate PNG pin images, or upload a PNG/JPEG image.",
      false
    );
  } else {
    throw new PinterestError(400, "IMAGE_MISSING", "Pin has no usable image. Generate or upload an image first.", false);
  }

  const payload: Record<string, unknown> = {
    board_id: board.pinterestBoardId,
    title: pin.title.slice(0, 100),
    description: pin.description.slice(0, 800),
    alt_text: (pin.altText || "").slice(0, 500),
    media_source: mediaSource,
  };
  if (pin.linkUrl) {
    // Landing-page links are stored relative (/p/<slug>) so they stay valid
    // across domains; Pinterest needs an absolute URL at publish time.
    payload.link = pin.linkUrl.startsWith("/")
      ? `${(process.env.APP_BASE_URL || "http://localhost:3000").replace(/\/$/, "")}${pin.linkUrl}`
      : pin.linkUrl;
  }
  const disclosure = process.env.PINTEREST_AI_DISCLOSURE;
  if (disclosure) payload.ai_disclosures = [disclosure];
  return payload;
}

export async function createPin(db: Db, conn: PinterestConnection, pin: Pin): Promise<CreatePinResult> {
  const board = db.boards.find((b) => b.id === pin.boardId);
  if (!board) {
    throw new PinterestError(400, "BOARD_NOT_FOUND", "Target board not found locally. Choose a synced board.", false);
  }
  if (pin.title.length > 100 || pin.description.length > 800 || (pin.altText || "").length > 500) {
    throw new PinterestError(400, "VALIDATION", "Pin exceeds Pinterest limits (title ≤100, description ≤800, alt text ≤500).", false);
  }

  if (conn.mode === "mock") {
    await mockDelay(600);
    const id = `mockpin-${randomUUID().slice(0, 10)}`;
    return {
      pinterestPinId: id,
      pinterestPinUrl: `https://www.pinterest.com/pin/${id}/`,
      requestSnapshot: { board: board.name, board_id: board.pinterestBoardId, media_source: pin.imageUrl?.endsWith(".svg") ? "image (mock svg)" : "image_url", mode: "mock" },
    };
  }

  // Live/sandbox: a deleted Pinterest-side board surfaces as this 404.
  const payload = buildPinPayload(db, pin, board);
  const json = await apiFetch(db, conn, "/pins", { method: "POST", body: JSON.stringify(payload) });
  const pinId = String(json.id || "");
  if (!pinId) throw new PinterestError(502, "BAD_RESPONSE", "Pinterest did not return a pin id.", true);
  return {
    pinterestPinId: pinId,
    pinterestPinUrl: `https://www.pinterest.com/pin/${pinId}/`,
    requestSnapshot: {
      board: board.name, board_id: board.pinterestBoardId,
      media_source: (payload.media_source as Record<string, unknown>)?.source_type,
      title: pin.title,
    },
  };
}

export interface PinAnalyticsResult {
  impressions: number;
  saves: number;
  outboundClicks: number;
  raw: Record<string, unknown>;
}

function pickMetric(obj: Record<string, unknown>, needles: string[]): number {
  for (const [k, v] of Object.entries(obj)) {
    const lk = k.toLowerCase();
    if (typeof v === "number" && needles.some((n) => lk.includes(n))) return v;
  }
  return 0;
}

export async function fetchPinAnalytics(db: Db, conn: PinterestConnection, pin: Pin): Promise<PinAnalyticsResult> {
  if (conn.mode === "mock" || !pin.pinterestPinId) {
    await mockDelay(150);
    const days = pin.publishedAt ? Math.max(0, (Date.now() - new Date(pin.publishedAt).getTime()) / 86400000) : 0;
    const growth = 1 + days * 0.35;
    const base = pin.metrics.impressions || 1000;
    return {
      impressions: Math.round(base * (0.6 + growth * 0.4)),
      saves: Math.max(pin.metrics.saves, Math.round(base * 0.06 * growth)),
      outboundClicks: Math.max(pin.metrics.outboundClicks, Math.round(base * 0.025 * growth)),
      raw: { mock: true, days_live: Math.round(days) },
    };
  }
  const end = new Date();
  const start = new Date(Date.now() - 30 * 86400000);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const json = await apiFetch(db, conn, `/pins/${pin.pinterestPinId}/analytics?start_date=${fmt(start)}&end_date=${fmt(end)}`);
  const daily = (json.daily_metrics as Array<Record<string, unknown>>) || [];
  const all = (json.all as Record<string, unknown>) || {};
  const sum = (needles: string[]) =>
    daily.reduce((acc, row) => acc + pickMetric(row, needles), 0) || pickMetric(all, needles) || pickMetric(json, needles);
  return {
    impressions: sum(["impression"]),
    saves: sum(["save", "pin_click"]),
    outboundClicks: sum(["outbound"]),
    raw: json,
  };
}

/** Registers a freshly-authorized account (used by the OAuth callback). */
export function connectionFromToken(
  mode: PinterestMode,
  tok: TokenResponse,
  account: Record<string, unknown>,
  userId: string
): PinterestConnection {
  const now = new Date();
  return {
    id: `conn-${randomUUID().slice(0, 12)}`,
    userId,
    mode,
    pinterestUserId: String(account.id || account.username || "unknown"),
    username: String(account.username || "unknown"),
    displayName: String(account.business_name || account.username || "Pinterest account"),
    profileImageUrl: typeof account.profile_image === "string" ? account.profile_image : null,
    scopes: tok.scope ? tok.scope.split(/[\s,]+/).filter(Boolean) : [...REQUIRED_SCOPES],
    accessTokenEnc: encryptSecret(tok.access_token),
    refreshTokenEnc: encryptSecret(tok.refresh_token || ""),
    accessExpiresAt: new Date(now.getTime() + (tok.expires_in || 2592000) * 1000).toISOString(),
    refreshExpiresAt: new Date(now.getTime() + 60 * 24 * 3600 * 1000).toISOString(),
    status: "connected",
    lastRefreshedAt: now.toISOString(),
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
}
