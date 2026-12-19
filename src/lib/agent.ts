import { hasTag } from "./amazon";
import { getCategory } from "./categories";
import { isDemoProduct } from "./studio";
import type { AffiliateProduct } from "./types";

/**
 * Studio Agent research (pure).
 *
 * The agent researches the owner's *saved* catalogue — it cannot and does
 * not browse Amazon live (no scraping; the official Creators API requires
 * eligibility: final Associates acceptance + 10 qualifying sales/30 days).
 * Picks are ranked transparently: keyword/category match first, then
 * verified affiliate link, product photo, and proven clicks. Demo/sample
 * records are deprioritised and always labelled in the reason.
 */

export interface AgentPick {
  product: AffiliateProduct;
  score: number;
  reasons: string[];
}

export interface AgentResearchOptions {
  query?: string;
  categoryId?: string | null;
}

export function rankProductsForAgent(
  products: AffiliateProduct[],
  opts: AgentResearchOptions = {},
): AgentPick[] {
  const terms = (opts.query || "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2);
  const hasFilter = terms.length > 0 || Boolean(opts.categoryId);
  const picks: AgentPick[] = [];

  for (const product of products) {
    if (opts.categoryId && (product.categoryId || null) !== opts.categoryId) continue;
    const category = getCategory(product.categoryId);
    const reasons: string[] = [];
    let matchScore = 0;

    for (const term of terms) {
      if (product.name.toLowerCase().includes(term)) {
        matchScore += 4;
        reasons.push(`Name matches “${term}”`);
      }
      if ((category?.label || "").toLowerCase().includes(term)) {
        matchScore += 3;
        reasons.push(`Category “${category?.label}” matches`);
      }
      if ((product.blurb || "").toLowerCase().includes(term)) {
        matchScore += 2;
        reasons.push(`Notes match “${term}”`);
      }
      if (product.asin.toLowerCase() === term) {
        matchScore += 8;
        reasons.push("Exact ASIN match");
      }
    }
    if (opts.categoryId) {
      matchScore += 3;
      reasons.push(category ? `In category ${category.label}` : "In selected category");
    }
    if (hasFilter && matchScore <= 0) continue;

    let score = matchScore;
    if (hasTag(product.affiliateUrl)) {
      score += 3;
      reasons.push("Affiliate link verified (your tag saved)");
    }
    if (product.imageUrl) {
      score += 2;
      reasons.push("Has a real product photo");
    }
    if (product.clicks > 0) {
      score += Math.min(5, product.clicks / 10);
      reasons.push(`${product.clicks} click(s) already tracked`);
    }
    if (isDemoProduct(product)) {
      score -= 20;
      reasons.push("Demo record — add your real product for better picks");
    }
    picks.push({ product, score, reasons });
  }

  picks.sort((a, b) => b.score - a.score || b.product.clicks - a.product.clicks || a.product.name.localeCompare(b.product.name));
  return picks;
}
