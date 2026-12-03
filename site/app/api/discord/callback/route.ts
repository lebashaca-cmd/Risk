import { NextRequest } from "next/server";
import { handleDiscordApiCallback } from "@/lib/discord-callback";

export async function GET(req: NextRequest) {
  return handleDiscordApiCallback(req);
}
