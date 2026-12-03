import { NextRequest, NextResponse } from "next/server";
import { botApiAvailable, botFetch } from "@/lib/bot-api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 15;

type Action = "skip" | "previous" | "pause" | "resume";

export async function POST(req: NextRequest) {
  const { guildId, action }: { guildId: string; action: Action } = await req.json();

  if (!guildId || !action) {
    return NextResponse.json({ error: "Missing guildId or action" }, { status: 400 });
  }

  if (!botApiAvailable()) {
    return NextResponse.json({ error: "Bot API is not configured" }, { status: 503 });
  }

  try {
    const res = await botFetch(`/player/${action}`, {
      method: "POST",
      body: JSON.stringify({ guildId }),
    });

    if (!res.ok) {
      return NextResponse.json({ error: res.text || "Player action failed" }, { status: res.status });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/player]", err);
    return NextResponse.json({ error: "Bot unreachable" }, { status: 502 });
  }
}
