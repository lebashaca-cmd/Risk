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
};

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
      },
      { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120" } },
    );
  } catch (e) {
    console.error("[api/status]", e);
    return Response.json({ error: "Failed to fetch status" }, { status: 502 });
  }
}
