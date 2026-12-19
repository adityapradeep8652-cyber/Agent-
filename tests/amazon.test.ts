import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyTagToUrl,
  buildAffiliateUrl,
  extractAsin,
  hasTag,
  isAmazonUrl,
  validateTrackingId,
  withDisclosure,
} from "../src/lib/amazon";

describe("amazon utils", () => {
  it("extracts ASIN from product URLs and bare ASINs", () => {
    assert.equal(extractAsin("https://www.amazon.in/dp/B0CXYZ1234/ref=sr_1_1"), "B0CXYZ1234");
    assert.equal(extractAsin("https://www.amazon.in/gp/product/B07FZ8S74R"), "B07FZ8S74R");
    assert.equal(extractAsin("b0cxyz1234"), "B0CXYZ1234");
    assert.equal(extractAsin("https://example.com/nope"), null);
  });

  it("builds tagged Special Links with tag + ascsubid", () => {
    const url = buildAffiliateUrl({ marketplace: "www.amazon.in", asin: "B0CXYZ1234", trackingId: "yourname-21", subId: "pinpilot-test" });
    const u = new URL(url);
    assert.equal(u.hostname, "www.amazon.in");
    assert.equal(u.pathname, "/dp/B0CXYZ1234");
    assert.equal(u.searchParams.get("tag"), "yourname-21");
    assert.equal(u.searchParams.get("ascsubid"), "pinpilot-test");
    assert.equal(hasTag(url), true);
  });

  it("applies/replaces tag on existing URLs (no duplicate tag params)", () => {
    const out = applyTagToUrl("https://www.amazon.in/dp/B0CXYZ1234?tag=someoneelse-21&ref=sr", "yourname-21", "pinpilot-x");
    const u = new URL(out);
    assert.equal(u.searchParams.getAll("tag").length, 1);
    assert.equal(u.searchParams.get("tag"), "yourname-21");
    assert.equal(isAmazonUrl(out), true);
    assert.equal(isAmazonUrl("https://example.com/dp/B0CXYZ1234"), false);
  });

  it("prepends the required disclosure once, within Pinterest limits", () => {
    const body = "x".repeat(900);
    const out = withDisclosure(body, { enabled: true, disclosureText: "" });
    assert.ok(out.startsWith("Paid link. As an Amazon Associate I earn from qualifying purchases."));
    assert.ok(out.length <= 800);
    const again = withDisclosure(out, { enabled: true, disclosureText: "" });
    assert.equal(again, out); // idempotent
    assert.equal(withDisclosure("hello", { enabled: false }).startsWith("hello"), true);
  });

  it("validates tracking IDs", () => {
    assert.equal(validateTrackingId("yourname-21"), null);
    assert.match(validateTrackingId("bad tag!") || "", /only contain/);
    assert.match(validateTrackingId("") || "", /empty/);
  });
});

import { extractTag } from "../src/lib/amazon";

describe("extractTag (adopting a pasted affiliate link's Tracking ID)", () => {
  it("extracts tag= from a full affiliate URL", () => {
    assert.equal(extractTag("https://www.amazon.in/dp/B0C1234567?tag=student-21&ascsubid=x"), "student-21");
  });
  it("returns null when there is no tag or the URL is invalid", () => {
    assert.equal(extractTag("https://www.amazon.in/dp/B0C1234567"), null);
    assert.equal(extractTag("not a url"), null);
    assert.equal(extractTag(null), null);
    assert.equal(extractTag(""), null);
  });
});
