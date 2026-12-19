import { DEFAULT_DISCLOSURE, hasTag, isAmazonUrl, withDisclosure } from "./amazon";
import type { AffiliateProduct, Pin } from "./types";

/**
 * Ready-to-Post Studio helpers (pure — shared by server pages, client
 * components and tests). Studio posts are regular Pins; the studio status
 * is derived from the normal pin state plus the manual-publish marker, so
 * the existing approval/scheduling pipeline is untouched.
 */

export type StudioStatus =
  | "researching"
  | "image_generated"
  | "content_ready"
  | "approved"
  | "published_manually";

export const STUDIO_STATUSES: StudioStatus[] = [
  "researching",
  "image_generated",
  "content_ready",
  "approved",
  "published_manually",
];

export const STUDIO_STATUS_LABELS: Record<StudioStatus, string> = {
  researching: "Researching",
  image_generated: "Image generated",
  content_ready: "Content ready",
  approved: "Approved",
  published_manually: "Published manually",
};

/** Derives the studio workflow status from the pin's normal state. */
export function studioStatusOf(pin: Pin): StudioStatus {
  if (pin.manualPublishedAt) return "published_manually";
  if (pin.status === "approved" || pin.status === "scheduled") return "approved";
  if (pin.status === "pending_review") return "content_ready";
  if (pin.imageAssetId || pin.imageUrl) return "image_generated";
  return "researching";
}

export function hashtagsFromKeywords(keywords: string[]): string {
  return keywords
    .map((k) => "#" + k.trim().replace(/[^a-zA-Z0-9]+/g, ""))
    .filter((h) => h.length > 1)
    .join(" ");
}

/** Sample/demo catalogue records seeded by the app itself (never real products). */
export function isDemoProduct(p: Pick<AffiliateProduct, "id" | "asin">): boolean {
  return p.id.startsWith("prod-seed-") || p.asin === "B0EXAMPLE1";
}

export type ProductLinkStatus = "verified" | "untagged" | "missing" | "demo";

export const PRODUCT_LINK_LABELS: Record<ProductLinkStatus, string> = {
  verified: "Affiliate link verified ✓",
  untagged: "Link has no tracking tag",
  missing: "No affiliate link yet",
  demo: "Demo record — not a real product",
};

/**
 * Verification state of a product's affiliate destination link.
 * `verified` means the saved link actually contains a `tag=` parameter —
 * derived from the stored URL, never invented.
 */
export function productLinkStatus(
  p: AffiliateProduct,
  _trackingConfigured: boolean,
): ProductLinkStatus {
  if (isDemoProduct(p)) return "demo";
  if (hasTag(p.affiliateUrl)) return "verified";
  if (p.affiliateUrl) return "untagged";
  return "missing";
}

export function searchProducts<T extends Pick<AffiliateProduct, "name" | "asin" | "categoryId">>(
  products: T[],
  query: string,
  categoryId: string,
): T[] {
  const needle = query.trim().toLowerCase();
  return products.filter((p) => {
    if (categoryId && categoryId !== "all" && (p.categoryId || null) !== categoryId) return false;
    if (!needle) return true;
    return (
      p.name.toLowerCase().includes(needle) ||
      p.asin.toLowerCase().includes(needle)
    );
  });
}

export interface PinPackageData {
  title: string;
  description: string;
  keywords: string[];
  productName?: string | null;
  asin?: string | null;
  destinationUrl?: string | null;
  boardName?: string | null;
  disclosure?: string | null;
}

/**
 * Builds the exact copy-&-paste package for manual Pinterest posting.
 * The Amazon disclosure is prepended to the description when the
 * destination is an Amazon URL (never duplicated). No prices, ratings or
 * specs are ever added — only fields that exist on the pin/product.
 */
export function buildPinPackage(d: PinPackageData): string {
  const disclosure = (d.disclosure || "").trim() || DEFAULT_DISCLOSURE;
  const isAmazonDest = Boolean(d.destinationUrl && isAmazonUrl(d.destinationUrl));
  const description = withDisclosure(d.description, {
    enabled: isAmazonDest,
    disclosureText: disclosure,
  });
  return [
    "TITLE:",
    d.title,
    "",
    "DESCRIPTION:",
    description,
    "",
    "KEYWORDS:",
    d.keywords.join(", "),
    "",
    "HASHTAGS:",
    hashtagsFromKeywords(d.keywords),
    "",
    "PRODUCT:",
    d.productName || "—",
    "",
    "ASIN:",
    d.asin || "—",
    "",
    "AFFILIATE DISCLOSURE:",
    disclosure,
    "",
    "DESTINATION LINK:",
    d.destinationUrl || "—",
    "",
    "BOARD:",
    d.boardName || "—",
  ].join("\n");
}
