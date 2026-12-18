import { NextResponse } from "next/server";
import { runAutomationTick } from "@/lib/automation";
import { getDb } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * External trigger for the automation engine (cron-friendly).
 * If WORKER_SECRET is set, send it as `x-worker-secret` or Bearer token.
 */
async function handle(req: Request) {
  const secret = process.env.WORKER_SECRET;
  if (secret) {
    const provided = req.headers.get("x-worker-secret") || (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (provided !== secret) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  const summary = await runAutomationTick("api");
  const db = getDb();
  return NextResponse.json({
    ok: true,
    summary,
    lastTickAt: db.settings.lastTickAt,
    pendingReview: db.pins.filter((p) => p.status === "pending_review").length,
    scheduled: db.pins.filter((p) => p.status === "scheduled").length,
    published: db.pins.filter((p) => p.status === "published").length,
  });
}

export async function GET(req: Request) {
  return handle(req);
}
export async function POST(req: Request) {
  return handle(req);
}
