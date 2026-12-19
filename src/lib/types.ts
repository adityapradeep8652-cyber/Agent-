export type PinStatus =
  | "draft"
  | "pending_review"
  | "approved"
  | "rejected"
  | "scheduled"
  | "publishing"
  | "published"
  | "failed";

export type PinterestMode = "mock" | "sandbox" | "live";
export type ConnectionStatus = "connected" | "expired" | "revoked" | "error";
export type BoardPrivacy = "PUBLIC" | "PRIVATE" | "SECRET";
export type RuleFrequency = "daily" | "every_3_days" | "weekly";

export interface User {
  id: string;
  email: string;
  name: string;
  createdAt: string;
}

export interface PinterestConnection {
  id: string;
  userId: string;
  mode: PinterestMode;
  pinterestUserId: string;
  username: string;
  displayName: string;
  profileImageUrl: string | null;
  scopes: string[];
  /** AES-256-GCM encrypted (see lib/crypto.ts). Never sent to the client. */
  accessTokenEnc: string;
  refreshTokenEnc: string;
  accessExpiresAt: string;
  refreshExpiresAt: string;
  status: ConnectionStatus;
  lastRefreshedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Board {
  id: string;
  connectionId: string;
  pinterestBoardId: string;
  name: string;
  description: string;
  privacy: BoardPrivacy;
  pinCount: number | null;
  lastSyncedAt: string;
}

export interface ImageAsset {
  id: string;
  userId: string;
  kind: "ai_generated" | "upload" | "mock_generated";
  provider: string;
  model: string | null;
  prompt: string | null;
  /** Path under public/ (e.g. /generated/abc.svg) or an absolute URL. */
  url: string;
  mime: string;
  width: number;
  height: number;
  sizeBytes: number;
  createdAt: string;
}

export interface PinMetrics {
  impressions: number;
  saves: number;
  outboundClicks: number;
}

export type PinFormatId =
  | "product_recommendation" | "collection" | "comparison" | "top5" | "top10"
  | "outfit_inspiration" | "educational" | "tutorial";

export interface Pin {
  id: string;
  userId: string;
  connectionId: string | null;
  boardId: string | null;
  title: string;
  description: string;
  altText: string;
  linkUrl: string | null;
  keywords: string[];
  hashtags?: string[];
  taxonomy?: { departmentId: string; categoryId: string; label: string } | null;
  format?: PinFormatId;
  affiliateProductId?: string | null;
  imageAssetId: string | null;
  imageUrl: string | null;
  status: PinStatus;
  /** Provenance of AI copy/image generation. */
  ai: {
    provider: string;
    model: string | null;
    prompt: string;
    topic: string;
    niche: string;
    generatedAt: string;
    warnings?: string[];
  };
  reviewedBy: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
  scheduledAt: string | null;
  /** Ready-to-Post Studio: set when the owner manually posts this pin on Pinterest. */
  manualPublishedAt?: string | null;
  manualPinUrl?: string | null;
  publishedAt: string | null;
  pinterestPinId: string | null;
  pinterestPinUrl: string | null;
  publishAttempts: number;
  nextRetryAt: string | null;
  lastError: string | null;
  metrics: PinMetrics;
  /** Set when a human explicitly approved this exact version. */
  approvedSnapshotHash: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublishAttempt {
  id: string;
  pinId: string;
  connectionId: string | null;
  mode: PinterestMode;
  attemptedAt: string;
  outcome: "started" | "success" | "failure";
  httpStatus: number | null;
  errorCode: string | null;
  errorMessage: string | null;
  retryable: boolean;
  pinterestPinId: string | null;
  /** Sanitized request snapshot (no tokens, ever). */
  request: Record<string, unknown> | null;
}

export interface AnalyticsSnapshot {
  id: string;
  pinId: string | null;
  connectionId: string | null;
  capturedAt: string;
  source: PinterestMode;
  impressions: number;
  saves: number;
  outboundClicks: number;
  raw: Record<string, unknown> | null;
}

export interface AuditLog {
  id: string;
  actor: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface ImportedAmazonReportRecord {
  id: string;
  fileName: string;
  importedAt: string;
  rows: Array<{
    date: string | null; trackingId: string | null; asin: string | null;
    product: string | null; clicks: number | null; orders: number | null; earnings: number | null;
  }>;
  totals: { rows: number; clicks: number; orders: number; earnings: number; skipped: number };
  currencySymbol: string | null;
}

export interface AutomationRule {
  id: string;
  categoryId?: string | null;
  format?: PinFormatId;
  userId: string;
  name: string;
  topic: string;
  niche: string;
  boardId: string | null;
  linkUrl: string | null;
  keywords: string[];
  countPerRun: number;
  frequency: RuleFrequency;
  runAtTime: string; // "HH:MM" local server time
  enabled: boolean;
  lastRunAt: string | null;
  nextRunAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AutomationSettings {
  timezone: string;
  workerEnabled: boolean;
  maxPublishAttempts: number;
  backoffBaseSeconds: number;
  /** Demo aid (mock mode only): fail the next publish attempt once, retryably. */
  simulateFailureOnce: boolean;
  lastTickAt: string | null;
  lastTickSummary: string | null;
}

export interface AmazonSettings {
  enabled: boolean;
  /** Associates tracking ID / tag, e.g. `yourname-21`. Public in links — not a secret. */
  trackingId: string;
  marketplace: string;
  disclosureEnabled: boolean;
  disclosureText: string;
}

export interface AffiliateProduct {
  id: string;
  categoryId?: string | null;
  name: string;
  slug: string;
  asin: string;
  marketplace: string;
  productUrl: string;
  /** Tagged Special Link (rebuilt whenever tracking settings change). */
  affiliateUrl: string;
  imageUrl: string | null;
  blurb: string | null;
  clicks: number;
  createdAt: string;
  updatedAt: string;
}

export interface PinterestAppConfig {
  /** "" = fall back to PINTEREST_MODE env (or mock). UI-saved config overrides env. */
  mode: PinterestMode | "";
  appId: string;
  /** AES-256-GCM encrypted App Secret (see lib/crypto.ts). Never sent to the client. */
  appSecretEnc: string;
  redirectUri: string;
  scopes: string[];
}

export interface Db {
  pinterestAppConfig: PinterestAppConfig;
  version: number;
  amazon: AmazonSettings;
  affiliateProducts: AffiliateProduct[];
  users: User[];
  connections: PinterestConnection[];
  boards: Board[];
  imageAssets: ImageAsset[];
  pins: Pin[];
  publishAttempts: PublishAttempt[];
  analyticsSnapshots: AnalyticsSnapshot[];
  auditLogs: AuditLog[];
  amazonReportImports: ImportedAmazonReportRecord[];
  automationRules: AutomationRule[];
  settings: AutomationSettings;
}

export type PinDestination = "website" | "amazon_landing" | "amazon_direct";

export interface GenerateBrief {
  topic: string;
  niche: string;
  audience?: string;
  tone?: string;
  linkUrl?: string | null;
  keywords: string[];
  boardId?: string | null;
  connectionId?: string | null;
  count: number;
  imageStyle?: string;
  categoryId?: string | null;
  format?: PinFormatId;
  /** Compose destination link per pin (default website). */
  destinationType?: PinDestination;
  /** For amazon_landing/amazon_direct: resolve link from this saved product. */
  affiliateProductId?: string | null;
  /** For amazon_direct with a raw URL: apply the configured tag per pin. */
  applyAmazonTag?: boolean;
}
