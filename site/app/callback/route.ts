import { NextRequest } from "next/server";
import { handleLegacyCallback } from "@/lib/discord-callback";

export async function GET(req: NextRequest) {
  return handleLegacyCallback(req);
}
