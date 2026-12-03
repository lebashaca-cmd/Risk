import { NextRequest, NextResponse } from "next/server";
import {
  botApiAvailable,
  botFetch,
  normalizeGuildIds,
  normalizeNowPlaying,
} from "@/lib/bot-api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 15;

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);

  if (searchParams.get("botGuilds") === "1") {
    if (!botApiAvailable()) return NextResponse.json({ guildIds: [] }, { status: 503 });
    try {
      const res = await botFetch("/player/guilds");
      if (!res.ok) return NextResponse.json({ guildIds: [] }, { status: res.status });
      return NextResponse.json({ guildIds: normalizeGuildIds(res.json()) });
    } catch (err) {
      console.error("[api/lyrics guilds]", err);
      return NextResponse.json({ guildIds: [], error: "bot_unreachable" }, { status: 502 });
    }
  }

  const guildId = searchParams.get("guildId");
  if (!guildId) return NextResponse.json({ song: null, queue: [] });
  if (!botApiAvailable()) return NextResponse.json({ song: null, queue: [] }, { status: 503 });

  try {
    const res = await botFetch(`/player/nowplaying?guildId=${encodeURIComponent(guildId)}`);
    if (!res.ok) {
      console.error("[api/lyrics nowplaying]", res.status, res.text.slice(0, 500));
      return NextResponse.json({ song: null, queue: [], error: "bot_http_error" }, { status: 502 });
    }

    return NextResponse.json(normalizeNowPlaying(res.json()));
  } catch (err) {
    console.error("[api/lyrics nowplaying]", err);
    return NextResponse.json({ song: null, queue: [], error: "bot_unreachable" }, { status: 502 });
  }
}
