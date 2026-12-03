import { NextRequest, NextResponse } from "next/server";
import {
  createDiscordSessionResponse,
  exchangeDiscordCode,
  getDiscordOAuthConfig,
  getDiscordRedirectUri,
} from "@/lib/discord-auth";

export async function handleCallback(req: NextRequest, redirectUri?: string) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code");
  if (!code) {
    return NextResponse.redirect(new URL("/lyrics?error=no_code", req.url));
  }

  if (req.cookies.get("sid")) {
    return NextResponse.redirect(new URL("/lyrics", req.url));
  }

  try {
    getDiscordOAuthConfig(req.url);
  } catch {
    return NextResponse.redirect(new URL("/lyrics?error=missing_oauth_env", req.url));
  }

  try {
    const session = await exchangeDiscordCode(
      code,
      redirectUri ?? getDiscordRedirectUri(req.url),
      req.url,
    );
    return createDiscordSessionResponse(req.url, session);
  } catch (err) {
    const message = err instanceof Error ? err.message : "oauth_failed";
    console.error("[auth/callback]", message);
    return NextResponse.redirect(
      new URL(`/lyrics?error=${encodeURIComponent(message)}`, req.url),
    );
  }
}

export async function handleLegacyCallback(req: NextRequest) {
  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.SITE_URL?.trim() ||
    "https://risk-site.xyz";
  const base = siteUrl.replace(/\/$/, "");
  const legacyRedirectUri = base.startsWith("http://") ? `${base}/callback` : `http://${new URL(base).host}/callback`;
  return handleCallback(req, legacyRedirectUri);
}

export async function handleDiscordApiCallback(req: NextRequest) {
  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.SITE_URL?.trim() ||
    "https://risk-site.xyz";
  const base = siteUrl.replace(/\/$/, "");
  const legacyRedirectUri = base.startsWith("http://") ? `${base}/api/discord/callback` : `http://${new URL(base).host}/api/discord/callback`;
  return handleCallback(req, legacyRedirectUri);
}

export function getConfiguredRedirectUri(reqUrl?: string) {
  return getDiscordRedirectUri(reqUrl);
}
