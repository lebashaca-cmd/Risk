import { NextRequest } from "next/server";
import { handleCallback } from "@/lib/discord-callback";

export async function GET(req: NextRequest) {
  return handleCallback(req);
}
