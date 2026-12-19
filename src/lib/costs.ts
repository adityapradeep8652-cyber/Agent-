import type { Db } from "./types";

/**
 * Zero-budget cost model (see docs/COST_POLICY.md).
 *
 * Pure functions over the DB + env so the dashboard and tests share one
 * source of truth. Rule: nothing is "free" unless it is active in the
 * current configuration at ₹0, and usage-based (variable) services always
 * produce an explicit warning instead of a fake ₹0 claim.
 */

export type CostTier = "free" | "free-tier" | "paid-optional" | "variable";

export interface ServiceCost {
  name: string;
  purpose: string;
  tier: CostTier;
  /** True when this service is actually in use under the current config. */
  active: boolean;
  /** Fixed monthly cost in ₹. null = usage-based/variable (never silently ₹0). */
  monthlyInr: number | null;
  quota: string;
  note: string;
}

export interface HostingOption {
  name: string;
  monthlyCost: string;
  bestFor: string;
  limitations: string;
}

export interface CostUsage {
  pinsGeneratedTotal: number;
  pinsGeneratedThisMonth: number;
  imagesGenerated: number;
  pinterestPublishes: number;
  scheduledPinsNow: number;
  affiliateClicks: number;
  amazonReportRowsImported: number;
  boards: number;
}

export interface CostReport {
  /** Sum of fixed monthly costs of active services. ₹0 in the default config. */
  estimatedMonthlyInr: number;
  /** Human-readable warnings (variable billing, sleeping hosts, …). */
  warnings: string[];
  services: ServiceCost[];
  usage: CostUsage;
  hosting: HostingOption[];
  generatedAt: string;
}

export const HOSTING_OPTIONS: HostingOption[] = [
  {
    name: "Your own PC (localhost)",
    monthlyCost: "₹0",
    bestFor: "Learning, sandbox testing, day-to-day use while the PC is on.",
    limitations: "App and scheduler run only while the PC is on and the server process is running. No public URL for Pinterest Live redirect URIs.",
  },
  {
    name: "Oracle Cloud Always Free VM",
    monthlyCost: "₹0 (always-free tier)",
    bestFor: "Always-on hosting with a public URL for the Pinterest redirect URI.",
    limitations: "Small shared instances; free-tier resources can be reclaimed if idle (smallest VM). Verify current quotas on Oracle's site — free tiers change.",
  },
  {
    name: "Google Cloud free VM (e2e-micro)",
    monthlyCost: "₹0 within free tier",
    bestFor: "Always-on hosting in select regions.",
    limitations: "Strict monthly hour/CPU allowances; a few regions only; exceeding them can consume billing credit — keep billing alerts on.",
  },
  {
    name: "GitHub Actions scheduled workflow",
    monthlyCost: "₹0 (public repos)",
    bestFor: "Only as a free “alarm clock” that pings the worker — not for hosting the app.",
    limitations: "Cron delays of minutes–hours are common; scheduled workflows in public repos are auto-disabled after 60 days without activity. Not real-time scheduling.",
  },
  {
    name: "Vercel / Render free tiers",
    monthlyCost: "₹0 (free tier)",
    bestFor: "Static/preview demos only.",
    limitations: "Services sleep when idle and filesystems are ephemeral — PinPilot's JSON database (data/db.json) would reset. Do not use for real data until/unless the DB is migrated (e.g. to SQLite on a persistent volume).",
  },
];

export function buildCostReport(
  db: Db,
  env: Record<string, string | undefined> = process.env,
  now: Date = new Date(),
): CostReport {
  const aiProvider = (env.AI_PROVIDER || "mock").toLowerCase();
  const openAiEnabled = aiProvider === "openai" && Boolean(env.OPENAI_API_KEY);
  const pinMode = db.pinterestAppConfig?.mode || env.PINTEREST_MODE || "mock";
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

  const warnings: string[] = [];
  if (openAiEnabled) {
    warnings.push(
      "OpenAI is ENABLED with an API key: billing is usage-based and can charge unexpectedly. PinPilot cannot cap OpenAI spend for you — set a hard spend limit in the OpenAI dashboard, or switch AI_PROVIDER=mock to return to ₹0.",
    );
  }
  if (pinMode === "live") {
    warnings.push(
      "Pinterest Live mode: pins are public. Public publishing requires Standard access approval on your developer app; Trial pins are visible only to you. The API itself is free, but respect rate limits (Trial: ~1,000 requests/day, ~300 writes/day).",
    );
  }
  warnings.push(
    "Scheduler honesty: scheduled publishing runs only while the PinPilot server process is up. On a sleeping/PC-off host, due pins publish at next startup — 24/7 automation needs an always-on host (see hosting options).",
  );

  const services: ServiceCost[] = [
    {
      name: "AI text + image generation (built-in local)",
      purpose: "Pin titles, descriptions, keywords and 1000×1500 images rendered locally",
      tier: "free",
      active: !openAiEnabled,
      monthlyInr: 0,
      quota: "Unlimited local runs; quality is template/SVG-based",
      note: openAiEnabled ? "Inactive while OpenAI is enabled." : "Default. Zero keys, zero cost, works offline.",
    },
    {
      name: "AI generation — OpenAI (optional)",
      purpose: "Higher-quality real text/images via OpenAI API",
      tier: "variable",
      active: openAiEnabled,
      monthlyInr: null,
      quota: "Pay-per-token/image; no free allowance to rely on",
      note: "DISABLED by default. Only activate with your explicit approval and a spend limit set in OpenAI.",
    },
    {
      name: "Pinterest API (official v5, OAuth)",
      purpose: "Connect account, sync boards, publish approved pins",
      tier: "free",
      active: pinMode !== "mock",
      monthlyInr: 0,
      quota: "Trial: ~1,000 req/day, ~300 writes/day. Standard: higher, still free — approval required",
      note: pinMode === "mock" ? "Demo mode: no Pinterest calls are made." : `Mode: ${pinMode}. Developer app + OAuth approval required; the API itself has no fee.`,
    },
    {
      name: "Amazon Associates",
      purpose: "Affiliate links, landing pages, click tracking, CSV report import",
      tier: "free",
      active: Boolean(db.amazon?.enabled),
      monthlyInr: 0,
      quota: "Joining is free; you earn commission instead of paying",
      note: db.amazon?.enabled ? `Tracking ID configured (${db.amazon.marketplace}).` : "Not configured — add your own tracking ID in Settings → Affiliate. No product API is used (PA-API retired; Creators API needs 10 qualifying sales/30 days).",
    },
    {
      name: "Database (local JSON file)",
      purpose: "All PinPilot state on this machine",
      tier: "free",
      active: true,
      monthlyInr: 0,
      quota: "Single-user scale; SQLite is the free upgrade path if data grows",
      note: "Stored in data/db.json on the same host. Nothing to pay; back the file up yourself.",
    },
    {
      name: "Scheduler / worker",
      purpose: "Publishes due scheduled pins while the server runs",
      tier: "free",
      active: true,
      monthlyInr: 0,
      quota: "In-process; no external cron service",
      note: "Runs only while the server process is up — see warnings. GitHub Actions cron is a free but delayed alternative alarm clock.",
    },
    {
      name: "Source control & CI (GitHub Free)",
      purpose: "Code hosting, this pull request, optional scheduled workflows",
      tier: "free",
      active: true,
      monthlyInr: 0,
      quota: "Free plan limits apply (Actions minutes on private repos)",
      note: "This branch/PR lives on GitHub Free.",
    },
    {
      name: "Hosting (wherever you run PinPilot)",
      purpose: "Frontend + backend + worker",
      tier: "free-tier",
      active: true,
      monthlyInr: 0,
      quota: "Localhost ₹0; always-free VMs ₹0 with small-instance limits",
      note: "See hosting options below. No paid hosting is required or assumed.",
    },
  ];

  const estimatedMonthlyInr = services.reduce(
    (sum, s) => (s.active && typeof s.monthlyInr === "number" ? sum + s.monthlyInr : sum),
    0,
  );

  const usage: CostUsage = {
    pinsGeneratedTotal: db.pins.length,
    pinsGeneratedThisMonth: db.pins.filter((p) => new Date(p.createdAt).getTime() >= monthStart).length,
    imagesGenerated: db.imageAssets.length,
    pinterestPublishes: db.pins.filter((p) => Boolean(p.pinterestPinId)).length,
    scheduledPinsNow: db.pins.filter((p) => p.status === "scheduled").length,
    affiliateClicks: db.affiliateProducts.reduce((a, p) => a + (p.clicks || 0), 0),
    amazonReportRowsImported: db.amazonReportImports.reduce((a, r) => a + (r.totals?.rows || 0), 0),
    boards: db.boards.length,
  };

  return {
    estimatedMonthlyInr,
    warnings,
    services,
    usage,
    hosting: HOSTING_OPTIONS,
    generatedAt: now.toISOString(),
  };
}
