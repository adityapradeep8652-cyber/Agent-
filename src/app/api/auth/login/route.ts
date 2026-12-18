import { NextResponse } from "next/server";
import { checkPassword, isAuthEnabled, SESSION_COOKIE, sessionToken } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const password = String(form?.get("password") || "");
  if (!isAuthEnabled() || checkPassword(password)) {
    const res = NextResponse.redirect(new URL("/", req.url), 303);
    res.cookies.set(SESSION_COOKIE, sessionToken(), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
      secure: process.env.NODE_ENV === "production",
    });
    return res;
  }
  return NextResponse.redirect(new URL("/login?error=1", req.url), 303);
}
