/**
 * Amazon Associates helpers (pure functions — safe to import from client code).
 *
 * How attribution works: a "Special Link" is an Amazon URL carrying your
 * Associates tracking ID as the `tag` parameter. When a shopper clicks
 * through and buys during the session, Amazon attributes the qualifying
 * purchase to that tag and reports the advertising fee in Associates Central.
 * PiPilot also adds `ascsubid` so each pin/batch can be told apart in reports.
 *
 * Compliance notes baked into this module:
 * - The exact statement Amazon.in requires — "As an Amazon Associate I earn
 *   from qualifying purchases." — is prepended to affiliate pin descriptions
 *   (see withDisclosure), next to a clear "(paid link)" style label.
 * - The recommended destination for a Pin is a landing page on your own
 *   site that carries the disclosure and then the tagged link (see
 *   /p/[slug] and /api/affiliate/click/[id]).
 */

export interface Marketplace {
  domain: string;
  label: string;
}

export const MARKETPLACES: Marketplace[] = [
  { domain: "www.amazon.in", label: "India (amazon.in)" },
  { domain: "www.amazon.com", label: "United States (amazon.com)" },
  { domain: "www.amazon.co.uk", label: "UK (amazon.co.uk)" },
  { domain: "www.amazon.de", label: "Germany (amazon.de)" },
  { domain: "www.amazon.fr", label: "France (amazon.fr)" },
  { domain: "www.amazon.it", label: "Italy (amazon.it)" },
  { domain: "www.amazon.es", label: "Spain (amazon.es)" },
  { domain: "www.amazon.ca", label: "Canada (amazon.ca)" },
  { domain: "www.amazon.com.au", label: "Australia (amazon.com.au)" },
  { domain: "www.amazon.co.jp", label: "Japan (amazon.co.jp)" },
  { domain: "www.amazon.com.br", label: "Brazil (amazon.com.br)" },
];

export const AMAZON_HOST_RE = /(^|\.)amazon\.[a-z.]+$/i;
export const DEFAULT_DISCLOSURE = "Paid link. As an Amazon Associate I earn from qualifying purchases.";
const ASIN_RE = /\b(B0[A-Z0-9]{8})\b/i;

export function isAmazonUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    return AMAZON_HOST_RE.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

export function extractAsin(input: string): string | null {
  const trimmed = (input || "").trim();
  if (/^B0[A-Z0-9]{8}$/i.test(trimmed)) return trimmed.toUpperCase();
  const match = trimmed.match(ASIN_RE);
  return match ? match[1].toUpperCase() : null;
}

export function marketplaceOf(url: string | null | undefined, fallback: string): string {
  if (url) {
    try {
      const host = new URL(url).hostname;
      if (AMAZON_HOST_RE.test(host)) return host;
    } catch {
      // fall through
    }
  }
  return fallback || "www.amazon.in";
}

export function canonicalProductUrl(marketplace: string, asin: string): string {
  return `https://${marketplace}/dp/${asin.toUpperCase()}`;
}

/** Builds the tagged Special Link for a product on a marketplace. */
export function buildAffiliateUrl(opts: {
  marketplace: string;
  asin: string;
  trackingId?: string | null;
  subId?: string | null;
}): string {
  const url = new URL(canonicalProductUrl(opts.marketplace, opts.asin));
  if (opts.trackingId) url.searchParams.set("tag", opts.trackingId);
  if (opts.subId) url.searchParams.set("ascsubid", opts.subId);
  return url.toString();
}

/** Adds/replaces the `tag` (and optional ascsubid) on an existing Amazon URL. */
export function applyTagToUrl(url: string, trackingId: string, subId?: string): string {
  const parsed = new URL(url);
  parsed.searchParams.set("tag", trackingId);
  if (subId) parsed.searchParams.set("ascsubid", subId);
  return parsed.toString();
}

export function hasTag(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    return Boolean(new URL(url).searchParams.get("tag"));
  } catch {
    return false;
  }
}

/** Extracts the `tag=` value from an Amazon URL, if present. */
export function extractTag(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).searchParams.get("tag");
  } catch {
    return null;
  }
}

/** Validates a tracking ID / tag (e.g. `yourname-21` for amazon.in). */
export function validateTrackingId(tag: string): string | null {
  const t = tag.trim();
  if (!t) return "Tracking ID is empty.";
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(t)) {
    return "Tracking ID may only contain letters, numbers, hyphens and underscores.";
  }
  return null;
}

/**
 * Ensures the Amazon-required disclosure sits at the START of the pin
 * description (conspicuous, in the same medium as the recommendation),
 * respecting Pinterest's 800-character description limit.
 */
export function withDisclosure(
  description: string,
  opts: { enabled: boolean; disclosureText?: string | null }
): string {
  if (!opts.enabled) return description.slice(0, 800);
  const line = (opts.disclosureText || "").trim() || DEFAULT_DISCLOSURE;
  if (description.includes(line)) return description.slice(0, 800);
  const budget = Math.max(0, 800 - line.length - 2);
  const body = description.slice(0, budget).trim();
  return `${line}\n\n${body}`.slice(0, 800);
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "product";
}
