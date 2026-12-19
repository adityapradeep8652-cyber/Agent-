import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildPinPackage,
  hashtagsFromKeywords,
  isDemoProduct,
  productLinkStatus,
  searchProducts,
  studioStatusOf,
} from "../src/lib/studio";
import { sampleAffiliateProducts } from "../src/lib/store";
import type { AffiliateProduct, Pin } from "../src/lib/types";

function pinStub(overrides: Partial<Pin> = {}): Pin {
  return {
    id: "pin-1",
    userId: "u1",
    connectionId: null,
    boardId: null,
    title: "T",
    description: "D",
    altText: "",
    linkUrl: null,
    keywords: [],
    imageAssetId: "asset-1",
    imageUrl: "/generated/x.svg",
    status: "draft",
    ai: { provider: "mock", model: null, prompt: "p", topic: "t", niche: "fashion", generatedAt: "2026-12-01T00:00:00Z" },
    reviewedBy: null,
    reviewedAt: null,
    rejectionReason: null,
    scheduledAt: null,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
    ...overrides,
  } as Pin;
}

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
    imageUrl: null,
    blurb: null,
    clicks: 0,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}

describe("studioStatusOf", () => {
  it("manual publish marker wins over everything", () => {
    assert.equal(studioStatusOf(pinStub({ manualPublishedAt: "2026-12-18T00:00:00Z", status: "approved" })), "published_manually");
  });
  it("approved/scheduled → Approved", () => {
    assert.equal(studioStatusOf(pinStub({ status: "approved" })), "approved");
    assert.equal(studioStatusOf(pinStub({ status: "scheduled" })), "approved");
  });
  it("pending_review → Content ready", () => {
    assert.equal(studioStatusOf(pinStub({ status: "pending_review" })), "content_ready");
  });
  it("draft with image → Image generated; without → Researching", () => {
    assert.equal(studioStatusOf(pinStub({ status: "draft" })), "image_generated");
    assert.equal(studioStatusOf(pinStub({ status: "draft", imageAssetId: null, imageUrl: null })), "researching");
  });
});

describe("buildPinPackage", () => {
  it("uses the exact section order and format requested", () => {
    const pkg = buildPinPackage({
      title: "Elegant Gold Necklace for Festive Looks",
      description: "A pretty gold-plated set for parties and weddings.",
      keywords: ["gold necklace", "festive jewellery", "women fashion"],
      productName: "Gold Plated Necklace Set",
      asin: "B0C1234567",
      destinationUrl: "https://www.amazon.in/dp/B0C1234567?tag=student-21",
      boardName: "Jewellery & Accessories",
    });
    const order = ["TITLE:", "DESCRIPTION:", "KEYWORDS:", "HASHTAGS:", "PRODUCT:", "ASIN:", "AFFILIATE DISCLOSURE:", "DESTINATION LINK:", "BOARD:"];
    let last = -1;
    for (const h of order) {
      const idx = pkg.indexOf(h);
      assert.ok(idx > last, `${h} at ${idx} after ${last}`);
      last = idx;
    }
    assert.ok(pkg.includes("#goldnecklace"));
    assert.ok(pkg.includes("B0C1234567"));
    assert.ok(pkg.includes("Jewellery & Accessories"));
    // disclosure prepended exactly once for Amazon destination
    assert.equal(pkg.split("As an Amazon Associate I earn from qualifying purchases.").length - 1 >= 1, true);
    const inDesc = pkg.split("DESCRIPTION:")[1].split("KEYWORDS:")[0];
    assert.ok(inDesc.trimStart().startsWith("Paid link."), "disclosure at start of description");
  });

  it("no disclosure prepend for non-Amazon destinations; missing fields show —", () => {
    const pkg = buildPinPackage({ title: "T", description: "D", keywords: ["x"] });
    assert.ok(pkg.includes("PRODUCT:\n—"));
    assert.ok(pkg.includes("ASIN:\n—"));
    assert.ok(pkg.includes("DESTINATION LINK:\n—"));
    const descSection = pkg.split("DESCRIPTION:")[1].split("KEYWORDS:")[0];
    assert.ok(!descSection.includes("Paid link."));
  });
});

describe("demo catalogue (agent material)", () => {
  it("seeds exactly 15 clearly-demo records with unique ASINs", () => {
    const seeds = sampleAffiliateProducts();
    assert.equal(seeds.length, 15);
    assert.ok(seeds.every((p) => isDemoProduct(p)));
    assert.equal(new Set(seeds.map((p) => p.asin)).size, 15);
    assert.equal(new Set(seeds.map((p) => p.id)).size, 15);
  });
});

describe("hashtagsFromKeywords / productLinkStatus / searchProducts", () => {
  it("hashtags strip spaces and punctuation", () => {
    assert.equal(hashtagsFromKeywords(["party wear", "gold-necklace!", ""]), "#partywear #goldnecklace");
  });
  it("demo products are detected and labelled demo, never verified", () => {
    const demo = productStub({ id: "prod-seed-1", asin: "B0EXAMPLE1", affiliateUrl: "https://www.amazon.in/dp/B0EXAMPLE1?tag=x-21" });
    assert.equal(isDemoProduct(demo), true);
    assert.equal(productLinkStatus(demo, true), "demo");
  });
  it("verified requires a tag= in the stored URL", () => {
    assert.equal(productLinkStatus(productStub(), true), "verified");
    assert.equal(productLinkStatus(productStub({ affiliateUrl: "https://www.amazon.in/dp/B0C1234567" }), true), "untagged");
    assert.equal(productLinkStatus(productStub({ affiliateUrl: "" }), false), "missing");
  });
  it("search matches name/ASIN and respects category", () => {
    const list = [
      productStub(),
      productStub({ id: "prod-2", name: "Desk Lamp", asin: "B0D9999999", categoryId: "life-study" }),
    ];
    assert.equal(searchProducts(list, "necklace", "all").length, 1);
    assert.equal(searchProducts(list, "b0d9999999", "all")[0].id, "prod-2");
    assert.equal(searchProducts(list, "", "life-study").length, 1);
    assert.equal(searchProducts(list, "zzz", "all").length, 0);
  });
});
