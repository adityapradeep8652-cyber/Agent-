import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isPublishReady, nextRunForRule } from "../src/lib/automation";
import { snapshotHash } from "../src/lib/store";
import type { Pin } from "../src/lib/types";

describe("nextRunForRule (timezone-aware scheduling)", () => {
  it("daily 09:00 Asia/Kolkata from 05:30 IST runs today 09:00 IST (=03:30Z)", () => {
    const next = nextRunForRule({ frequency: "daily", runAtTime: "09:00" }, new Date("2026-01-15T00:00:00Z"), "Asia/Kolkata");
    assert.equal(next, "2026-01-15T03:30:00.000Z");
  });

  it("daily 09:00 Asia/Kolkata from 09:30 IST rolls to tomorrow", () => {
    const next = nextRunForRule({ frequency: "daily", runAtTime: "09:00" }, new Date("2026-01-15T04:00:00Z"), "Asia/Kolkata");
    assert.equal(next, "2026-01-16T03:30:00.000Z");
  });

  it("weekly rolls a full week and honours UTC when asked", () => {
    const weekly = nextRunForRule({ frequency: "weekly", runAtTime: "09:00" }, new Date("2026-01-15T04:00:00Z"), "Asia/Kolkata");
    assert.equal(weekly, "2026-01-22T03:30:00.000Z");
    const utc = nextRunForRule({ frequency: "daily", runAtTime: "09:00" }, new Date("2026-01-15T04:00:00Z"), "UTC");
    assert.equal(utc, "2026-01-15T09:00:00.000Z");
  });
});

function makePin(overrides: Partial<Pin> = {}): Pin {
  const base = {
    id: "pin-test", userId: "u1", connectionId: "c1", boardId: "b1",
    title: "Test title", description: "Test description", altText: "alt",
    linkUrl: "https://example.com", keywords: ["a"], imageAssetId: "a1", imageUrl: "/generated/x.svg",
    status: "approved", ai: { provider: "mock", model: null, prompt: "p", topic: "t", niche: "home", generatedAt: new Date().toISOString() },
    reviewedBy: "owner", reviewedAt: new Date().toISOString(), rejectionReason: null,
    scheduledAt: null, publishedAt: null, pinterestPinId: null, pinterestPinUrl: null,
    publishAttempts: 0, nextRetryAt: null, lastError: null,
    metrics: { impressions: 0, saves: 0, outboundClicks: 0 },
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  } as Pin;
  return { ...base, ...overrides };
}

describe("manual-approval invariant (isPublishReady)", () => {
  it("allows an approved pin whose content matches the approval snapshot", () => {
    const pin = makePin();
    pin.approvedSnapshotHash = snapshotHash(pin);
    assert.equal(isPublishReady(pin).ok, true);
  });

  it("blocks content edited after approval", () => {
    const pin = makePin();
    pin.approvedSnapshotHash = snapshotHash(pin);
    pin.title = "Edited after approval";
    const res = isPublishReady(pin);
    assert.equal(res.ok, false);
    assert.match(res.reason || "", /changed after approval/);
  });

  it("blocks unapproved states (draft / pending / rejected / failed)", () => {
    for (const status of ["draft", "pending_review", "rejected", "failed"] as const) {
      const pin = makePin({ status });
      pin.approvedSnapshotHash = snapshotHash(pin);
      assert.equal(isPublishReady(pin).ok, false, status);
    }
  });
});
