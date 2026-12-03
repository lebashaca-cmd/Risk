import { NextRequest, NextResponse } from "next/server";
import { decodeSessionCookie, SESSION_COOKIE, sessionStore } from "@/lib/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const sid = req.cookies.get("sid")?.value;
  const fromMemory = sid ? sessionStore.get(sid) : undefined;
  const session = fromMemory ?? decodeSessionCookie(req.cookies.get(SESSION_COOKIE)?.value);

  if (!session) {
    const res = NextResponse.json({}, { status: 401 });
    res.cookies.set("sid", "", { maxAge: 0, path: "/" });
    res.cookies.set(SESSION_COOKIE, "", { maxAge: 0, path: "/" });
    return res;
  }

  return NextResponse.json(session);
}
