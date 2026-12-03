import { botApiAvailable, botFetch } from "@/lib/bot-api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 15;

export async function GET() {
  if (!botApiAvailable()) {
    return Response.json({ error: "Bot API is not configured" }, { status: 503 });
  }

  try {
    const [statusRes, statsRes, guildsRes] = await Promise.all([
      botFetch("/endpoints/status"),
      botFetch("/stats"),
      botFetch("/endpoints/guilds").catch(() => null),
    ]);

    if (!statusRes.ok || !statsRes.ok) throw new Error("Failed to fetch");

    const status = statusRes.json<{ status?: string; latency?: number; shards?: unknown }>();
    const stats = statsRes.json<{ guilds?: number; users?: number }>();
    const guildsData = guildsRes?.ok ? guildsRes.json() : null;
    const guildList = Array.isArray(guildsData) ? guildsData : null;

    return Response.json({
      status: status.status,
      latency: typeof status.latency === "number" ? Math.round(status.latency) : status.latency,
      shards: status.shards,
      guilds: stats.guilds,
      users: stats.users,
      guildList,
    });
  } catch (e) {
    console.error("[api/status]", e);
    return Response.json({ error: "Failed to fetch status" }, { status: 502 });
  }
}
