import { createPinsFromBrief } from "./ai";
import { createPin, ensureFreshToken, fetchPinAnalytics, PinterestError } from "./pinterest";
import { audit, getDb, saveDb, snapshotHash } from "./store";
import type { AutomationRule, Db, Pin } from "./types";

/**
 * Automation engine — the always-on worker logic.
 *
 * Every tick:
 *  1. refreshes Pinterest tokens that are close to expiry (live/sandbox)
 *  2. runs any due automation rules → new pins land in `pending_review`
 *  3. publishes due `scheduled` pins (approved ones only — see invariants)
 *  4. syncs analytics for published pins
 *
 * INVARIANT: a pin is sent to Pinterest only if its status is `scheduled`
 * AND its content hash still matches the hash recorded at human approval.
 * Content edits after approval reset the pin to `pending_review`, so there
 * is no code path that auto-publishes unreviewed or edited content.
 */

let tickRunning = false;

function zonedParts(timezone: string, date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone, hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour") % 24, minute: get("minute"), second: get("second") };
}

function wallToUtc(timezone: string, y: number, mo: number, d: number, h: number, mi: number): Date {
  const intended = Date.UTC(y, mo - 1, d, h, mi);
  let utc = intended;
  for (let i = 0; i < 4; i++) {
    const p = zonedParts(timezone, new Date(utc));
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    const diff = intended - asUtc;
    if (diff === 0) break;
    utc += diff;
  }
  return new Date(utc);
}

/**
 * Next run instant for a wall-clock rule time in the workspace timezone
 * (default Asia/Kolkata). Stored instants are always UTC ISO strings.
 */
export function nextRunForRule(
  rule: Pick<AutomationRule, "frequency" | "runAtTime">,
  from: Date = new Date(),
  timezone: string = "Asia/Kolkata"
): string {
  const [h, m] = rule.runAtTime.split(":").map((n) => Number.parseInt(n, 10) || 0);
  const stepDays = rule.frequency === "weekly" ? 7 : rule.frequency === "every_3_days" ? 3 : 1;
  const today = zonedParts(timezone, from);
  let candidate = wallToUtc(timezone, today.year, today.month, today.day, h, m);
  if (candidate.getTime() <= from.getTime()) {
    const base = new Date(Date.UTC(today.year, today.month - 1, today.day + stepDays));
    candidate = wallToUtc(timezone, base.getUTCFullYear(), base.getUTCMonth() + 1, base.getUTCDate(), h, m);
  }
  return candidate.toISOString();
}

/** Editing approved/scheduled content sends the pin back to review. */
export function invalidateApproval(pin: Pin): void {
  if (pin.status === "approved" || pin.status === "scheduled") {
    pin.status = "pending_review";
    pin.approvedSnapshotHash = null;
    pin.scheduledAt = null;
  }
}

export function isPublishReady(pin: Pin): { ok: boolean; reason?: string } {
  if (pin.status !== "approved" && pin.status !== "scheduled") {
    return { ok: false, reason: "Pin is not approved. Manual approval is required before publishing." };
  }
  if (!pin.approvedSnapshotHash) return { ok: false, reason: "No approval snapshot recorded." };
  if (snapshotHash(pin) !== pin.approvedSnapshotHash) {
    return { ok: false, reason: "Pin content changed after approval. It must be reviewed again." };
  }
  if (!pin.boardId) return { ok: false, reason: "No board selected." };
  if (!pin.imageUrl) return { ok: false, reason: "Pin has no image." };
  return { ok: true };
}

function recordAttempt(db: Db, pin: Pin, fields: Partial<Db["publishAttempts"][number]>): void {
  db.publishAttempts.unshift({
    id: `attempt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    pinId: pin.id,
    connectionId: pin.connectionId,
    mode: db.connections.find((c) => c.id === pin.connectionId)?.mode || "mock",
    attemptedAt: new Date().toISOString(),
    outcome: "started",
    httpStatus: null,
    errorCode: null,
    errorMessage: null,
    retryable: false,
    pinterestPinId: null,
    request: null,
    ...fields,
  });
}

async function publishPin(db: Db, pin: Pin): Promise<string> {
  const ready = isPublishReady(pin);
  if (!ready.ok) {
    if (pin.status === "scheduled") {
      pin.status = "pending_review";
      pin.scheduledAt = null;
      pin.approvedSnapshotHash = null;
      pin.lastError = ready.reason || "Blocked";
      audit(db, "pin.publish_blocked", "pin", pin.id, { reason: ready.reason });
      return `blocked "${pin.title.slice(0, 40)}" (${ready.reason})`;
    }
    return `skipped "${pin.title.slice(0, 40)}"`;
  }

  const conn = db.connections.find((c) => c.id === pin.connectionId && c.status === "connected");
  pin.status = "publishing";
  pin.publishAttempts += 1;
  pin.updatedAt = new Date().toISOString();
  saveDb(db);
  const attemptId = `attempt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  recordAttempt(db, pin, { id: attemptId });
  const attempt = db.publishAttempts.find((a) => a.id === attemptId)!;

  const fail = (status: number, code: string, message: string, retryable: boolean) => {
    attempt.outcome = "failure";
    attempt.httpStatus = status || null;
    attempt.errorCode = code;
    attempt.errorMessage = message;
    attempt.retryable = retryable;
    const max = db.settings.maxPublishAttempts;
    if (retryable && pin.publishAttempts < max) {
      const backoff = db.settings.backoffBaseSeconds * Math.pow(2, pin.publishAttempts - 1);
      pin.status = "scheduled";
      pin.scheduledAt = new Date(Date.now() + backoff * 1000).toISOString();
      pin.nextRetryAt = pin.scheduledAt;
      pin.lastError = `${code}: ${message} — retry ${pin.publishAttempts}/${max} scheduled.`;
      audit(db, "pin.publish_retry_scheduled", "pin", pin.id, { code, backoffSeconds: backoff });
      return `failed (retryable) "${pin.title.slice(0, 40)}" — retry in ${backoff}s`;
    }
    pin.status = "failed";
    pin.nextRetryAt = null;
    pin.lastError = `${status ? `${status} · ` : ""}${code} — ${message}`;
    audit(db, "pin.publish_failed", "pin", pin.id, { code, message });
    return `failed "${pin.title.slice(0, 40)}" (${code})`;
  };

  if (!conn) {
    const msg = fail(0, "NO_CONNECTION", "No connected Pinterest account. Connect one in Settings.", false);
    saveDb(db);
    return msg;
  }

  // Demo aid (mock mode): simulate one retryable failure end-to-end.
  if (conn.mode === "mock" && db.settings.simulateFailureOnce) {
    db.settings.simulateFailureOnce = false;
    const msg = fail(503, "SIMULATED_OUTAGE", "Simulated Pinterest outage (demo toggle).", true);
    saveDb(db);
    return msg;
  }

  try {
    const result = await createPin(db, conn, pin);
    attempt.outcome = "success";
    attempt.httpStatus = 201;
    attempt.request = result.requestSnapshot;
    attempt.pinterestPinId = result.pinterestPinId;
    pin.status = "published";
    pin.publishedAt = new Date().toISOString();
    pin.pinterestPinId = result.pinterestPinId;
    pin.pinterestPinUrl = result.pinterestPinUrl;
    pin.nextRetryAt = null;
    pin.lastError = null;
    pin.updatedAt = new Date().toISOString();
    // Persist the Pinterest pin id BEFORE any further work — this is the
    // idempotency record that prevents a crash-retry from double-posting.
    saveDb(db);
    audit(db, "pin.published", "pin", pin.id, { pinterestPinId: result.pinterestPinId, mode: conn.mode });
    return `published "${pin.title.slice(0, 40)}" → ${result.pinterestPinUrl}`;
  } catch (e) {
    const err = e instanceof PinterestError ? e : new PinterestError(0, "UNKNOWN", e instanceof Error ? e.message : String(e), true);
    const msg = fail(err.status, err.code, err.message, err.retryable);
    saveDb(db);
    return msg;
  }
}

export async function runAutomationTick(reason = "scheduler"): Promise<string> {
  if (tickRunning) return "Automation tick already running.";
  tickRunning = true;
  const db = getDb();
  const notes: string[] = [];
  try {
    if (!db.settings.workerEnabled) {
      db.settings.lastTickAt = new Date().toISOString();
      db.settings.lastTickSummary = "Worker disabled in Automation settings.";
      saveDb(db);
      return db.settings.lastTickSummary;
    }
    const now = Date.now();

    // 1) Token refresh (live/sandbox connections near expiry)
    for (const conn of db.connections.filter((c) => c.status === "connected" && c.mode !== "mock")) {
      try {
        await ensureFreshToken(db, conn, 7);
      } catch (e) {
        conn.status = "error";
        conn.updatedAt = new Date().toISOString();
        audit(db, "pinterest.token_refresh_failed", "connection", conn.id, {
          error: e instanceof Error ? e.message : String(e),
        });
        notes.push(`Token refresh failed for @${conn.username} — reconnect required.`);
      }
    }
    saveDb(db);

    // 2) Due automation rules → generated pins awaiting review
    for (const rule of db.automationRules.filter((r) => r.enabled && r.nextRunAt && new Date(r.nextRunAt).getTime() <= now)) {
      const created = await createPinsFromBrief(
        db,
        {
          topic: rule.topic,
          niche: rule.niche,
          linkUrl: rule.linkUrl,
          keywords: rule.keywords,
          boardId: rule.boardId,
          categoryId: rule.categoryId || undefined,
          format: rule.format,
          count: rule.countPerRun,
        },
        "automation"
      );
      rule.lastRunAt = new Date(now).toISOString();
      rule.nextRunAt = nextRunForRule(rule, new Date(now), db.settings.timezone || "Asia/Kolkata");
      rule.updatedAt = new Date(now).toISOString();
      audit(db, "automation.rule_ran", "automation_rule", rule.id, { generated: created.length });
      notes.push(`Rule "${rule.name}" generated ${created.length} pin(s) for review.`);
      saveDb(db);
    }

    // 3) Publish due scheduled pins, oldest first
    const due = db.pins
      .filter((p) => p.status === "scheduled" && p.scheduledAt && new Date(p.scheduledAt).getTime() <= now)
      .sort((a, b) => new Date(a.scheduledAt!).getTime() - new Date(b.scheduledAt!).getTime());
    for (const pin of due) {
      notes.push(await publishPin(db, pin));
    }

    // 4) Analytics sync for published pins (at most hourly per pin)
    for (const pin of db.pins.filter((p) => p.status === "published" && p.pinterestPinId)) {
      const latest = db.analyticsSnapshots.find((s) => s.pinId === pin.id);
      if (latest && now - new Date(latest.capturedAt).getTime() < 3600 * 1000) continue;
      const conn = db.connections.find((c) => c.id === pin.connectionId);
      if (!conn) continue;
      try {
        const m = await fetchPinAnalytics(db, conn, pin);
        pin.metrics = { impressions: m.impressions, saves: m.saves, outboundClicks: m.outboundClicks };
        pin.updatedAt = new Date().toISOString();
        db.analyticsSnapshots.unshift({
          id: `snap-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          pinId: pin.id,
          connectionId: conn.id,
          capturedAt: new Date().toISOString(),
          source: conn.mode,
          impressions: m.impressions,
          saves: m.saves,
          outboundClicks: m.outboundClicks,
          raw: m.raw,
        });
      } catch {
        // Keep last-known metrics; next tick retries.
      }
    }

    db.settings.lastTickAt = new Date().toISOString();
    db.settings.lastTickSummary = notes.length ? notes.join(" ") : "Tick complete — no due work.";
    audit(db, "automation.tick", "system", "worker", { reason, summary: db.settings.lastTickSummary });
    saveDb(db);
    return db.settings.lastTickSummary;
  } finally {
    tickRunning = false;
  }
}
