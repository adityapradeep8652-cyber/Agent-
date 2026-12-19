import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CATEGORIES, DEPARTMENTS, PIN_FORMATS, getCategory } from "../src/lib/categories";

describe("content taxonomy", () => {
  it("has the three business departments", () => {
    assert.deepEqual(DEPARTMENTS.map((d) => d.id), ["fashion", "tech", "lifestyle"]);
  });

  it("primary department covers all seven fashion categories", () => {
    const fashion = CATEGORIES.filter((c) => c.departmentId === "fashion").map((c) => c.id);
    assert.deepEqual(fashion, [
      "fashion-daily-wear", "fashion-party-wear", "fashion-jewellery", "fashion-watches",
      "fashion-bags-accessories", "fashion-footwear", "fashion-girls",
    ]);
  });

  it("every category is complete and internally consistent", () => {
    const deptIds = new Set(DEPARTMENTS.map((d) => d.id));
    const formatIds = new Set(PIN_FORMATS.map((f) => f.id));
    for (const c of CATEGORIES) {
      assert.ok(deptIds.has(c.departmentId), `${c.id}: department`);
      assert.ok(c.keywords.length >= 3, `${c.id}: keywords`);
      assert.ok(c.examples.length >= 1, `${c.id}: examples`);
      assert.ok(c.suggestedBoard.length > 0, `${c.id}: board`);
      assert.ok(c.formats.every((f) => formatIds.has(f)), `${c.id}: formats`);
    }
    assert.equal(new Set(CATEGORIES.map((c) => c.id)).size, CATEGORIES.length, "unique ids");
  });

  it("girls' fashion carries the age-appropriate safeguard", () => {
    const girls = getCategory("fashion-girls");
    assert.ok(girls?.note?.includes("Age-appropriate"));
  });

  it("jewellery keywords cover the required product types", () => {
    const kw = getCategory("fashion-jewellery")!.keywords.join(" ");
    for (const term of ["necklaces", "earrings", "bracelets", "rings", "anklets"]) {
      assert.ok(kw.includes(term), term);
    }
  });
});
