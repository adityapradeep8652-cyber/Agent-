import { createHash, timingSafeEqual } from "crypto";

export const SESSION_COOKIE = "pinpilot_session";

export function isAuthEnabled(): boolean {
  return (process.env.AUTH_MODE || "off").toLowerCase() === "password";
}

export function appPassword(): string {
  return process.env.PINPILOT_PASSWORD || "pinpilot";
}

function expectedToken(): string {
  const secret = process.env.AUTH_SECRET || appPassword();
  return createHash("sha256").update(`${secret}:pinpilot-session-v1`).digest("hex");
}

export function validSessionToken(value: string | undefined | null): boolean {
  if (!value) return false;
  const expected = expectedToken();
  if (value.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(value), Buffer.from(expected));
}

export function sessionToken(): string {
  return expectedToken();
}

export function checkPassword(candidate: string): boolean {
  const a = Buffer.from(candidate);
  const b = Buffer.from(appPassword());
  return a.length === b.length && timingSafeEqual(a, b);
}
