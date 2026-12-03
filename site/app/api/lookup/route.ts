export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 15;

import { botApiAvailable, botFetch } from "@/lib/bot-api";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");

  if (!id) {
    return Response.json({ error: "Missing user id" }, { status: 400 });
  }

  if (!botApiAvailable()) {
    return Response.json({ error: "Bot API is not configured" }, { status: 503 });
  }

  try {
    const res = await botFetch(`/endpoints/user?id=${encodeURIComponent(id)}`);
    const data = res.json<Record<string, unknown>>();

    if (!res.ok) {
      return Response.json(
        { error: (data.error as string | undefined) ?? "User not found" },
        { status: res.status },
      );
    }

    return Response.json(data);
  } catch (e) {
    console.error("[api/lookup]", e);
    return Response.json({ error: "Failed to fetch user" }, { status: 502 });
  }
}
