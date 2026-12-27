import { botApiAvailable, botFetch } from "@/lib/bot-api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 15;

type BotStatus = {
  online?: boolean;
  name?: string | null;
  latency_ms?: number | null;
  guilds?: number;
  users?: number;
  servers?: { name: string; icon: string | null; members: number | null }[];
  profile?: Record<string, unknown> | null;
  music?: { servers?: number; tracks?: { title?: string; author?: string; url?: string | null; cover?: string | null; paused?: boolean; server?: string; serverIcon?: string | null; join?: string | null }[] };
};

const https = (u?: string | null) => (typeof u === "string" && u.startsWith("https://") ? u : null);

export async function GET() {
  if (!botApiAvailable()) {
    return Response.json({ error: "Bot API is not configured" }, { status: 503 });
  }

  try {
    const res = await botFetch("/status");
    if (!res.ok) throw new Error(`status ${res.status}`);
    const data = res.json<BotStatus>();

    return Response.json(
      {
        status: data.online ? "online" : "offline",
        latency: data.latency_ms ?? null,
        guilds: data.guilds ?? 0,
        users: data.users ?? 0,
        guildList: (data.servers ?? []).map((s) => ({ name: s.name, icon: s.icon, memberCount: s.members ?? 0 })),
        profile: data.profile ?? null,
        music: {
          servers: data.music?.servers ?? 0,
          tracks: (data.music?.tracks ?? []).slice(0, 12).map((t) => ({
            title: String(t.title ?? "Unknown").slice(0, 120),
            author: String(t.author ?? "").slice(0, 80),
            url: https(t.url),
            cover: https(t.cover),
            paused: !!t.paused,
            server: String(t.server ?? "").slice(0, 80),
            serverIcon: https(t.serverIcon),
            join: https(t.join),
          })),
        },
      },
      { headers: { "Cache-Control": "public, s-maxage=10, stale-while-revalidate=30" } },
    );
  } catch (e) {
    console.error("[api/status]", e);
    return Response.json({ error: "Failed to fetch status" }, { status: 502 });
  }
}
