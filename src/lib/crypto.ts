import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

/**
 * Token-at-rest encryption (AES-256-GCM).
 * Production: set TOKEN_ENCRYPTION_KEY to a long random secret (ideally from a KMS).
 * Without it we fall back to a clearly-marked development key so the app runs
 * out of the box — never rely on that fallback anywhere public.
 */
function key(): Buffer {
  const secret = process.env.TOKEN_ENCRYPTION_KEY;
  if (secret && secret.length >= 16) return createHash("sha256").update(secret).digest();
  return createHash("sha256").update("pinpilot-dev-key-change-me-in-production").digest();
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", iv.toString("base64url"), enc.toString("base64url"), tag.toString("base64url")].join(":");
}

export function decryptSecret(payload: string): string {
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    // Tolerate legacy/plain values in demo data.
    return payload;
  }
  const [, ivB64, dataB64, tagB64] = parts;
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(ivB64, "base64url"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

export function hasStrongEncryptionKey(): boolean {
  return Boolean(process.env.TOKEN_ENCRYPTION_KEY && process.env.TOKEN_ENCRYPTION_KEY.length >= 16);
}

/** Simple stable hash for content snapshots (review-approval binding). */
export function contentHash(input: string): string {
  return createHash("sha256").update(input).digest("hex").slice(0, 32);
}
