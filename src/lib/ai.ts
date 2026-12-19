import { randomUUID } from "crypto";
import { writeFileSync } from "fs";
import path from "path";
import { applyTagToUrl, buildAffiliateUrl, isAmazonUrl, withDisclosure } from "./amazon";
import { ensureGeneratedImage, generatedDir, getDb, ownerId, saveDb, audit } from "./store";
import { mockPinSvg, renderPinPng } from "./image";
import { formatLabel, getCategory, getDepartment } from "./categories";
import type { GenerateBrief, ImageAsset, Pin } from "./types";

/**
 * AI provider abstraction.
 *
 * - `mock`   (default): local copy templates + locally rendered 1000×1500 SVG
 *             pin images. Runs anywhere with zero keys — this is what powers
 *             the demo and all automated tests/CI.
 * - `openai` (AI_PROVIDER=openai + OPENAI_API_KEY): real text via Chat
 *             Completions (JSON mode) and real images via Images API.
 *             Code-complete but only exercised when you supply a key.
 */

export function aiProviderName(): string {
  return (process.env.AI_PROVIDER || "mock").toLowerCase();
}

export function getAiStatus() {
  const provider = aiProviderName();
  return {
    provider,
    hasApiKey: Boolean(process.env.OPENAI_API_KEY),
    textModel: process.env.OPENAI_TEXT_MODEL || "gpt-4o-mini",
    imageModel: process.env.OPENAI_IMAGE_MODEL || "gpt-image-1",
  };
}

const NICHE_POOL: Record<string, string[]> = {
  home: ["cozy home", "small spaces", "budget decorating", "interior ideas", "weekend projects"],
  food: ["easy recipes", "weeknight dinners", "one pan meals", "meal prep", "15 minute meals"],
  travel: ["travel hacks", "budget travel", "packing tips", "hidden gems", "weekend trips"],
  fashion: ["outfit ideas", "style tips", "capsule wardrobe", "everyday looks"],
  fitness: ["beginner workouts", "healthy habits", "morning routines", "home fitness"],
  business: ["productivity", "side hustles", "marketing tips", "creator economy"],
  diy: ["diy projects", "crafts", "upcycling", "handmade gifts", "weekend crafts"],
  tech: ["phone accessories", "desk setup", "creator gear", "study gadgets", "ai tools"],
  lifestyle: ["room decoration", "home organization", "study setup", "stationery", "productivity"],
  shopping: ["shopping finds", "best sellers", "gift ideas", "everyday essentials"],
  generic: ["ideas", "inspiration", "tips and tricks", "everyday life"],
};

const STOPWORDS = new Set(["the", "a", "an", "for", "of", "to", "in", "on", "and", "with", "your", "you", "how", "easy", "best", "ideas", "idea"]);

export function normalizeKeywords(raw: string[], topic: string, niche: string): string[] {
  const out: string[] = [];
  const push = (k: string) => {
    const v = k.toLowerCase().trim().replace(/\s+/g, " ").slice(0, 40);
    if (v && !out.includes(v) && out.length < 12) out.push(v);
  };
  raw.forEach(push);
  topic
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w))
    .forEach(push);
  (NICHE_POOL[niche] || NICHE_POOL.generic).forEach(push);
  return out;
}

function titleCase(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function mockCopy(brief: GenerateBrief, variation: number) {
  const topic = brief.topic.trim();
  const T = titleCase(topic);
  const fmtTitles: Record<string, string[]> = {
    top5: [`Top 5 ${T} Worth Trying`, `5 ${T} Picks You'll Love`, `Best 5: ${T} (Handpicked)`],
    top10: [`Top 10 ${T} Ideas to Save`, `10 ${T} Picks Worth a Look`, `The Ultimate 10: ${T}`],
    comparison: [`${T}: Which Is Better?`, `${T} Compared — How to Choose`, `${T} Showdown: Pros, Cons and Picks`],
    tutorial: [`How to Start With ${T} (Step by Step)`, `${T} Tutorial: A Simple Plan`, `Do ${T} Right: Beginner Tutorial`],
    educational: [`${T} Explained: Tips and Mistakes to Avoid`, `What to Know About ${T}`, `${T} 101: Simple Guide`],
    outfit_inspiration: [`${T} Outfit Ideas You'll Love`, `Ways to Wear: ${T}`, `${T} Looks to Recreate`],
    collection: [`${T} Collection: Ideas to Save`, `Best ${T} Ideas in One Place`, `${T} Inspiration Board`],
  };
  const titles = fmtTitles[brief.format || ""] || [
    `${T}: Ideas Worth Saving`,
    `The Beginner's Guide to ${T}`,
    `${T} — Tips, Photos and How-To`,
    `Everything You Need for ${T}`,
    `${T}: A Simple Plan That Works`,
    `Try This: ${T} Made Easy`,
  ];
  const audience = brief.audience?.trim();
  const tone = brief.tone?.trim() || "friendly and practical";
  const descriptions = [
    `Start here: a ${tone} guide to ${topic}${audience ? `, written for ${audience}` : ""}. Step-by-step ideas, honest tips and photos that make it easy to copy today${brief.linkUrl ? " — full details at the link" : ""}.`,
    `Everything you need for ${topic} in one place — the mistakes to avoid, the shortcuts that actually work, and a simple plan you can follow this week${audience ? ` (perfect if you're ${audience})` : ""}.`,
    `Save-worthy ${topic} ideas with clear steps and real-life tips. Written to be ${tone}, with a checklist you can come back to whenever you need it.`,
  ];
  const title = (titles[variation % titles.length] || titles[0]).slice(0, 100);
  const description = (descriptions[variation % descriptions.length] || descriptions[0]).slice(0, 800);
  const altText = `Visual inspiration for ${topic}, showing ideas and examples in a bright, easy-to-follow layout.`.slice(0, 500);
  return { title, description, altText };
}

async function openAiCopy(brief: GenerateBrief, variation: number) {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.OPENAI_TEXT_MODEL || "gpt-4o-mini",
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "You write Pinterest pin copy. Reply with JSON only: {\"title\": string <=100 chars, \"description\": string <=800 chars, \"alt_text\": string <=500 chars, \"keywords\": string[] up to 10}. Titles must be specific and save-worthy, no clickbait.",
        },
        {
          role: "user",
          content: `Topic: ${brief.topic}\nNiche: ${brief.niche}\nCategory: ${getCategory(brief.categoryId)?.label || "general"}\nFormat: ${formatLabel(brief.format)}\nAudience: ${brief.audience || "general"}\nTone: ${brief.tone || "friendly"}\nSeed keywords: ${brief.keywords.join(", ")}\nVariation: ${variation + 1} (make it distinct from typical versions)`,
        },
      ],
    }),
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error(`OpenAI text API ${res.status}`);
  const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const parsed = JSON.parse(json.choices?.[0]?.message?.content || "{}");
  return {
    title: String(parsed.title || "").slice(0, 100),
    description: String(parsed.description || "").slice(0, 800),
    altText: String(parsed.alt_text || "").slice(0, 500),
    keywords: Array.isArray(parsed.keywords) ? parsed.keywords.map(String) : [],
  };
}

export interface CopyResult {
  title: string;
  description: string;
  altText: string;
  keywords: string[];
  provider: string;
  model: string | null;
  warnings: string[];
}

export async function generateCopy(brief: GenerateBrief, variation: number): Promise<CopyResult> {
  const category = getCategory(brief.categoryId);
  const keywords = normalizeKeywords([...brief.keywords, ...(category?.keywords || [])], brief.topic, brief.niche);
  if (aiProviderName() === "openai" && process.env.OPENAI_API_KEY) {
    try {
      const r = await openAiCopy(brief, variation);
      if (r.title && r.description) {
        return {
          ...r,
          keywords: normalizeKeywords([...r.keywords, ...keywords], brief.topic, brief.niche),
          provider: "openai",
          model: process.env.OPENAI_TEXT_MODEL || "gpt-4o-mini",
          warnings: [],
        };
      }
      throw new Error("OpenAI returned incomplete copy");
    } catch (e) {
      return {
        ...mockCopy(brief, variation),
        keywords,
        provider: "mock (OpenAI fallback)",
        model: null,
        warnings: [`OpenAI copy generation failed and mock copy was used: ${e instanceof Error ? e.message : String(e)}`],
      };
    }
  }
  return {
    ...mockCopy(brief, variation),
    keywords,
    provider: "mock",
    model: "pinpilot-copy-v1",
    warnings: aiProviderName() === "openai" ? ["OPENAI_API_KEY is not set — mock copy used."] : [],
  };
}

export async function generateImageAsset(input: {
  title: string;
  topic: string;
  keywords: string[];
  style?: string;
  seed: number;
  /** Real product photo (owner-supplied URL) to feature in the pin image. */
  productImageUrl?: string | null;
}): Promise<ImageAsset> {
  const id = `asset-${randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();

  if (aiProviderName() === "openai" && process.env.OPENAI_API_KEY) {
    try {
      const res = await fetch("https://api.openai.com/v1/images/generations", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: process.env.OPENAI_IMAGE_MODEL || "gpt-image-1",
          prompt: `Vertical Pinterest pin image (2:3 portrait) about "${input.topic}". ${input.style || "Bright, clean,highly saveable social-media photo style."} Headline text: "${input.title}". No watermarks.`,
          size: "1024x1536",
          n: 1,
        }),
        signal: AbortSignal.timeout(120000),
      });
      if (!res.ok) throw new Error(`OpenAI image API ${res.status}`);
      const json = (await res.json()) as { data?: Array<{ b64_json?: string; url?: string }> };
      const item = json.data?.[0];
      if (item?.b64_json) {
        const file = `${id}.png`;
        writeFileSync(path.join(generatedDir(), file), Buffer.from(item.b64_json, "base64"));
        return {
          id, userId: ownerId(), kind: "ai_generated", provider: "openai",
          model: process.env.OPENAI_IMAGE_MODEL || "gpt-image-1",
          prompt: input.topic, url: `/generated/${file}`, mime: "image/png",
          width: 1024, height: 1536, sizeBytes: Buffer.byteLength(item.b64_json, "base64"), createdAt: now,
        };
      }
      if (item?.url) {
        return {
          id, userId: ownerId(), kind: "ai_generated", provider: "openai",
          model: process.env.OPENAI_IMAGE_MODEL || "gpt-image-1",
          prompt: input.topic, url: item.url, mime: "image/png",
          width: 1024, height: 1536, sizeBytes: 0, createdAt: now,
        };
      }
      throw new Error("OpenAI returned no image data");
    } catch {
      // fall through to the local renderer
    }
  }

  // Prefer a clear 1000×1500 PNG (Pinterest-ready; uses the real product
  // photo when one was supplied). SVG template remains the fallback.
  const png = await renderPinPng({
    title: input.title,
    topic: input.topic,
    keywords: input.keywords,
    seed: input.seed,
    productImageUrl: input.productImageUrl || undefined,
  });
  if (png) {
    const pngFile = `${id}.png`;
    writeFileSync(path.join(generatedDir(), pngFile), png);
    return {
      id, userId: ownerId(), kind: "mock_generated", provider: "mock", model: "pinpilot-png-v1",
      prompt: `${input.topic} (${input.style || "default style"})`,
      url: `/generated/${pngFile}`, mime: "image/png", width: 1000, height: 1500,
      sizeBytes: png.length, createdAt: now,
    };
  }

  const filename = `${id}.svg`;
  ensureGeneratedImage(filename, mockPinSvg({ title: input.title, topic: input.topic, keywords: input.keywords, seed: input.seed }));
  return {
    id, userId: ownerId(), kind: "mock_generated", provider: "mock", model: "pinpilot-svg-v1",
    prompt: `${input.topic} (${input.style || "default style"})`,
    url: `/generated/${filename}`, mime: "image/svg+xml", width: 1000, height: 1500,
    sizeBytes: 20000, createdAt: now,
  };
}

/**
 * Creates `brief.count` pins in `pending_review` (never directly publishable —
 * a human must approve). Mutates the passed db; caller persists with saveDb.
 */
export async function createPinsFromBrief(
  db: ReturnType<typeof getDb>,
  brief: GenerateBrief,
  actor = "owner@pinpilot.local"
): Promise<Pin[]> {
  const created: Pin[] = [];
  const count = Math.max(1, Math.min(10, brief.count || 1));
  const batchId = randomUUID().slice(0, 6);
  for (let i = 0; i < count; i++) {
    const copy = await generateCopy(brief, i + Math.floor(Math.random() * 3));
    const category = getCategory(brief.categoryId);
    // Resolve the pin destination and prepend the required affiliate disclosure.
    let linkUrl = brief.linkUrl || null;
    let finalDescription = copy.description;
    const dest = brief.destinationType;
    if (brief.affiliateProductId) {
      const product = db.affiliateProducts.find((p) => p.id === brief.affiliateProductId);
      if (product && dest === "amazon_direct") {
        linkUrl = buildAffiliateUrl({
          marketplace: product.marketplace,
          asin: product.asin,
          trackingId: db.amazon?.enabled ? db.amazon.trackingId : null,
          subId: `pinpilot-${product.slug.slice(0, 24)}-${i + 1}`,
        });
      } else if (product) {
        linkUrl = `/p/${product.slug}`;
      }
    } else if (brief.applyAmazonTag && linkUrl && isAmazonUrl(linkUrl) && db.amazon?.enabled && db.amazon.trackingId) {
      linkUrl = applyTagToUrl(linkUrl, db.amazon.trackingId, `pinpilot-${brief.niche || "pin"}-${batchId}-${i + 1}`);
    }
    const isAmazonDest =
      dest === "amazon_landing" ||
      dest === "amazon_direct" ||
      Boolean(linkUrl && (linkUrl.startsWith("/p/") || isAmazonUrl(linkUrl)));
    if (isAmazonDest) {
      finalDescription = withDisclosure(copy.description, {
        enabled: db.amazon?.disclosureEnabled ?? true,
        disclosureText: db.amazon?.disclosureText,
      });
    }
    const asset = await generateImageAsset({
      title: copy.title,
      topic: brief.topic,
      keywords: copy.keywords,
      style: brief.imageStyle,
      seed: Date.now() % 100000 + i * 131,
      productImageUrl: brief.affiliateProductId
        ? db.affiliateProducts.find((p) => p.id === brief.affiliateProductId)?.imageUrl || null
        : null,
    });
    db.imageAssets.unshift(asset);
    const now = new Date().toISOString();
    const pin: Pin = {
      id: `pin-${randomUUID().slice(0, 12)}`,
      userId: ownerId(),
      connectionId: brief.connectionId ?? db.connections.find((c) => c.status === "connected")?.id ?? null,
      boardId:
        brief.boardId ??
        (category
          ? db.boards.find((b) => b.name.toLowerCase() === category.suggestedBoard.toLowerCase())?.id ?? null
          : null) ??
        db.boards[0]?.id ?? null,
      title: copy.title,
      description: finalDescription,
      altText: copy.altText,
      linkUrl,
      keywords: copy.keywords,
      hashtags: copy.keywords.map((k) => k.replace(/[^a-z0-9]/gi, "")).filter(Boolean).slice(0, 10),
      taxonomy: category
        ? { departmentId: category.departmentId, categoryId: category.id, label: category.label }
        : null,
      format: brief.format || category?.formats[0] || "product_recommendation",
      affiliateProductId: brief.affiliateProductId || null,
      imageAssetId: asset.id,
      imageUrl: asset.url,
      status: "pending_review",
      ai: {
        provider: copy.provider,
        model: copy.model,
        prompt: `Create Pinterest pin(s) about ${brief.topic} for ${brief.niche}${category ? ` — ${getDepartment(category.departmentId)?.label} / ${category.label}` : ""} [${formatLabel(brief.format || category?.formats[0])}]`,
        topic: brief.topic,
        niche: category ? getDepartment(category.departmentId)?.niche || brief.niche : brief.niche,
        generatedAt: now,
        warnings: copy.warnings.length ? copy.warnings : undefined,
      },
      reviewedBy: null,
      reviewedAt: null,
      rejectionReason: null,
      scheduledAt: null,
      publishedAt: null,
      pinterestPinId: null,
      pinterestPinUrl: null,
      publishAttempts: 0,
      nextRetryAt: null,
      lastError: null,
      metrics: { impressions: 0, saves: 0, outboundClicks: 0 },
      approvedSnapshotHash: null,
      createdAt: now,
      updatedAt: now,
    };
    db.pins.unshift(pin);
    created.push(pin);
    audit(db, "pin.generated", "pin", pin.id, { provider: copy.provider, topic: brief.topic });
  }
  void actor;
  return created;
}

export async function regenerateCopyForPin(pinId: string): Promise<Pin | null> {
  const db = getDb();
  const pin = db.pins.find((p) => p.id === pinId);
  if (!pin) return null;
  const copy = await generateCopy(
    { topic: pin.ai.topic, niche: pin.ai.niche, keywords: pin.keywords, linkUrl: pin.linkUrl, count: 1, categoryId: pin.taxonomy?.categoryId || undefined, format: pin.format },
    Math.floor(Math.random() * 6)
  );
  pin.title = copy.title;
  pin.description =
    pin.linkUrl && (pin.linkUrl.startsWith("/p/") || isAmazonUrl(pin.linkUrl))
      ? withDisclosure(copy.description, {
          enabled: db.amazon?.disclosureEnabled ?? true,
          disclosureText: db.amazon?.disclosureText,
        })
      : copy.description;
  pin.altText = copy.altText;
  pin.keywords = copy.keywords;
  pin.ai.provider = copy.provider;
  pin.ai.model = copy.model;
  pin.ai.generatedAt = new Date().toISOString();
  pin.ai.warnings = copy.warnings.length ? copy.warnings : undefined;
  pin.updatedAt = new Date().toISOString();
  // Any content change invalidates a prior approval — back to review.
  if (["approved", "scheduled"].includes(pin.status)) {
    pin.status = "pending_review";
    pin.approvedSnapshotHash = null;
    pin.scheduledAt = null;
  }
  audit(db, "pin.copy_regenerated", "pin", pin.id, { provider: copy.provider });
  saveDb(db);
  return pin;
}

export async function regenerateImageForPin(pinId: string): Promise<Pin | null> {
  const db = getDb();
  const pin = db.pins.find((p) => p.id === pinId);
  if (!pin) return null;
  const asset = await generateImageAsset({
    title: pin.title,
    topic: pin.ai.topic,
    keywords: pin.keywords,
    seed: Date.now() % 100000,
    productImageUrl: pin.affiliateProductId
      ? db.affiliateProducts.find((p) => p.id === pin.affiliateProductId)?.imageUrl || null
      : null,
  });
  db.imageAssets.unshift(asset);
  pin.imageAssetId = asset.id;
  pin.imageUrl = asset.url;
  pin.updatedAt = new Date().toISOString();
  if (["approved", "scheduled"].includes(pin.status)) {
    pin.status = "pending_review";
    pin.approvedSnapshotHash = null;
    pin.scheduledAt = null;
  }
  audit(db, "pin.image_regenerated", "pin", pin.id, { provider: asset.provider });
  saveDb(db);
  return pin;
}
