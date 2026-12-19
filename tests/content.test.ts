import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { generateCopy } from "../src/lib/ai";
import { parseAmazonReport } from "../src/lib/amazonReport";

describe("mock AI copy (category relevance)", () => {
  it("jewellery category feeds its keyword pool into the copy", async () => {
    const copy = await generateCopy(
      { topic: "minimalist gold necklaces", niche: "fashion", keywords: [], count: 1, categoryId: "fashion-jewellery" },
      0
    );
    assert.ok(copy.keywords.includes("necklaces"), copy.keywords.join(","));
    assert.ok(copy.title.length <= 100);
    assert.ok(copy.description.length <= 800);
  });

  it("Top-5 format shapes the title", async () => {
    const copy = await generateCopy(
      { topic: "everyday kurtis", niche: "fashion", keywords: [], count: 5, categoryId: "fashion-daily-wear", format: "top5" },
      0
    );
    assert.match(copy.title, /^Top 5 /);
  });
});

describe("Amazon report CSV import parser", () => {
  const csv = [
    "Date,Tracking ID,ASIN,Product,Clicks,Orders,Earnings",
    '2026-12-01,yourname-21,B0CXYZ1234,"Widget, Deluxe",120,2,"₹499.00"',
    "2026-12-02,yourname-21,B0CXYZ1235,Gadget,30,1,\"₹250.50\"",
  ].join("\n");

  it("parses rows, quoted commas and currency-symbol totals, without inventing data", () => {
    const parsed = parseAmazonReport(csv);
    assert.equal(parsed.rows.length, 2);
    assert.equal(parsed.rows[0].product, "Widget, Deluxe");
    assert.equal(parsed.totals.clicks, 150);
    assert.equal(parsed.totals.orders, 3);
    assert.equal(parsed.totals.earnings, 749.5);
    assert.equal(parsed.currencySymbol, "₹");
  });

  it("returns no rows for junk input", () => {
    assert.equal(parseAmazonReport("not a report").rows.length, 0);
  });
});
