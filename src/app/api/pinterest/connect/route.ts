import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { buildAuthorizationUrl, getClientConfig, getPinterestStatus } from "@/lib/pinterest";
import { getDb } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Starts the Pinterest OAuth 2.0 Authorization Code flow (sandbox/live modes). */
export async function GET() {
  const db = getDb();
  const cfg = getClientConfig(db.pinterestAppConfig);
  const status = getPinterestStatus(db.pinterestAppConfig);
  if (cfg.mode === "mock") {
    return NextResponse.redirect(new URL("/pinterest?error=" + encodeURIComponent("Demo mode is on. In the Pinterest API section choose Sandbox or Live, save your App ID + App Secret, then connect."), absoluteBase()));
  }
  if (!status.ready) {
    return NextResponse.redirect(
      new URL(`/pinterest?error=${encodeURIComponent(`Missing Pinterest configuration: ${status.missing.join(", ")} — fill the Pinterest API form below.`)}`, absoluteBase())
    );
  }
  const state = randomUUID();
  const res = NextResponse.redirect(new URL(buildAuthorizationUrl(state, cfg)));
  res.cookies.set("pinpilot_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
    secure: process.env.NODE_ENV === "production",
  });
  return res;
}

function absoluteBase(): string {
  return process.env.APP_BASE_URL || "http://localhost:3000";
}
