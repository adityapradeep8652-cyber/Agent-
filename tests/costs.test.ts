import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildCostReport } from "../src/lib/costs";
import type { Db } from "../src/lib/types";

const NOW = new Date("2026-12-18T12:00:00Z");

function stubDb(overrides: Partial<Record<string, unknown>> = {}): Db {
  const base = {
    pins: [
      { id: "p1", createdAt: "2026-12-10T00:00:00Z", status: "published", pinterestPinId: "pin-1" },
      { id: "p2", createdAt: "2026-12-15T00:00:00Z", status: "scheduled", pinterestPinId: null },
      { id: "p3", createdAt: "2026-11-20T00:00:00Z", status: "draft", pinterestPinId: null },
    ],
    imageAssets: [{ id: "a1" }, { id: "a2" }],
    boards: [{ id: "b1" }],
    affiliateProducts: [{ clicks: 7 }, { clicks: 3 }],
    amazonReportImports: [{ totals: { rows: 42 } }],
    connections: [],
    amazon: { enabled: true, trackingId: "tag-21", marketplace: "www.amazon.in" },
    pinterestAppConfig: { mode: "", appId: "", appSecretEnc: "", redirectUri: "", scopes: [] },
  };
  return { ...base, ...overrides } as unknown as Db;
}

describe("buildCostReport (zero-budget policy)", () => {
  it("default mock config costs ₹0/month fixed and counts usage", () => {
    const r = buildCostReport(stubDb(), {}, NOW);
    assert.equal(r.estimatedMonthlyInr, 0);
    const openai = r.services.find((s) => s.name.includes("OpenAI"));
    assert.equal(openai?.active, false);
    assert.equal(openai?.monthlyInr, null);
    assert.ok(!r.warnings.some((w) => w.includes("OpenAI is ENABLED")));
    assert.equal(r.usage.pinsGeneratedTotal, 3);
    assert.equal(r.usage.pinsGeneratedThisMonth, 2);
    assert.equal(r.usage.imagesGenerated, 2);
    assert.equal(r.usage.pinterestPublishes, 1);
    assert.equal(r.usage.scheduledPinsNow, 1);
    assert.equal(r.usage.affiliateClicks, 10);
    assert.equal(r.usage.amazonReportRowsImported, 42);
  });

  it("enabling OpenAI flags variable billing instead of pretending ₹0", () => {
    const r = buildCostReport(stubDb(), { AI_PROVIDER: "openai", OPENAI_API_KEY: "sk-test" }, NOW);
    const openai = r.services.find((s) => s.name.includes("OpenAI"));
    assert.equal(openai?.active, true);
    assert.equal(openai?.monthlyInr, null);
    assert.ok(r.warnings.some((w) => w.includes("usage-based")));
    assert.equal(r.estimatedMonthlyInr, 0); // variable cost is excluded from the fixed sum, never hidden
  });

  it("live Pinterest mode is active/free with Standard-access warning", () => {
    const db = stubDb({
      pinterestAppConfig: { mode: "live", appId: "1", appSecretEnc: "v1:x", redirectUri: "https://x/cb", scopes: [] },
    });
    const r = buildCostReport(db, {}, NOW);
    const pin = r.services.find((s) => s.name.startsWith("Pinterest API"));
    assert.equal(pin?.active, true);
    assert.equal(pin?.monthlyInr, 0);
    assert.ok(r.warnings.some((w) => w.includes("Standard access")));
  });
});
