"use server";

import { randomUUID } from "crypto";
import { mkdirSync, writeFileSync } from "fs";
import path from "path";
import { revalidatePath } from "next/cache";
import {
  applyTagToUrl,
  buildAffiliateUrl,
  canonicalProductUrl,
  extractAsin,
  extractTag,
  hasTag,
  isAmazonUrl,
  marketplaceOf,
  slugify,
  validateTrackingId,
  withDisclosure,
} from "./amazon";
import { rankProductsForAgent } from "./agent";
import { parseAmazonReport } from "./amazonReport";
import { createPinsFromBrief, regenerateCopyForPin, regenerateImageForPin } from "./ai";
import { invalidateApproval, nextRunForRule, runAutomationTick } from "./automation";
import { getCategory, getDepartment } from "./categories";
import { encryptSecret } from "./crypto";
import {
  REQUIRED_SCOPES,
  createBoard as pinterestCreateBoard,
  fetchUserAccount,
  getPinterestStatus,
  listBoards,
  pinterestMode,
} from "./pinterest";
import { audit, generatedDir, getDb, ownerId, resetDemoData, saveDb, snapshotHash } from "./store";
import type { AutomationRule, BoardPrivacy, GenerateBrief, PinDestination, PinFormatId, RuleFrequency } from "./types";

export interface ActionResult {
  ok: boolean;
  message: string;
  id?: string;
}

function refresh(...paths: string[]) {
  for (const p of paths) revalidatePath(p);
}

function actor(db: ReturnType<typeof getDb>): string {
  return db.users.find((u) => u.id === ownerId())?.email || "owner@pinpilot.local";
}

// ── Generation ──────────────────────────────────────────────────────────────

export async function generatePinsAction(input: GenerateBrief & { audience?: string; tone?: string; imageStyle?: string }): Promise<ActionResult> {
  if (!input.topic?.trim()) return { ok: false, message: "Give the AI a topic first." };
  const db = getDb();
  const created = await createPinsFromBrief(db, { ...input, topic: input.topic.trim() }, actor(db));
  saveDb(db);
  refresh("/pins", "/");
  return {
    ok: true,
    message: `Generated ${created.length} pin(s) — they're in the review queue. Nothing publishes until you approve.`,
    id: created[0]?.id,
  };
}

export async function regenerateCopyAction(pinId: string): Promise<ActionResult> {
  await regenerateCopyForPin(pinId);
  refresh(`/pins/${pinId}`, "/pins");
  return { ok: true, message: "Fresh AI copy generated. If this pin was approved, it returned to the review queue." };
}

export async function regenerateImageAction(pinId: string): Promise<ActionResult> {
  await regenerateImageForPin(pinId);
  refresh(`/pins/${pinId}`, "/pins");
  return { ok: true, message: "New pin image generated." };
}

export async function uploadPinImageAction(pinId: string, formData: FormData): Promise<ActionResult> {
  const file = formData.get("image");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose an image file first." };
  const allowed: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
  const ext = allowed[file.type];
  if (!ext) return { ok: false, message: "Use a PNG, JPEG or WebP image (Pinterest accepts PNG/JPEG)." };
  if (file.size > 20 * 1024 * 1024) return { ok: false, message: "Image must be under 20 MB." };
  const db = getDb();
  const pin = db.pins.find((p) => p.id === pinId);
  if (!pin) return { ok: false, message: "Pin not found." };
  const id = `asset-${randomUUID().slice(0, 12)}`;
  const filename = `${id}.${ext}`;
  mkdirSync(generatedDir(), { recursive: true });
  writeFileSync(path.join(generatedDir(), filename), Buffer.from(await file.arrayBuffer()));
  db.imageAssets.unshift({
    id, userId: ownerId(), kind: "upload", provider: "upload", model: null, prompt: "User upload",
    url: `/generated/${filename}`, mime: file.type, width: 1000, height: 1500, sizeBytes: file.size,
    createdAt: new Date().toISOString(),
  });
  pin.imageAssetId = id;
  pin.imageUrl = `/generated/${filename}`;
  pin.updatedAt = new Date().toISOString();
  invalidateApproval(pin);
  audit(db, "pin.image_uploaded", "pin", pin.id, { mime: file.type });
  saveDb(db);
  refresh(`/pins/${pinId}`, "/pins");
  return { ok: true, message: "Image uploaded (PNG/JPEG can be sent to Pinterest as-is)." };
}

// ── Review workflow (mandatory manual approval) ─────────────────────────────

export async function updatePinAction(
  pinId: string,
  fields: { title: string; description: string; altText: string; linkUrl: string; boardId: string; keywords: string }
): Promise<ActionResult> {
  if (fields.title.trim().length > 100) return { ok: false, message: "Title must be 100 characters or fewer (Pinterest limit)." };
  if (fields.description.trim().length > 800) return { ok: false, message: "Description must be 800 characters or fewer." };
  if (fields.altText.trim().length > 500) return { ok: false, message: "Alt text must be 500 characters or fewer." };
  const db = getDb();
  const pin = db.pins.find((p) => p.id === pinId);
  if (!pin) return { ok: false, message: "Pin not found." };
  pin.title = fields.title.trim();
  pin.description = fields.description.trim();
  pin.altText = fields.altText.trim();
  pin.linkUrl = fields.linkUrl.trim() || null;
  if (pin.linkUrl && isAmazonUrl(pin.linkUrl)) adoptTrackingIdFromUrl(db, pin.linkUrl);
  pin.boardId = fields.boardId || null;
  pin.keywords = Array.from(new Set(fields.keywords.split(",").map((k) => k.trim().toLowerCase()).filter(Boolean))).slice(0, 12);
  pin.updatedAt = new Date().toISOString();
  invalidateApproval(pin);
  audit(db, "pin.updated", "pin", pin.id, { status: pin.status });
  saveDb(db);
  refresh(`/pins/${pinId}`, "/pins", "/schedule");
  return { ok: true, message: "Saved." };
}

export async function submitPinAction(pinId: string): Promise<ActionResult> {
  const db = getDb();
  const pin = db.pins.find((p) => p.id === pinId);
  if (!pin) return { ok: false, message: "Pin not found." };
  const wasFailed = pin.status === "failed";
  pin.status = "pending_review";
  pin.rejectionReason = null;
  pin.lastError = null;
  pin.nextRetryAt = null;
  if (wasFailed) pin.publishAttempts = 0; // fresh retry budget after a human fix (attempt history is kept)
  pin.approvedSnapshotHash = null;
  pin.updatedAt = new Date().toISOString();
  audit(db, "pin.submitted_for_review", "pin", pin.id, {});
  saveDb(db);
  refresh(`/pins/${pinId}`, "/pins");
  return { ok: true, message: "Sent to the review queue." };
}

function approveInDb(db: ReturnType<typeof getDb>, pinId: string, scheduledAt?: string | null): ActionResult {
  const pin = db.pins.find((p) => p.id === pinId);
  if (!pin) return { ok: false, message: "Pin not found." };
  if (!["pending_review", "draft", "rejected", "failed"].includes(pin.status)) {
    return { ok: false, message: `This pin is ${pin.status} and can't be approved right now.` };
  }
  if (!pin.boardId) return { ok: false, message: "Choose a board before approving." };
  if (!pin.imageUrl) return { ok: false, message: "Generate or upload an image before approving." };
  if (pin.status === "failed") pin.publishAttempts = 0; // human fixed it — fresh retry budget
  pin.reviewedBy = actor(db);
  pin.reviewedAt = new Date().toISOString();
  pin.rejectionReason = null;
  pin.lastError = null;
  // Final compliance gate: affiliate pins always publish with disclosure,
  // and the approval snapshot hash below covers the disclosed text.
  if (pin.linkUrl && (pin.linkUrl.startsWith("/p/") || isAmazonUrl(pin.linkUrl))) {
    pin.description = withDisclosure(pin.description, {
      enabled: db.amazon?.disclosureEnabled ?? true,
      disclosureText: db.amazon?.disclosureText,
    });
  }
  pin.approvedSnapshotHash = snapshotHash(pin);
  if (scheduledAt) {
    pin.status = "scheduled";
    pin.scheduledAt = scheduledAt;
  } else {
    pin.status = "approved";
    pin.scheduledAt = null;
  }
  pin.updatedAt = new Date().toISOString();
  audit(db, scheduledAt ? "pin.approved_and_scheduled" : "pin.approved", "pin", pin.id, { scheduledAt });
  return { ok: true, message: scheduledAt ? "Approved and scheduled." : "Approved — ready to publish on schedule or now.", id: pin.id };
}

export async function approvePinAction(pinId: string, scheduledAtIso?: string | null): Promise<ActionResult> {
  const db = getDb();
  const result = approveInDb(db, pinId, scheduledAtIso || null);
  if (result.ok) saveDb(db);
  refresh(`/pins/${pinId}`, "/pins", "/schedule", "/");
  return result;
}

export async function bulkApproveAction(pinIds: string[]): Promise<ActionResult> {
  const db = getDb();
  let ok = 0;
  for (const id of pinIds) if (approveInDb(db, id).ok) ok++;
  saveDb(db);
  refresh("/pins", "/");
  return { ok: true, message: `Approved ${ok} of ${pinIds.length} pin(s). Scheduling/publishing is your call per pin.` };
}

export async function rejectPinAction(pinId: string, reason: string): Promise<ActionResult> {
  const db = getDb();
  const pin = db.pins.find((p) => p.id === pinId);
  if (!pin) return { ok: false, message: "Pin not found." };
  pin.status = "rejected";
  pin.rejectionReason = reason.trim() || "Rejected in review.";
  pin.approvedSnapshotHash = null;
  pin.scheduledAt = null;
  pin.reviewedBy = actor(db);
  pin.reviewedAt = new Date().toISOString();
  pin.updatedAt = new Date().toISOString();
  audit(db, "pin.rejected", "pin", pin.id, { reason: pin.rejectionReason });
  saveDb(db);
  refresh(`/pins/${pinId}`, "/pins", "/");
  return { ok: true, message: "Rejected. Edit it and resubmit when ready." };
}

export async function schedulePinAction(pinId: string, scheduledAtIso: string): Promise<ActionResult> {
  const db = getDb();
  const pin = db.pins.find((p) => p.id === pinId);
  if (!pin) return { ok: false, message: "Pin not found." };
  if (pin.status !== "approved") return { ok: false, message: "Approve the pin first, then schedule it." };
  const at = new Date(scheduledAtIso);
  if (Number.isNaN(at.getTime())) return { ok: false, message: "Pick a valid date and time." };
  pin.status = "scheduled";
  pin.scheduledAt = at.toISOString();
  pin.updatedAt = new Date().toISOString();
  audit(db, "pin.scheduled", "pin", pin.id, { scheduledAt: pin.scheduledAt });
  saveDb(db);
  refresh(`/pins/${pinId}`, "/schedule", "/pins");
  return { ok: true, message: "Scheduled. The automation worker will publish it when due." };
}

export async function cancelScheduleAction(pinId: string): Promise<ActionResult> {
  const db = getDb();
  const pin = db.pins.find((p) => p.id === pinId);
  if (!pin || pin.status !== "scheduled") return { ok: false, message: "Only scheduled pins can be unscheduled." };
  pin.status = "approved";
  pin.scheduledAt = null;
  pin.nextRetryAt = null;
  pin.updatedAt = new Date().toISOString();
  audit(db, "pin.schedule_cancelled", "pin", pin.id, {});
  saveDb(db);
  refresh(`/pins/${pinId}`, "/schedule", "/pins");
  return { ok: true, message: "Schedule cancelled — pin is approved and waiting." };
}

export async function publishNowAction(pinId: string): Promise<ActionResult> {
  const db = getDb();
  const pin = db.pins.find((p) => p.id === pinId);
  if (!pin) return { ok: false, message: "Pin not found." };
  if (pin.status === "approved") {
    pin.status = "scheduled";
    pin.scheduledAt = new Date().toISOString();
  } else if (pin.status === "scheduled") {
    pin.scheduledAt = new Date().toISOString();
  } else {
    return { ok: false, message: "Only approved pins can be published. Manual approval comes first." };
  }
  audit(db, "pin.publish_now_requested", "pin", pin.id, {});
  saveDb(db);
  const summary = await runAutomationTick("manual publish");
  refresh(`/pins/${pinId}`, "/pins", "/history", "/schedule", "/");
  return { ok: true, message: summary };
}

export async function duplicatePinAction(pinId: string): Promise<ActionResult> {
  const db = getDb();
  const src = db.pins.find((p) => p.id === pinId);
  if (!src) return { ok: false, message: "Pin not found." };
  const copy: typeof src = {
    ...src,
    id: `pin-${randomUUID().slice(0, 12)}`,
    title: src.title.slice(0, 92),
    status: "draft",
    reviewedBy: null,
    reviewedAt: null,
    rejectionReason: null,
    scheduledAt: null,
    publishedAt: null,
    pinterestPinId: null,
    pinterestPinUrl: null,
    publishAttempts: 0,
    nextRetryAt: null,
    lastError: null,
    approvedSnapshotHash: null,
    metrics: { impressions: 0, saves: 0, outboundClicks: 0 },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  db.pins.unshift(copy);
  audit(db, "pin.duplicated", "pin", copy.id, { from: src.id });
  saveDb(db);
  refresh("/pins");
  return { ok: true, message: "Duplicated as a draft.", id: copy.id };
}

export async function deletePinAction(pinId: string): Promise<ActionResult> {
  const db = getDb();
  const pin = db.pins.find((p) => p.id === pinId);
  if (!pin) return { ok: false, message: "Pin not found." };
  if (pin.status === "published") return { ok: false, message: "Published pins stay in your history. Delete them on Pinterest itself if needed." };
  db.pins = db.pins.filter((p) => p.id !== pinId);
  db.publishAttempts = db.publishAttempts.filter((a) => a.pinId !== pinId);
  audit(db, "pin.deleted", "pin", pinId, { title: pin.title });
  saveDb(db);
  refresh("/pins", "/history", "/");
  return { ok: true, message: "Pin deleted." };
}

// ── Pinterest connections & boards ──────────────────────────────────────────

export async function connectMockAction(): Promise<ActionResult> {
  const db = getDb();
  const existing = db.connections.find((c) => c.mode === "mock");
  if (existing) {
    existing.status = "connected";
    existing.updatedAt = new Date().toISOString();
    saveDb(db);
    refresh("/settings", "/boards", "/pinterest");
    return { ok: true, message: "Mock Pinterest account reconnected." };
  }
  return { ok: false, message: "No mock connection found — reset demo data in Settings." };
}

export async function disconnectAction(connectionId: string): Promise<ActionResult> {
  const db = getDb();
  const conn = db.connections.find((c) => c.id === connectionId);
  if (!conn) return { ok: false, message: "Connection not found." };
  conn.status = "revoked";
  conn.updatedAt = new Date().toISOString();
  audit(db, "pinterest.disconnected", "connection", conn.id, { mode: conn.mode });
  saveDb(db);
  refresh("/settings", "/", "/pinterest");
  return { ok: true, message: "Disconnected locally. Scheduled pins on this account will fail safely until you reconnect." };
}

export async function syncBoardsAction(connectionId: string): Promise<ActionResult> {
  const db = getDb();
  const conn = db.connections.find((c) => c.id === connectionId);
  if (!conn) return { ok: false, message: "Connection not found." };
  try {
    const remote = await listBoards(db, conn);
    let added = 0;
    for (const remoteBoard of remote) {
      const existing = db.boards.find((b) => b.connectionId === conn.id && b.pinterestBoardId === remoteBoard.pinterestBoardId);
      if (existing) {
        existing.name = remoteBoard.name;
        existing.description = remoteBoard.description;
        existing.privacy = remoteBoard.privacy;
        existing.pinCount = remoteBoard.pinCount;
        existing.lastSyncedAt = remoteBoard.lastSyncedAt;
      } else {
        db.boards.push({ id: `board-${randomUUID().slice(0, 10)}`, connectionId: conn.id, ...remoteBoard });
        added++;
      }
    }
    audit(db, "pinterest.boards_synced", "connection", conn.id, { count: remote.length, added });
    saveDb(db);
    refresh("/boards", "/settings");
    return { ok: true, message: `Synced ${remote.length} board(s)${added ? `, ${added} new` : ""} (${conn.mode}).` };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Board sync failed." };
  }
}

export async function createBoardAction(
  connectionId: string,
  name: string,
  description: string,
  privacy: BoardPrivacy
): Promise<ActionResult> {
  const db = getDb();
  const conn = db.connections.find((c) => c.id === connectionId && c.status === "connected");
  if (!conn) return { ok: false, message: "Connect a Pinterest account first." };
  if (!name.trim()) return { ok: false, message: "Board name is required." };
  try {
    const created = await pinterestCreateBoard(db, conn, { name: name.trim(), description: description.trim(), privacy });
    db.boards.unshift({ id: `board-${randomUUID().slice(0, 10)}`, connectionId: conn.id, ...created });
    audit(db, "pinterest.board_created", "board", created.pinterestBoardId, { name: created.name });
    saveDb(db);
    refresh("/boards", "/pinterest");
    return { ok: true, message: `Board "${created.name}" created (${conn.mode}).` };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Could not create board." };
  }
}

// ── Automation rules & settings ─────────────────────────────────────────────

export async function createRuleAction(input: {
  name: string; topic: string; niche: string; boardId: string | null; linkUrl: string | null;
  keywords: string[]; countPerRun: number; frequency: RuleFrequency; runAtTime: string; enabled: boolean;
  categoryId?: string | null; format?: PinFormatId;
}): Promise<ActionResult> {
  const db = getDb();
  if (!input.topic.trim()) return { ok: false, message: "Rule topic is required." };
  const rule: AutomationRule = {
    id: `rule-${randomUUID().slice(0, 10)}`,
    userId: ownerId(),
    categoryId: input.categoryId || null,
    format: input.format,
    name: input.name.trim() || `Generate: ${input.topic.slice(0, 40)}`,
    topic: input.topic.trim(),
    niche: input.niche || "generic",
    boardId: input.boardId,
    linkUrl: input.linkUrl,
    keywords: input.keywords,
    countPerRun: Math.max(1, Math.min(10, input.countPerRun || 1)),
    frequency: input.frequency || "daily",
    runAtTime: input.runAtTime || "09:00",
    enabled: input.enabled,
    lastRunAt: null,
    nextRunAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  rule.nextRunAt = nextRunForRule(rule, new Date(), db.settings.timezone || "Asia/Kolkata");
  db.automationRules.unshift(rule);
  audit(db, "automation.rule_created", "automation_rule", rule.id, { name: rule.name });
  saveDb(db);
  refresh("/automation");
  return { ok: true, message: `Rule saved. Next run: ${new Date(rule.nextRunAt).toLocaleString()}. Generated pins always wait for your approval.` };
}

export async function toggleRuleAction(ruleId: string, enabled: boolean): Promise<ActionResult> {
  const db = getDb();
  const rule = db.automationRules.find((r) => r.id === ruleId);
  if (!rule) return { ok: false, message: "Rule not found." };
  rule.enabled = enabled;
  rule.nextRunAt = enabled ? nextRunForRule(rule, new Date(), db.settings.timezone || "Asia/Kolkata") : rule.nextRunAt;
  rule.updatedAt = new Date().toISOString();
  saveDb(db);
  refresh("/automation");
  return { ok: true, message: enabled ? "Rule enabled." : "Rule paused." };
}

export async function deleteRuleAction(ruleId: string): Promise<ActionResult> {
  const db = getDb();
  db.automationRules = db.automationRules.filter((r) => r.id !== ruleId);
  saveDb(db);
  refresh("/automation");
  return { ok: true, message: "Rule deleted." };
}

export async function runRuleNowAction(ruleId: string): Promise<ActionResult> {
  const db = getDb();
  const rule = db.automationRules.find((r) => r.id === ruleId);
  if (!rule) return { ok: false, message: "Rule not found." };
  const created = await createPinsFromBrief(db, {
    topic: rule.topic, niche: rule.niche, linkUrl: rule.linkUrl, keywords: rule.keywords,
    boardId: rule.boardId, categoryId: rule.categoryId || undefined, format: rule.format, count: rule.countPerRun,
  }, actor(db));
  rule.lastRunAt = new Date().toISOString();
  rule.nextRunAt = nextRunForRule(rule, new Date(), db.settings.timezone || "Asia/Kolkata");
  rule.updatedAt = new Date().toISOString();
  audit(db, "automation.rule_ran", "automation_rule", rule.id, { generated: created.length, manual: true });
  saveDb(db);
  refresh("/automation", "/pins", "/");
  return { ok: true, message: `Generated ${created.length} pin(s) into the review queue.` };
}

export async function updateSettingsAction(input: {
  workerEnabled: boolean; maxPublishAttempts: number; backoffBaseSeconds: number; simulateFailureOnce: boolean;
  timezone?: string;
}): Promise<ActionResult> {
  const db = getDb();
  if (input.timezone) {
    try {
      Intl.DateTimeFormat(undefined, { timeZone: input.timezone });
    } catch {
      return { ok: false, message: `“${input.timezone}” is not a valid IANA timezone (e.g. Asia/Kolkata).` };
    }
    db.settings.timezone = input.timezone;
  }
  db.settings.workerEnabled = input.workerEnabled;
  db.settings.maxPublishAttempts = Math.max(1, Math.min(6, input.maxPublishAttempts || 3));
  db.settings.backoffBaseSeconds = Math.max(5, Math.min(3600, input.backoffBaseSeconds || 30));
  db.settings.simulateFailureOnce = Boolean(input.simulateFailureOnce) && pinterestMode() === "mock";
  audit(db, "automation.settings_updated", "system", "settings", { ...input });
  saveDb(db);
  refresh("/automation", "/settings", "/");
  return { ok: true, message: "Automation settings saved." };
}

export async function runTickNowAction(): Promise<ActionResult> {
  const summary = await runAutomationTick("manual button");
  refresh("/", "/pins", "/history", "/schedule", "/analytics", "/automation");
  return { ok: true, message: summary };
}

export async function resetDemoAction(): Promise<ActionResult> {
  resetDemoData();
  refresh("/", "/pins", "/boards", "/schedule", "/history", "/analytics", "/automation", "/settings", "/affiliate");
  return { ok: true, message: "Demo data reset to the seeded workspace." };
}

// ── Amazon Associates ───────────────────────────────────────────────────────

/**
 * Always-connected Tracking ID: when the owner pastes one of THEIR tagged
 * Amazon links anywhere (Add Product, pin link) and no Tracking ID is saved
 * yet, that link's tag becomes the workspace Tracking ID — saved once,
 * applied everywhere from then on. Never overwrites an existing saved ID.
 */
function adoptTrackingIdFromUrl(
  db: ReturnType<typeof getDb>,
  url: string | null | undefined,
): string | null {
  if (!url || db.amazon.trackingId) return db.amazon.trackingId || null;
  const tag = extractTag(url);
  if (!tag || validateTrackingId(tag)) return null;
  db.amazon.trackingId = tag;
  db.amazon.enabled = true;
  audit(db, "amazon.tracking_adopted_from_link", "system", "amazon", { source: "pasted_link" });
  return tag;
}

export async function saveAmazonSettingsAction(input: {
  enabled: boolean;
  trackingId: string;
  marketplace: string;
  disclosureEnabled: boolean;
  disclosureText: string;
}): Promise<ActionResult> {
  const db = getDb();
  const trackingId = input.trackingId.trim();
  if (trackingId) {
    const err = validateTrackingId(trackingId);
    if (err) return { ok: false, message: `Tracking ID: ${err} Find yours in Associates Central → Account Settings → Manage Tracking IDs.` };
  }
  // Always-connected rule: saving a Tracking ID turns tagging ON everywhere.
  const enabled = Boolean(trackingId);
  db.amazon = {
    enabled,
    trackingId,
    marketplace: input.marketplace || "www.amazon.in",
    disclosureEnabled: input.disclosureEnabled,
    disclosureText: input.disclosureText.trim(),
  };
  // Rebuild every product's Special Link with the current tag.
  for (const p of db.affiliateProducts) {
    p.affiliateUrl = buildAffiliateUrl({
      marketplace: p.marketplace,
      asin: p.asin,
      trackingId: trackingId || null,
    });
    p.updatedAt = new Date().toISOString();
  }
  // Re-tag existing pins immediately so Ready-to-Post/Agent always show
  // the owner's link — no re-running anything needed.
  let pinsRetagged = 0;
  if (trackingId) {
    const nowIso = new Date().toISOString();
    for (const pin of db.pins) {
      if (!pin.linkUrl || !isAmazonUrl(pin.linkUrl)) continue;
      const product = pin.affiliateProductId
        ? db.affiliateProducts.find((p) => p.id === pin.affiliateProductId)
        : undefined;
      pin.linkUrl = product
        ? buildAffiliateUrl({
            marketplace: product.marketplace,
            asin: product.asin,
            trackingId,
            subId: `pinpilot-${product.slug.slice(0, 24)}`,
          })
        : applyTagToUrl(pin.linkUrl, trackingId);
      pin.updatedAt = nowIso;
      pinsRetagged++;
    }
  }
  audit(db, "amazon.settings_saved", "system", "amazon", {
    enabled,
    pinsRetagged,
    marketplace: db.amazon.marketplace,
    disclosureEnabled: db.amazon.disclosureEnabled,
  });
  saveDb(db);
  refresh("/settings", "/affiliate", "/generate", "/studio", "/");
  return {
    ok: true,
    message: enabled
      ? `Connected ✓ Your Tracking ID “${trackingId}” is now always applied — ${db.affiliateProducts.length} product link(s) and ${pinsRetagged} existing post link(s) tagged with your ID. New pins/products use it automatically.`
      : "Amazon settings saved. Paste your Tracking ID here — or paste any of your tagged Amazon links in Research / on a pin — once, and it stays connected everywhere.",
  };
}

export async function addAffiliateProductAction(input: {
  name: string;
  asinOrUrl: string;
  imageUrl?: string;
  blurb?: string;
  categoryId?: string | null;
}): Promise<ActionResult> {
  const db = getDb();
  // Resolve owner-pasted short links (amzn.to) and adopt their tag, if any:
  // pasting YOUR tagged affiliate link connects it everywhere, once.
  let asinOrUrl = (input.asinOrUrl || "").trim();
  try {
    const u = new URL(asinOrUrl);
    if (u.hostname === "amzn.to") {
      const res = await fetch(u.toString(), { redirect: "follow", signal: AbortSignal.timeout(10000) });
      if (res.url) asinOrUrl = res.url;
    }
  } catch {
    // keep the pasted text as-is
  }
  adoptTrackingIdFromUrl(db, asinOrUrl);
  const asin = extractAsin(asinOrUrl);
  if (!asin) {
    return { ok: false, message: "Could not find an ASIN. Paste the full Amazon product URL (…/dp/XXXXXXXXXX) or the 10-character ASIN." };
  }
  const settings = db.amazon;
  const marketplace = marketplaceOf(asinOrUrl, settings.marketplace);
  const name = input.name.trim() || `Amazon product ${asin}`;
  let slug = slugify(name);
  let n = 2;
  while (db.affiliateProducts.some((p) => p.slug === slug)) slug = `${slugify(name)}-${n++}`;
  const product = {
    id: `prod-${randomUUID().slice(0, 10)}`,
    categoryId: input.categoryId || null,
    name,
    slug,
    asin,
    marketplace,
    productUrl: canonicalProductUrl(marketplace, asin),
    affiliateUrl: buildAffiliateUrl({
      marketplace,
      asin,
      trackingId: settings.trackingId || null,
    }),
    imageUrl: input.imageUrl?.trim() ? input.imageUrl.trim() : null,
    blurb: input.blurb?.trim() ? input.blurb.trim() : null,
    clicks: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  db.affiliateProducts.unshift(product);
  audit(db, "amazon.product_added", "affiliate_product", product.id, { asin, marketplace });
  saveDb(db);
  refresh("/affiliate", "/generate", "/settings", "/studio");
  return { ok: true, message: `Product added. Landing page: /p/${product.slug}${settings.trackingId ? " · YOUR affiliate link connected ✓" : " · paste a tagged Amazon link or add your Tracking ID in Settings — it then stays connected everywhere"}` };
}

export async function deleteAffiliateProductAction(productId: string): Promise<ActionResult> {
  const db = getDb();
  db.affiliateProducts = db.affiliateProducts.filter((p) => p.id !== productId);
  audit(db, "amazon.product_deleted", "affiliate_product", productId, {});
  saveDb(db);
  refresh("/affiliate", "/generate");
  return { ok: true, message: "Product removed. Pins already pointing at its landing page will 404 — point them elsewhere first if needed." };
}

export async function createPinFromProductAction(
  productId: string,
  destinationType: PinDestination
): Promise<ActionResult> {
  const db = getDb();
  const product = db.affiliateProducts.find((p) => p.id === productId);
  if (!product) return { ok: false, message: "Product not found." };
  const created = await createPinsFromBrief(
    db,
    {
      topic: product.name,
      niche: "shopping",
      categoryId: product.categoryId || undefined,
      linkUrl: destinationType === "amazon_direct" ? product.affiliateUrl : null,
      keywords: [],
      count: 1,
      destinationType,
      affiliateProductId: product.id,
    },
    actor(db)
  );
  saveDb(db);
  refresh("/pins", "/affiliate", "/");
  return {
    ok: true,
    message:
      destinationType === "amazon_direct"
        ? "Pin created with a direct tagged Amazon link — review it before approving."
        : "Pin created pointing at the product landing page — review it before approving.",
    id: created[0]?.id,
  };
}

/** Converts a pin's saved Amazon URL into a properly tagged Special Link. */
export async function convertPinLinkAction(pinId: string): Promise<ActionResult> {
  const db = getDb();
  const pin = db.pins.find((p) => p.id === pinId);
  if (!pin) return { ok: false, message: "Pin not found." };
  if (!pin.linkUrl || !isAmazonUrl(pin.linkUrl)) {
    return { ok: false, message: "This pin's link isn't an Amazon URL. Paste an Amazon product URL in Destination link, Save, then convert." };
  }
  if (!db.amazon.trackingId) {
    return { ok: false, message: "No Amazon tracking ID configured. Add it in Settings → Amazon Associates first." };
  }
  const asin = extractAsin(pin.linkUrl);
  if (!asin) return { ok: false, message: "No ASIN found in that Amazon URL — use a full …/dp/ASIN product URL." };
  pin.linkUrl = buildAffiliateUrl({
    marketplace: marketplaceOf(pin.linkUrl, db.amazon.marketplace),
    asin,
    trackingId: db.amazon.trackingId,
    subId: `pinpilot-${pin.id.replace(/\W+/g, "").slice(0, 16)}`,
  });
  pin.description = withDisclosure(pin.description, {
    enabled: db.amazon.disclosureEnabled,
    disclosureText: db.amazon.disclosureText,
  });
  pin.updatedAt = new Date().toISOString();
  invalidateApproval(pin);
  audit(db, "pin.link_converted_to_affiliate", "pin", pin.id, { asin });
  saveDb(db);
  refresh(`/pins/${pinId}`, "/pins");
  return { ok: true, message: "Converted to your tagged Amazon link (with disclosure). If this pin was approved, it returned to review." };
}

/** Imports a permitted Amazon Associates earnings-report CSV (manual route — no commission API). */
export async function importAmazonReportAction(fileName: string, csvText: string): Promise<ActionResult> {
  if (!csvText || csvText.length > 2_000_000) {
    return { ok: false, message: "Report file is empty or too large (2 MB max)." };
  }
  const parsed = parseAmazonReport(csvText);
  if (parsed.rows.length === 0) {
    return {
      ok: false,
      message: "No data rows recognized. Export the Earnings report CSV from Associates Central (columns like Date, Tracking ID, ASIN, Clicks, Orders, Earnings) and import that file.",
    };
  }
  const db = getDb();
  const record = {
    id: `report-${randomUUID().slice(0, 10)}`,
    fileName: (fileName || "amazon-report.csv").slice(0, 200),
    importedAt: new Date().toISOString(),
    rows: parsed.rows,
    totals: parsed.totals,
    currencySymbol: parsed.currencySymbol,
  };
  db.amazonReportImports.unshift(record);
  audit(db, "amazon.report_imported", "amazon_report", record.id, {
    fileName: record.fileName, rows: parsed.totals.rows, orders: parsed.totals.orders, earnings: parsed.totals.earnings,
  });
  saveDb(db);
  refresh("/analytics", "/affiliate");
  return {
    ok: true,
    message: `Imported ${parsed.totals.rows} row(s): ${parsed.totals.orders} order(s), ${parsed.currencySymbol || ""}${parsed.totals.earnings} earnings (per your Amazon report — not a live API sync).`,
  };
}

// ── Pinterest API setup (saved in-app, secret encrypted at rest) ────────────

export async function savePinterestAppConfigAction(input: {
  mode: "mock" | "sandbox" | "live" | "";
  appId: string;
  appSecret: string;
  redirectUri: string;
}): Promise<ActionResult> {
  const db = getDb();
  if (!["", "mock", "sandbox", "live"].includes(input.mode)) {
    return { ok: false, message: "Choose Demo, Sandbox or Live mode." };
  }
  const redirectUri = input.redirectUri.trim();
  if (redirectUri) {
    try {
      const u = new URL(redirectUri);
      if (!["http:", "https:"].includes(u.protocol)) throw new Error("protocol");
    } catch {
      return { ok: false, message: "Redirect URI must be a valid http(s) URL exactly as registered in your Pinterest app." };
    }
  }
  const prev = db.pinterestAppConfig;
  db.pinterestAppConfig = {
    mode: input.mode,
    appId: input.appId.trim(),
    // Blank secret field = keep the previously saved secret (never echoed back).
    appSecretEnc: input.appSecret.trim() ? encryptSecret(input.appSecret.trim()) : prev?.appSecretEnc || "",
    redirectUri,
    scopes: prev?.scopes?.length ? prev.scopes : [...REQUIRED_SCOPES],
  };
  audit(db, "pinterest.app_config_saved", "system", "pinterest_app", {
    mode: db.pinterestAppConfig.mode || "(env default)",
    appIdPresent: Boolean(db.pinterestAppConfig.appId),
    secretPresent: Boolean(db.pinterestAppConfig.appSecretEnc),
  });
  saveDb(db);
  const status = getPinterestStatus(db.pinterestAppConfig);
  refresh("/pinterest", "/settings", "/");
  if (status.mode === "mock") {
    return { ok: true, message: "Saved. Demo mode is on — boards/pins are simulated samples until you switch to Sandbox or Live and connect your account below." };
  }
  return status.ready
    ? { ok: true, message: `Saved (${status.mode}). Now click “Connect with Pinterest”, approve on Pinterest, and your real account + boards will sync here.` }
    : { ok: true, message: `Saved (${status.mode}), but still missing: ${status.missing.join(", ")}. Fill those in, save again, then connect.` };
}

export async function testPinterestConnectionAction(connectionId?: string): Promise<ActionResult> {
  const db = getDb();
  const conn =
    db.connections.find((c) => c.id === connectionId) ||
    db.connections.find((c) => c.status === "connected") ||
    db.connections[0];
  if (!conn) {
    return {
      ok: false,
      message: "No Pinterest connection yet. Save your App ID + App Secret above, click “Connect with Pinterest”, and approve access on Pinterest — then Test connection will show your real account.",
    };
  }
  try {
    const account = await fetchUserAccount(db, conn);
    const remote = await listBoards(db, conn);
    for (const rb of remote) {
      const existing = db.boards.find((b) => b.connectionId === conn.id && b.pinterestBoardId === rb.pinterestBoardId);
      if (existing) Object.assign(existing, rb);
      else db.boards.push({ id: `board-${randomUUID().slice(0, 10)}`, connectionId: conn.id, ...rb });
    }
    conn.lastRefreshedAt = conn.lastRefreshedAt || new Date().toISOString();
    audit(db, "pinterest.connection_tested", "connection", conn.id, {
      username: conn.username, boards: remote.length, accountType: String(account.account_type || ""),
    });
    saveDb(db);
    refresh("/pinterest", "/boards", "/settings");
    const names = remote.slice(0, 3).map((b) => b.name).join(", ");
    return {
      ok: true,
      message: `Connected ✓ @${conn.username} (${conn.mode}) — ${remote.length} board(s) synced${names ? `: ${names}${remote.length > 3 ? "…" : ""}` : ""}. Token healthy until ${new Date(conn.accessExpiresAt).toLocaleString()}. You're ready to publish.`,
    };
  } catch (e) {
    return {
      ok: false,
      message: `${e instanceof Error ? e.message : "Connection test failed."} Check: App ID/Secret pair from the same app, Redirect URI registered exactly, Trial/Standard access for this mode, and that you approved all requested scopes.`,
    };
  }
}

/** Creates a ready-to-review first pin draft so publishing has a one-click start. */
export async function createFirstPinAction(): Promise<ActionResult> {
  const db = getDb();
  const conn = db.connections.find((c) => c.status === "connected") || db.connections[0];
  const board = db.boards.find((b) => b.connectionId === conn?.id) || db.boards[0];
  const created = await createPinsFromBrief(
    db,
    {
      topic: "My first PinPilot pin for my Pinterest board",
      niche: "generic",
      keywords: ["my first pin", "pinterest"],
      boardId: board?.id ?? null,
      count: 1,
    },
    actor(db)
  );
  const pin = created[0];
  if (!pin) return { ok: false, message: "Could not create the starter pin." };
  pin.status = "draft";
  pin.updatedAt = new Date().toISOString();
  audit(db, "pin.first_pin_created", "pin", pin.id, { board: board?.name || null, connection: conn?.username || null });
  saveDb(db);
  refresh("/pinterest", "/pins", "/generate");
  return {
    ok: true,
    message: "Starter pin saved as a draft. Open it, check the title/description/board, then Approve → Publish now.",
    id: pin.id,
  };
}

// ── Ready-to-Post Studio ─────────────────────────────────────────────────────

/**
 * Creates a complete post package (image + copy + tagged affiliate link +
 * suggested board) for a saved product, reusing the normal generator so
 * the pin then flows through the same review/library pipeline. Manual
 * publishing only: this never posts to Pinterest by itself.
 */
type StudioProduct = ReturnType<typeof getDb>["affiliateProducts"][number];

/** Builds one studio pin for a product (image + copy + tagged link + board). */
async function createStudioPinForProduct(db: ReturnType<typeof getDb>, product: StudioProduct) {
  const category = getCategory(product.categoryId);
  const dept = category ? getDepartment(category.departmentId) : null;
  const namedBoards = category
    ? db.boards.filter((b) => b.name.toLowerCase() === category.suggestedBoard.toLowerCase())
    : [];
  // Prefer the owner's REAL board over a same-named demo board.
  const board =
    namedBoards.find((b) => db.connections.some((c) => c.id === b.connectionId && c.mode !== "mock")) ||
    namedBoards[0] ||
    db.boards[0];
  const keywords = category?.keywords?.length
    ? category.keywords.slice(0, 6)
    : product.name.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2).slice(0, 6);
  const created = await createPinsFromBrief(
    db,
    {
      topic: product.name,
      niche: dept?.niche || "shopping",
      keywords,
      boardId: board?.id ?? null,
      count: 1,
      categoryId: product.categoryId || null,
      format: "product_recommendation",
      destinationType: "amazon_direct",
      affiliateProductId: product.id,
      applyAmazonTag: true,
    },
    actor(db),
  );
  return created[0];
}

export async function generateStudioPinAction(productId: string): Promise<ActionResult> {
  const db = getDb();
  const product = db.affiliateProducts.find((p) => p.id === productId);
  if (!product) return { ok: false, message: "Product not found. Add it in Research first." };
  const pin = await createStudioPinForProduct(db, product);
  if (!pin) return { ok: false, message: "Could not generate the post package. Try again." };
  audit(db, "studio.pin_generated", "pin", pin.id, {
    product: product.id,
    asin: product.asin,
    demo: product.id.startsWith("prod-seed-"),
  });
  saveDb(db);
  refresh("/studio", "/pins");
  return { ok: true, message: "Post package ready ✓ Check it, copy it, post it manually.", id: pin.id };
}

/** Owner marks a studio post as published after uploading it to Pinterest manually. */
export async function markPinPublishedManuallyAction(
  pinId: string,
  pinterestUrl: string,
): Promise<ActionResult> {
  const db = getDb();
  const pin = db.pins.find((p) => p.id === pinId);
  if (!pin) return { ok: false, message: "Pin not found." };
  const url = (pinterestUrl || "").trim();
  if (url) {
    try {
      const u = new URL(url);
      if (!["http:", "https:"].includes(u.protocol)) throw new Error("protocol");
    } catch {
      return { ok: false, message: "Paste a valid Pinterest pin URL (https://www.pinterest.com/pin/…) or leave the box empty." };
    }
  }
  pin.manualPublishedAt = new Date().toISOString();
  pin.manualPinUrl = url || null;
  audit(db, "studio.pin_published_manually", "pin", pin.id, { url: url || null });
  saveDb(db);
  refresh("/studio", "/pins");
  return { ok: true, message: "Marked as published manually ✓ Saved in your library history." };
}

/** Saves the image prompt shown in the studio; Regenerate image then uses it. */
export async function setPinImagePromptAction(pinId: string, prompt: string): Promise<ActionResult> {
  const db = getDb();
  const pin = db.pins.find((p) => p.id === pinId);
  if (!pin) return { ok: false, message: "Pin not found." };
  if (pin.status === "published") return { ok: false, message: "Published pins are read-only." };
  pin.ai.prompt = prompt.trim() || pin.ai.prompt;
  pin.updatedAt = new Date().toISOString();
  audit(db, "studio.image_prompt_saved", "pin", pin.id, {});
  saveDb(db);
  refresh("/studio", "/pins");
  return { ok: true, message: "Image prompt saved. Tap “Regenerate image” to use it." };
}

/**
 * Studio Agent: researches the saved product catalogue for a keyword /
 * category, attaches the owner's saved affiliate link (built by the
 * generator from the once-saved Tracking ID), and creates ready-to-post
 * packages. Manual publishing only — the agent never posts to Pinterest
 * and never browses Amazon (no scraping; live Creators API when eligible).
 */
export async function runStudioAgentAction(input: {
  query: string;
  categoryId: string;
  count: number;
}): Promise<ActionResult> {
  const db = getDb();
  const wanted = Math.max(1, Math.min(15, Math.floor(input.count) || 1));
  const picks = rankProductsForAgent(db.affiliateProducts, {
    query: input.query,
    categoryId: input.categoryId || null,
  });
  if (!picks.length) {
    return {
      ok: false,
      message: "Agent found no matching saved products. Add products in Research first (manual import is free) — the agent researches your saved catalogue; it cannot browse Amazon live and never scrapes.",
    };
  }
  const createdIds: string[] = [];
  let skipped = 0;
  let repaired = 0;
  let verified = 0;
  for (const pick of picks) {
    if (createdIds.length >= wanted) break;
    const existing = db.pins.find(
      (p) => p.affiliateProductId === pick.product.id && p.status !== "rejected" && !p.manualPublishedAt,
    );
    if (existing) {
      // Link repair: if the owner's Tracking ID is saved now but this pin's
      // Amazon link predates it (untagged), rebuild it with their tag.
      if (
        db.amazon.trackingId &&
        existing.linkUrl &&
        isAmazonUrl(existing.linkUrl) &&
        !hasTag(existing.linkUrl)
      ) {
        existing.linkUrl = buildAffiliateUrl({
          marketplace: pick.product.marketplace,
          asin: pick.product.asin,
          trackingId: db.amazon.trackingId,
          subId: `pinpilot-${pick.product.slug.slice(0, 24)}`,
        });
        existing.updatedAt = new Date().toISOString();
        repaired++;
        verified++;
      }
      skipped++;
      continue;
    }
    const pin = await createStudioPinForProduct(db, pick.product);
    if (!pin) continue;
    createdIds.push(pin.id);
    if (pin.linkUrl && hasTag(pin.linkUrl)) verified++;
    audit(db, "studio.agent_built_pin", "pin", pin.id, {
      product: pick.product.id,
      asin: pick.product.asin,
      reasons: pick.reasons,
    });
  }
  audit(db, "studio.agent_run", "agent", "studio", {
    query: input.query,
    categoryId: input.categoryId || null,
    researched: picks.length,
    created: createdIds.length,
    repaired,
    skipped,
    verifiedLinks: verified,
  });
  saveDb(db);
  refresh("/studio", "/pins");
  if (!createdIds.length) {
    return {
      ok: true,
      message: `Agent researched ${picks.length} matching product(s) but all ${skipped} best pick(s) already have a post in your library. Open Pin Library — or change the keyword/category and run again.`,
    };
  }
  return {
    ok: true,
    message: `Agent finished ✓ Researched ${picks.length} product(s) → built ${createdIds.length} new post package(s), tagged ${repaired} existing link(s) with your Tracking ID (${verified} verified affiliate link(s) total), skipped ${skipped} already in library. Scroll to Pin Library → open a post → COPY COMPLETE PIN PACKAGE → post manually.`,
    id: createdIds[0],
  };
}
