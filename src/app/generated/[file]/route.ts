import { NextResponse } from "next/server";
import { existsSync, readFileSync } from "fs";
import path from "path";
import { generatedDir } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MIME: Record<string, string> = {
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

/**
 * Serves locally generated/uploaded pin assets from data/generated/.
 * Filenames are unguessable UUIDs (except deterministic demo seeds).
 * In production, point asset URLs at your CDN instead — see docs/PRODUCTION.md.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const safe = path.basename(file);
  const ext = safe.split(".").pop()?.toLowerCase() || "";
  const mime = MIME[ext];
  if (!mime) return NextResponse.json({ error: "Unsupported asset type" }, { status: 400 });
  const full = path.join(generatedDir(), safe);
  if (!existsSync(full)) return NextResponse.json({ error: "Asset not found" }, { status: 404 });
  const body = readFileSync(full);
  return new NextResponse(body, {
    headers: {
      "Content-Type": mime,
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Length": String(body.length),
    },
  });
}
