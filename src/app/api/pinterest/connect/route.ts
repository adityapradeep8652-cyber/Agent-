import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { buildAuthorizationUrl, getPinterestStatus, pinterestMode } from "@/lib/pinterest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Starts the Pinterest OAuth 2.0 Authorization Code flow (sandbox/live modes). */
export async function GET() {
  const status = getPinterestStatus();
  if (pinterestMode() === "mock") {
    return NextResponse.redirect(new URL("/settings?error=Mock mode: use 'Connect demo account' instead. Set PINTEREST_MODE=sandbox|live for real OAuth.", absoluteBase()));
  }
  if (!status.ready) {
    return NextResponse.redirect(
      new URL(`/settings?error=Missing Pinterest configuration: ${status.missing.join(", ")}`, absoluteBase())
    );
  }
  const state = randomUUID();
  const res = NextResponse.redirect(new URL(buildAuthorizationUrl(state)));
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
