import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "fs";
import path from "path";
import { contentHash, encryptSecret } from "./crypto";
import { mockPinSvg } from "./image";
import type { Db, Pin, PinStatus } from "./types";

/**
 * Standalone data store (JSON file, atomic writes).
 *
 * This is the zero-config runtime: the whole app runs anywhere with no
 * external database. The Db shape mirrors the production PostgreSQL schema
 * in docs/PRODUCTION.md — swapping this file-backed store for Postgres
 * (Prisma/Drizzle) later only touches this layer, not the domain logic.
 */

const OWNER_ID = "user-owner";
const ACTOR = "owner@pinpilot.local";

function dataFile(): string {
  const configured = process.env.PINPILOT_DATA_FILE || "./data/db.json";
  return path.isAbsolute(configured) ? configured : path.join(process.cwd(), configured);
}

export function generatedDir(): string {
  // Assets live outside public/ (Next.js won't serve files added to public/
  // at runtime in production) and are served by /generated/[file].
  // In production this directory is your S3/R2 bucket + CDN.
  const configured = process.env.PINPILOT_ASSETS_DIR;
  return configured ? path.resolve(process.cwd(), configured) : path.join(process.cwd(), "data", "generated");
}

export function ensureGeneratedImage(filename: string, contents: string): string {
  mkdirSync(generatedDir(), { recursive: true });
  const full = path.join(generatedDir(), filename);
  if (!existsSync(full)) writeFileSync(full, contents, "utf8");
  return `/generated/${filename}`;
}

let cache: Db | null = null;

export function getDb(): Db {
  if (cache) return cache;
  const file = dataFile();
  if (existsSync(file)) {
    try {
      cache = JSON.parse(readFileSync(file, "utf8")) as Db;
      if (migrateDb(cache)) saveDb(cache);
      return cache;
    } catch {
      // Corrupt file: fall through to a fresh seed rather than crashing.
    }
  }
  cache = seedDb();
  saveDb(cache);
  return cache;
}

export function saveDb(db: Db = getDb()): void {
  const file = dataFile();
  mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(db, null, 2), "utf8");
  renameSync(tmp, file);
}

export function mutate<T>(fn: (db: Db) => T): T {
  const db = getDb();
  const result = fn(db);
  saveDb(db);
  return result;
}

export function audit(
  db: Db,
  action: string,
  entityType: string,
  entityId: string,
  metadata: Record<string, unknown> | null = null,
  actor: string = ACTOR
): void {
  db.auditLogs.unshift({
    id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    actor,
    action,
    entityType,
    entityId,
    metadata,
    createdAt: new Date().toISOString(),
  });
  db.auditLogs = db.auditLogs.slice(0, 500);
}

export function ownerId(): string {
  return OWNER_ID;
}

export function defaultPinterestAppConfig(): Db["pinterestAppConfig"] {
  return { mode: "", appId: "", appSecretEnc: "", redirectUri: "", scopes: ["user_accounts:read", "boards:read", "boards:write", "pins:read", "pins:write"] };
}

export function defaultAmazonSettings(): Db["amazon"] {
  return {
    enabled: false,
    trackingId: "",
    marketplace: "www.amazon.in",
    disclosureEnabled: true,
    disclosureText: "Paid link. As an Amazon Associate I earn from qualifying purchases.",
  };
}

export function sampleAffiliateProducts(): Db["affiliateProducts"] {
  const now = new Date().toISOString();
  return [
    {
      id: "prod-seed-1",
      name: "Sample product — replace with your first Amazon pick",
      slug: "sample-product-replace-with-your-first-amazon-pick",
      asin: "B0EXAMPLE1",
      marketplace: "www.amazon.in",
      productUrl: "https://www.amazon.in/dp/B0EXAMPLE1",
      affiliateUrl: "https://www.amazon.in/dp/B0EXAMPLE1",
      imageUrl: null,
      blurb: "Demo listing. Add your Amazon Associates tracking ID in Settings, then add real products from Amazon.in product pages.",
      clicks: 0,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "prod-seed-2",
      name: "Sample kitchen gadget — replace me",
      slug: "sample-kitchen-gadget-replace-me",
      asin: "B0EXAMPLE2",
      marketplace: "www.amazon.in",
      productUrl: "https://www.amazon.in/dp/B0EXAMPLE2",
      affiliateUrl: "https://www.amazon.in/dp/B0EXAMPLE2",
      imageUrl: null,
      blurb: "Second demo listing so the Affiliate page shows multiple products.",
      clicks: 0,
      createdAt: now,
      updatedAt: now,
    },
    ...[
      ["prod-seed-3", "Demo pick — Women's daily kurti set", "fashion-daily-wear"],
      ["prod-seed-4", "Demo pick — Party & festive outfit idea", "fashion-party-wear"],
      ["prod-seed-5", "Demo pick — Festive jewellery set", "fashion-jewellery"],
      ["prod-seed-6", "Demo pick — Women's fashion watch", "fashion-watches"],
      ["prod-seed-7", "Demo pick — Everyday sling bag", "fashion-bags-accessories"],
      ["prod-seed-8", "Demo pick — Comfortable daily footwear", "fashion-footwear"],
      ["prod-seed-9", "Demo pick — Girls' everyday fashion idea", "fashion-girls"],
      ["prod-seed-10", "Demo pick — Useful phone accessory", "tech-phone-accessories"],
      ["prod-seed-11", "Demo pick — Useful everyday gadget", "tech-gadgets"],
      ["prod-seed-12", "Demo pick — Desk accessory upgrade", "tech-desk"],
      ["prod-seed-13", "Demo pick — Room decoration accent", "lifestyle-room-decoration"],
      ["prod-seed-14", "Demo pick — Study setup accessory", "lifestyle-study-setups"],
      ["prod-seed-15", "Demo pick — Home organization helper", "lifestyle-home-organization"],
    ].map(([id, name, categoryId], i) => {
      const n = String(i + 3).padStart(4, "0");
      const asin = `B0DEMO${n}`;
      return {
        id,
        name,
        slug: id,
        asin,
        categoryId,
        marketplace: "www.amazon.in",
        productUrl: `https://www.amazon.in/dp/${asin}`,
        affiliateUrl: `https://www.amazon.in/dp/${asin}`,
        imageUrl: null,
        blurb: "Demo record for agent practice — replace with a real Amazon product whose details you verified on its product page.",
        clicks: 0,
        createdAt: now,
        updatedAt: now,
      };
    }),
  ];
}

/** Fills in fields added after the data file was first written. Returns true if changed. */
function migrateDb(db: Db): boolean {
  let changed = false;
  if (!db.amazon) { db.amazon = defaultAmazonSettings(); changed = true; }
  if (!Array.isArray(db.affiliateProducts)) { db.affiliateProducts = sampleAffiliateProducts(); changed = true; }
  // Demo-catalogue top-up: only when the catalogue is still ALL demo seeds
  // (owner hasn't added real products) — fill to the full 15-record demo set
  // so the Studio Agent has material to research. Real catalogues untouched.
  if (db.affiliateProducts.length > 0 && db.affiliateProducts.every((p) => p.id.startsWith("prod-seed-"))) {
    const have = new Set(db.affiliateProducts.map((p) => p.id));
    for (const seed of sampleAffiliateProducts()) {
      if (!have.has(seed.id)) { db.affiliateProducts.push(seed); changed = true; }
    }
  }
  if (!Array.isArray(db.amazonReportImports)) { db.amazonReportImports = []; changed = true; }
  if (!db.pinterestAppConfig) { db.pinterestAppConfig = defaultPinterestAppConfig(); changed = true; }
  if (!db.pinterestAppConfig.scopes?.length) { db.pinterestAppConfig.scopes = ["user_accounts:read", "boards:read", "boards:write", "pins:read", "pins:write"]; changed = true; }
  if (db.settings && !db.settings.timezone) { db.settings.timezone = "Asia/Kolkata"; changed = true; }
  else if ((db.version ?? 1) < 2 && db.affiliateProducts.length === 0) { db.affiliateProducts = sampleAffiliateProducts(); changed = true; }
  if ((db.version ?? 1) < 2) { db.version = 2; changed = true; }
  // v3: department boards for the taxonomy (mock connections only — live boards come from Pinterest sync)
  if ((db.version ?? 1) < 3) {
    const conn = db.connections.find((c) => c.mode === "mock");
    if (conn) {
      const deptBoards: Array<[string, string, string]> = [
        ["Women's Daily Fashion", "Daily wear, kurtis, college outfits.", "mock-board-fashion-005"],
        ["Party & Festive Outfits", "Party and occasion wear.", "mock-board-party-006"],
        ["Jewellery & Accessories", "Necklaces, earrings, sets and more.", "mock-board-jewellery-007"],
        ["Watches & Bags", "Fashion watches, handbags and sling bags.", "mock-board-watches-008"],
        ["Footwear Picks", "Sneakers, sandals, flats and heels.", "mock-board-footwear-009"],
        ["Girls' Fashion", "Age-appropriate everyday fashion and accessories.", "mock-board-girls-010"],
        ["Tech Gadgets & Desk", "Phone/computer accessories, gadgets, creator gear.", "mock-board-tech-011"],
        ["Study & Room Organization", "Study setups, room decor, stationery, productivity.", "mock-board-study-012"],
      ];
      for (const [name, description, pid] of deptBoards) {
        if (!db.boards.some((b) => b.connectionId === conn.id && b.name.toLowerCase() === name.toLowerCase())) {
          db.boards.push({
            id: `board-${pid.replace("mock-", "")}`, connectionId: conn.id, pinterestBoardId: pid,
            name, description, privacy: "PUBLIC", pinCount: 0, lastSyncedAt: new Date().toISOString(),
          });
          changed = true;
        }
      }
    }
    db.version = 3; changed = true;
  }
  // v4: in-app Pinterest API credentials (must run AFTER v2/v3 migrations above)
  if ((db.version ?? 1) < 4) { db.version = 4; changed = true; }
  return changed;
}

export function snapshotHash(pin: Pick<Pin, "title" | "description" | "altText" | "linkUrl" | "keywords" | "boardId" | "imageAssetId">): string {
  return contentHash(
    [pin.title, pin.description, pin.altText, pin.linkUrl ?? "", pin.keywords.join(","), pin.boardId ?? "", pin.imageAssetId ?? ""].join("|")
  );
}

export function resetDemoData(): Db {
  cache = seedDb();
  saveDb(cache);
  return cache;
}

// ── Seed ────────────────────────────────────────────────────────────────────

function seedDb(): Db {
  const now = Date.now();
  const iso = (offsetMs: number) => new Date(now + offsetMs).toISOString();
  const DAY = 24 * 3600 * 1000;
  const MIN = 60 * 1000;

  const connectionId = "conn-demo";
  const boards: Db["boards"] = [
    { id: "board-home", connectionId, pinterestBoardId: "mock-board-home-001", name: "Home Decor Ideas", description: "Coziness for every room and budget.", privacy: "PUBLIC", pinCount: 128, lastSyncedAt: iso(-2 * 3600 * 1000) },
    { id: "board-food", connectionId, pinterestBoardId: "mock-board-food-002", name: "Easy Weeknight Recipes", description: "Fast dinners with pantry staples.", privacy: "PUBLIC", pinCount: 86, lastSyncedAt: iso(-2 * 3600 * 1000) },
    { id: "board-travel", connectionId, pinterestBoardId: "mock-board-travel-003", name: "Budget Travel Guides", description: "Carry-on only, always.", privacy: "PUBLIC", pinCount: 54, lastSyncedAt: iso(-2 * 3600 * 1000) },
    { id: "board-small", connectionId, pinterestBoardId: "mock-board-small-004", name: "Small Space Living", description: "Big ideas for tiny homes.", privacy: "PUBLIC", pinCount: 71, lastSyncedAt: iso(-2 * 3600 * 1000) },
    { id: "board-fashion-daily", connectionId, pinterestBoardId: "mock-board-fashion-005", name: "Women's Daily Fashion", description: "Daily wear, kurtis, college outfits.", privacy: "PUBLIC", pinCount: 0, lastSyncedAt: iso(-2 * 3600 * 1000) },
    { id: "board-party", connectionId, pinterestBoardId: "mock-board-party-006", name: "Party & Festive Outfits", description: "Party and occasion wear.", privacy: "PUBLIC", pinCount: 0, lastSyncedAt: iso(-2 * 3600 * 1000) },
    { id: "board-jewellery", connectionId, pinterestBoardId: "mock-board-jewellery-007", name: "Jewellery & Accessories", description: "Necklaces, earrings, sets and more.", privacy: "PUBLIC", pinCount: 0, lastSyncedAt: iso(-2 * 3600 * 1000) },
    { id: "board-watches-bags", connectionId, pinterestBoardId: "mock-board-watches-008", name: "Watches & Bags", description: "Fashion watches, handbags and sling bags.", privacy: "PUBLIC", pinCount: 0, lastSyncedAt: iso(-2 * 3600 * 1000) },
    { id: "board-footwear", connectionId, pinterestBoardId: "mock-board-footwear-009", name: "Footwear Picks", description: "Sneakers, sandals, flats and heels.", privacy: "PUBLIC", pinCount: 0, lastSyncedAt: iso(-2 * 3600 * 1000) },
    { id: "board-girls", connectionId, pinterestBoardId: "mock-board-girls-010", name: "Girls' Fashion", description: "Age-appropriate everyday fashion and accessories.", privacy: "PUBLIC", pinCount: 0, lastSyncedAt: iso(-2 * 3600 * 1000) },
    { id: "board-tech", connectionId, pinterestBoardId: "mock-board-tech-011", name: "Tech Gadgets & Desk", description: "Phone/computer accessories, gadgets, creator gear.", privacy: "PUBLIC", pinCount: 0, lastSyncedAt: iso(-2 * 3600 * 1000) },
    { id: "board-study", connectionId, pinterestBoardId: "mock-board-study-012", name: "Study & Room Organization", description: "Study setups, room decor, stationery, productivity.", privacy: "PUBLIC", pinCount: 0, lastSyncedAt: iso(-2 * 3600 * 1000) },
  ];

  const imageAssets: Db["imageAssets"] = [];
  const pins: Pin[] = [];
  const publishAttempts: Db["publishAttempts"] = [];
  const analyticsSnapshots: Db["analyticsSnapshots"] = [];

  function makePin(
    idx: number,
    partial: Partial<Pin> & { title: string; topic: string; niche: string }
  ): Pin {
    const assetId = `asset-seed-${idx}`;
    const filename = `seed-${idx}.svg`;
    ensureGeneratedImage(
      filename,
      mockPinSvg({ title: partial.title, topic: partial.topic, keywords: partial.keywords ?? [], seed: idx * 77 + 13 })
    );
    imageAssets.push({
      id: assetId,
      userId: OWNER_ID,
      kind: "mock_generated",
      provider: "mock",
      model: "pinpilot-svg-v1",
      prompt: `Pin image for: ${partial.topic}`,
      url: `/generated/${filename}`,
      mime: "image/svg+xml",
      width: 1000,
      height: 1500,
      sizeBytes: 18432 + idx * 1024,
      createdAt: iso(-(idx + 1) * 3600 * 1000),
    });
    const pin: Pin = {
      id: `pin-seed-${idx}`,
      userId: OWNER_ID,
      connectionId,
      boardId: partial.boardId ?? "board-home",
      title: partial.title,
      description: partial.description ?? "",
      altText: partial.altText ?? "",
      linkUrl: partial.linkUrl ?? null,
      keywords: partial.keywords ?? [],
      hashtags: (partial.keywords ?? []).map((k) => k.toLowerCase().replace(/[^a-z0-9]/g, "")).filter(Boolean).slice(0, 10),
      taxonomy: partial.taxonomy ?? null,
      format: partial.format ?? "product_recommendation",
      affiliateProductId: partial.affiliateProductId ?? null,
      imageAssetId: assetId,
      imageUrl: `/generated/${filename}`,
      status: (partial.status ?? "draft") as PinStatus,
      ai: {
        provider: "mock",
        model: "pinpilot-copy-v1",
        prompt: `Create a Pinterest pin about ${partial.topic}`,
        topic: partial.topic,
        niche: partial.niche,
        generatedAt: iso(-(idx + 1) * 3600 * 1000),
      },
      reviewedBy: partial.reviewedBy ?? null,
      reviewedAt: partial.reviewedAt ?? null,
      rejectionReason: partial.rejectionReason ?? null,
      scheduledAt: partial.scheduledAt ?? null,
      publishedAt: partial.publishedAt ?? null,
      pinterestPinId: partial.pinterestPinId ?? null,
      pinterestPinUrl: partial.pinterestPinUrl ?? null,
      publishAttempts: partial.publishAttempts ?? 0,
      nextRetryAt: partial.nextRetryAt ?? null,
      lastError: partial.lastError ?? null,
      metrics: partial.metrics ?? { impressions: 0, saves: 0, outboundClicks: 0 },
      approvedSnapshotHash: null,
      createdAt: iso(-(idx + 1) * 3600 * 1000),
      updatedAt: iso(-idx * 1800 * 1000),
    };
    if (pin.status === "approved" || pin.status === "scheduled" || pin.status === "published") {
      pin.approvedSnapshotHash = snapshotHash(pin);
      pin.reviewedBy = pin.reviewedBy ?? "owner@pinpilot.local";
      pin.reviewedAt = pin.reviewedAt ?? iso(-2 * 3600 * 1000);
    }
    pins.push(pin);
    return pin;
  }

  makePin(1, {
    title: "10 Cozy Fall Decor Ideas for Small Apartments",
    topic: "cozy fall decor for small apartments",
    niche: "home",
    description: "Small space, big coziness. These 10 renter-friendly fall decor ideas — layered textiles, warm lighting and thrifted wood tones — transform any apartment without a single permanent change.",
    altText: "A small apartment living room styled for fall with a plaid throw, candles and pumpkin accents.",
    keywords: ["fall decor", "small apartment", "cozy home", "renter friendly", "autumn decorating"],
    boardId: "board-small",
    status: "pending_review",
    linkUrl: "https://example.com/fall-decor-small-apartments",
  });

  makePin(2, {
    title: "15-Minute Creamy Tuscan Chicken (One Pan!)",
    topic: "15 minute creamy tuscan chicken one pan recipe",
    niche: "food",
    description: "Dinner is solved: tender chicken in a garlicky sun-dried tomato cream sauce with spinach, ready in 15 minutes and one pan. Serve over pasta, rice or crusty bread.",
    altText: "One-pan creamy Tuscan chicken with spinach and sun-dried tomatoes in a skillet.",
    keywords: ["tuscan chicken", "one pan dinner", "15 minute meals", "easy chicken recipe", "weeknight dinner"],
    boardId: "board-food",
    status: "pending_review",
    linkUrl: "https://example.com/creamy-tuscan-chicken",
  });

  makePin(3, {
    title: "Make Any Room Look Expensive on a Budget",
    topic: "make a room look expensive on a budget",
    niche: "home",
    description: "Designer looks without designer prices: 9 budget moves — oversized art, layered lighting, rich textures and decluttered surfaces — that make any room feel instantly elevated.",
    altText: "An elegant living room with layered lighting, textured cushions and oversized wall art.",
    keywords: ["budget decorating", "luxury home", "interior styling", "room makeover"],
    boardId: "board-home",
    status: "approved",
    linkUrl: "https://example.com/expensive-room-budget",
  });

  const dueSoon = makePin(4, {
    title: "Tiny Balcony Garden Setup in One Weekend",
    topic: "tiny balcony garden setup in a weekend",
    niche: "home",
    description: "Turn a 4ft balcony into a herb garden in one weekend with railing planters, verticalTreillis ideas and a $60 starter kit list you can copy today.",
    altText: "A tiny balcony with railing planters full of herbs and string lights.",
    keywords: ["balcony garden", "small space gardening", "herb garden", "weekend project"],
    boardId: "board-small",
    status: "scheduled",
    // Intentionally soon: ~90s after first seed the automation worker
    // publishes this pin so you can watch the full pipeline run itself.
    scheduledAt: iso(90 * 1000),
    linkUrl: "https://example.com/balcony-garden-weekend",
  });

  makePin(5, {
    title: "Free Packing Checklist: Carry-On Only Trips",
    topic: "carry on only packing checklist",
    niche: "travel",
    description: "Pack 10 days into a carry-on: the exact checklist, capsule-wardrobe formulas and space-saving tricks frequent flyers use to skip checked-bag fees forever.",
    altText: "An open carry-on suitcase neatly packed with rolled clothing and a checklist.",
    keywords: ["packing checklist", "carry on only", "travel hacks", "capsule wardrobe"],
    boardId: "board-travel",
    status: "scheduled",
    scheduledAt: iso(DAY + 4 * 3600 * 1000),
    linkUrl: "https://example.com/carry-on-checklist",
  });

  const published1 = makePin(6, {
    title: "5 Pantry Staples for Weeknight Dinners",
    topic: "pantry staples for weeknight dinners",
    niche: "food",
    description: "Five shelf-stable staples that save dinner on busy nights — plus 6 mix-and-match meals you can build from them in under 20 minutes.",
    altText: "Pantry shelves stocked with pasta, canned tomatoes, beans and grains.",
    keywords: ["pantry staples", "weeknight dinners", "easy meals", "meal planning"],
    boardId: "board-food",
    status: "published",
    publishedAt: iso(-3 * DAY),
    pinterestPinId: "mockpin-8f3ka92",
    pinterestPinUrl: "https://www.pinterest.com/pin/mockpin-8f3ka92/",
    publishAttempts: 1,
    metrics: { impressions: 48200, saves: 3104, outboundClicks: 1240 },
    linkUrl: "https://example.com/pantry-staples",
  });

  const published2 = makePin(7, {
    title: "Studio Apartment Layouts That Actually Work",
    topic: "studio apartment layout ideas",
    niche: "home",
    description: "Zone, float and fold: 7 studio layouts that create a bedroom, office and living room out of one open space — with measurements for each plan.",
    altText: "A studio apartment divided into sleeping, working and living zones.",
    keywords: ["studio apartment", "small space layout", "apartment ideas", "space saving"],
    boardId: "board-small",
    status: "published",
    publishedAt: iso(-8 * DAY),
    pinterestPinId: "mockpin-2bd71x0",
    pinterestPinUrl: "https://www.pinterest.com/pin/mockpin-2bd71x0/",
    publishAttempts: 1,
    metrics: { impressions: 119300, saves: 9240, outboundClicks: 2875 },
    linkUrl: "https://example.com/studio-layouts",
  });

  makePin(8, {
    title: "7 Houseplants That Survive Low Light",
    topic: "low light houseplants for beginners",
    niche: "home",
    description: "No bright windows? No problem. Seven nearly-un-killable houseplants that thrive in low light, with watering schedules and beginner care tips.",
    altText: "Low-light houseplants in decorative pots on a shaded shelf.",
    keywords: ["low light plants", "houseplants", "beginner gardening", "plant care"],
    boardId: "board-home",
    status: "draft",
    linkUrl: "https://example.com/low-light-plants",
  });

  const failed = makePin(9, {
    title: "Sunday Meal Prep in 90 Minutes",
    topic: "sunday meal prep in 90 minutes",
    niche: "food",
    description: "A complete Sunday meal-prep system: one shopping list, a 90-minute cooking timeline and the container strategy that keeps food fresh all week.",
    altText: "Meal prep containers filled with grains, roasted vegetables and proteins.",
    keywords: ["meal prep", "sunday prep", "healthy eating", "weekly planning"],
    boardId: "board-food",
    status: "failed",
    publishAttempts: 3,
    lastError: "400 · BOARD_NOT_FOUND — the target board no longer exists on the connected account. Pick a board and re-approve.",
    linkUrl: "https://example.com/sunday-meal-prep",
  });

  publishAttempts.push(
    {
      id: "attempt-seed-1", pinId: published1.id, connectionId, mode: "mock", attemptedAt: published1.publishedAt!,
      outcome: "success", httpStatus: 201, errorCode: null, errorMessage: null, retryable: false,
      pinterestPinId: published1.pinterestPinId, request: { board: "Easy Weeknight Recipes", media_source: "image_url" },
    },
    {
      id: "attempt-seed-2", pinId: published2.id, connectionId, mode: "mock", attemptedAt: published2.publishedAt!,
      outcome: "success", httpStatus: 201, errorCode: null, errorMessage: null, retryable: false,
      pinterestPinId: published2.pinterestPinId, request: { board: "Small Space Living", media_source: "image_url" },
    },
    {
      id: "attempt-seed-3", pinId: failed.id, connectionId, mode: "mock", attemptedAt: iso(-5 * 3600 * 1000),
      outcome: "failure", httpStatus: 400, errorCode: "BOARD_NOT_FOUND",
      errorMessage: "Board not found on the connected account.", retryable: false,
      pinterestPinId: null, request: { board: "Easy Weeknight Recipes (deleted)", media_source: "image_url" },
    }
  );

  for (const [pin, growth] of [[published1, 1], [published2, 2]] as const) {
    for (let d = 6; d >= 0; d--) {
      const t = now - d * DAY;
      const f = (7 - d) / 7;
      analyticsSnapshots.push({
        id: `snap-${pin.id}-${d}`,
        pinId: pin.id,
        connectionId,
        capturedAt: new Date(t).toISOString(),
        source: "mock",
        impressions: Math.round(pin.metrics.impressions * (0.25 + 0.75 * f) * (growth === 2 ? 1 : 0.9)),
        saves: Math.round(pin.metrics.saves * (0.2 + 0.8 * f)),
        outboundClicks: Math.round(pin.metrics.outboundClicks * (0.2 + 0.8 * f)),
        raw: { mock: true },
      });
    }
  }

  const nextRun = new Date(now + DAY);
  nextRun.setHours(9, 0, 0, 0);

  return {
    version: 4,
    pinterestAppConfig: defaultPinterestAppConfig(),
    amazon: defaultAmazonSettings(),
    affiliateProducts: sampleAffiliateProducts(),
    users: [{ id: OWNER_ID, email: ACTOR, name: "PinPilot Owner", createdAt: iso(-30 * DAY) }],
    connections: [
      {
        id: connectionId,
        userId: OWNER_ID,
        mode: "mock",
        pinterestUserId: "mock-user-001",
        username: "pinpilot.demo",
        displayName: "PinPilot Demo Account",
        profileImageUrl: null,
        scopes: ["user_accounts:read", "boards:read", "boards:write", "pins:read", "pins:write"],
        accessTokenEnc: encryptSecret("mock-access-token"),
        refreshTokenEnc: encryptSecret("mock-refresh-token"),
        accessExpiresAt: iso(20 * DAY),
        refreshExpiresAt: iso(50 * DAY),
        status: "connected",
        lastRefreshedAt: iso(-2 * 3600 * 1000),
        createdAt: iso(-30 * DAY),
        updatedAt: iso(-2 * 3600 * 1000),
      },
    ],
    boards,
    imageAssets,
    pins,
    publishAttempts,
    analyticsSnapshots,
    amazonReportImports: [],
    auditLogs: [
      { id: "audit-seed-1", actor: ACTOR, action: "pin.approved", entityType: "pin", entityId: dueSoon.id, metadata: { scheduledAt: dueSoon.scheduledAt }, createdAt: iso(-3600 * 1000) },
    ],
    automationRules: [
      {
        id: "rule-seed-1",
        userId: OWNER_ID,
        name: "Daily home inspiration",
        topic: "cozy home decor ideas for small spaces",
        niche: "home",
        boardId: "board-home",
        linkUrl: null,
        keywords: ["cozy home", "small spaces", "home decor"],
        countPerRun: 3,
        frequency: "daily",
        runAtTime: "09:00",
        enabled: true,
        lastRunAt: null,
        nextRunAt: nextRun.toISOString(),
        createdAt: iso(-DAY),
        updatedAt: iso(-DAY),
      },
    ],
    settings: {
      timezone: "Asia/Kolkata",
      workerEnabled: true,
      maxPublishAttempts: 3,
      backoffBaseSeconds: 30,
      simulateFailureOnce: false,
      lastTickAt: null,
      lastTickSummary: null,
    },
  };
}
