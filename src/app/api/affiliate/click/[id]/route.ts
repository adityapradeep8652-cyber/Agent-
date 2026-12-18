import { NextResponse } from "next/server";
import { buildAffiliateUrl } from "@/lib/amazon";
import { audit, getDb, mutate } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Tracked outbound redirect: counts the click, then sends the shopper to
 * Amazon through your tagged Special Link (tag + ascsubid preserved).
 * Commission attribution itself happens on Amazon's side via the tag.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const target = mutate((db) => {
    const product = db.affiliateProducts.find((p) => p.id === id);
    if (!product) return null;
    product.clicks += 1;
    product.updatedAt = new Date().toISOString();
    audit(db, "amazon.affiliate_click", "affiliate_product", product.id, { asin: product.asin }, "landing-page");
    const configured = Boolean(db.amazon?.enabled && db.amazon.trackingId);
    return configured
      ? buildAffiliateUrl({
          marketplace: product.marketplace,
          asin: product.asin,
          trackingId: db.amazon.trackingId,
          subId: `pinpilot-${product.slug.slice(0, 24)}`,
        })
      : product.affiliateUrl || product.productUrl;
  });
  if (!target) return NextResponse.json({ error: "Product not found" }, { status: 404 });
  return NextResponse.redirect(target, 302);
}
