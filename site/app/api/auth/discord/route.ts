import { NextRequest, NextResponse } from "next/server";
import { getDiscordAuthorizeUrl } from "@/lib/discord-auth";

export async function GET(req: NextRequest) {
  try {
    const url = getDiscordAuthorizeUrl(req.url);
    return NextResponse.redirect(url);
  } catch (err) {
    console.error("[auth/discord]", err instanceof Error ? err.message : err);
    return NextResponse.redirect(new URL("/lyrics?error=missing_oauth_env", req.url));
  }
}
