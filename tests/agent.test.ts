import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { rankProductsForAgent } from "../src/lib/agent";
import type { AffiliateProduct } from "../src/lib/types";

function productStub(overrides: Partial<AffiliateProduct> = {}): AffiliateProduct {
  return {
    id: "prod-real-1",
    categoryId: "fashion-jewellery",
    name: "Gold Plated Necklace Set",
    slug: "gold-plated-necklace-set",
    asin: "B0C1234567",
    marketplace: "www.amazon.in",
    productUrl: "https://www.amazon.in/dp/B0C1234567",
    affiliateUrl: "https://www.amazon.in/dp/B0C1234567?tag=student-21",
    imageUrl: "https://m.media-amazon.com/images/I/example.jpg",
    blurb: "Festive gold-plated set",
    clicks: 0,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}

describe("rankProductsForAgent (studio agent research)", () => {
  it("keyword match ranks matching product first with reasons", () => {
    const picks = rankProductsForAgent(
      [
        productStub(),
        productStub({ id: "prod-2", name: "LED Desk Lamp", asin: "B0D9999999", categoryId: "lifestyle-study-setups", blurb: "Bright desk light" }),
      ],
      { query: "necklace" },
    );
    assert.equal(picks.length, 1);
    assert.equal(picks[0].product.id, "prod-real-1");
    assert.ok(picks[0].reasons.some((r) => r.includes("Name matches")));
    assert.ok(picks[0].reasons.some((r) => r.includes("verified")));
  });

  it("exact ASIN query finds the product", () => {
    const picks = rankProductsForAgent([productStub()], { query: "B0C1234567" });
    assert.equal(picks.length, 1);
    assert.ok(picks[0].reasons.some((r) => r.includes("ASIN")));
  });

  it("category filter restricts results", () => {
    const picks = rankProductsForAgent(
      [productStub(), productStub({ id: "prod-2", name: "Lamp", categoryId: "lifestyle-study-setups" })],
      { categoryId: "lifestyle-study-setups" },
    );
    assert.equal(picks.length, 1);
    assert.equal(picks[0].product.id, "prod-2");
  });

  it("no query returns all ranked: verified+photo+clicks beat demo records", () => {
    const demo = productStub({ id: "prod-seed-1", asin: "B0EXAMPLE1", name: "Sample product", affiliateUrl: "https://www.amazon.in/dp/B0EXAMPLE1", imageUrl: null, clicks: 0 });
    const real = productStub({ id: "prod-real-9", clicks: 40 });
    const picks = rankProductsForAgent([demo, real], {});
    assert.equal(picks[0].product.id, "prod-real-9");
    assert.ok(picks[1].reasons.some((r) => r.includes("Demo record")));
  });

  it("non-matching query returns nothing (agent must not invent products)", () => {
    assert.equal(rankProductsForAgent([productStub()], { query: "refrigerator" }).length, 0);
  });
});
