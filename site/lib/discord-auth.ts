import { NextResponse } from "next/server";
import { encodeSessionCookie, SESSION_COOKIE, sessionStore } from "@/lib/session";

const DEFAULT_DISCORD_CLIENT_ID = "1512224590078935252";

export function getDiscordClientId(): string {
  return process.env.DISCORD_CLIENT_ID?.trim() || DEFAULT_DISCORD_CLIENT_ID;
}

export function getDiscordRedirectUri(reqUrl?: string): string {
  const fromEnv = process.env.DISCORD_REDIRECT_URI?.trim();
  if (fromEnv && !fromEnv.includes("discord.com/oauth2/authorize")) {
    return fromEnv;
  }

  if (reqUrl) {
    const origin = new URL(reqUrl).origin;
    return `${origin}/api/auth/callback`;
  }

  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.SITE_URL?.trim() ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined);

  if (siteUrl) {
    return `${siteUrl.replace(/\/$/, "")}/api/auth/callback`;
  }

  return "http://localhost:3000/api/auth/callback";
}

export function getDiscordOAuthConfig(reqUrl?: string) {
  const clientId = getDiscordClientId();
  const clientSecret = process.env.DISCORD_CLIENT_SECRET?.trim();
  const redirectUri = getDiscordRedirectUri(reqUrl);

  if (!clientSecret) {
    throw new Error("Missing Discord OAuth environment variables");
  }

  return { clientId, clientSecret, redirectUri };
}

export function getDiscordAuthorizeUrl(reqUrl?: string) {
  const clientId = getDiscordClientId();
  const redirectUri = getDiscordRedirectUri(reqUrl);
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "identify guilds",
  });
  return `https://discord.com/oauth2/authorize?${params.toString()}`;
}

export function formatDiscordOAuthError(raw: string): string {
  try {
    const data = JSON.parse(raw);
    if (data.error === "invalid_client") {
      return "Discord login failed: invalid client credentials. Verify DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET in your deployment environment.";
    }
    if (data.error === "invalid_grant") {
      return "Discord login expired or was already used. Please try logging in again.";
    }
    if (data.error_description) return data.error_description;
    if (data.error) return String(data.error);
  } catch {
  }
  return raw;
}

export function formatAuthErrorParam(error: string | null | undefined): string | null {
  if (!error) return null;

  if (error === "missing_oauth_env") {
    return "Discord login is not configured on the server. Add DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET in your hosting dashboard.";
  }
  if (error === "no_code") {
    return "Discord login was cancelled or interrupted. Please try again.";
  }

  let decoded = error;
  try {
    decoded = decodeURIComponent(error);
  } catch {
    decoded = error;
  }

  return formatDiscordOAuthError(decoded);
}

interface DiscordGuild {
  id: string;
  name: string;
  icon: string | null;
  permissions: string;
}

export async function exchangeDiscordCode(code: string, redirectUri?: string, reqUrl?: string) {
  const config = getDiscordOAuthConfig(reqUrl);
  const effectiveRedirectUri = redirectUri ?? config.redirectUri;

  const tokenRes = await fetch("https://discord.com/api/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      grant_type: "authorization_code",
      code,
      redirect_uri: effectiveRedirectUri,
    }),
  });

  if (!tokenRes.ok) {
    const err = await tokenRes.text();
    throw new Error(formatDiscordOAuthError(err));
  }

  const { access_token } = await tokenRes.json();

  const [userRes, guildsRes] = await Promise.all([
    fetch("https://discord.com/api/users/@me", {
      headers: { Authorization: `Bearer ${access_token}` },
    }),
    fetch("https://discord.com/api/users/@me/guilds", {
      headers: { Authorization: `Bearer ${access_token}` },
    }),
  ]);

  const user = await userRes.json();
  const rawGuilds = await guildsRes.json();

  const guilds: DiscordGuild[] = Array.isArray(rawGuilds)
    ? rawGuilds.map((g: DiscordGuild) => ({
        id: g.id,
        name: g.name,
        icon: g.icon,
        permissions: g.permissions,
      }))
    : [];

  return {
    user: {
      id: user.id as string,
      username: user.username as string,
      avatar: (user.avatar as string | null) ?? null,
    },
    guilds,
  };
}

export function createDiscordSessionResponse(
  reqUrl: string,
  session: { user: { id: string; username: string; avatar: string | null }; guilds: DiscordGuild[] },
) {
  const sid = crypto.randomUUID();
  sessionStore.set(sid, session);

  const res = NextResponse.redirect(new URL("/lyrics", reqUrl));
  const cookieOpts = {
    httpOnly: true,
    maxAge: 60 * 60 * 24,
    path: "/",
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
  };
  res.cookies.set("sid", sid, cookieOpts);
  let packed = encodeSessionCookie(session);
  if (packed.length > 3500) {
    packed = encodeSessionCookie({
      ...session,
      guilds: session.guilds.map((g) => ({ ...g, icon: null })),
    });
  }
  res.cookies.set(SESSION_COOKIE, packed, cookieOpts);
  res.cookies.set("discord_session", "", {
    httpOnly: true,
    maxAge: 0,
    path: "/",
    sameSite: "lax",
  });
  return res;
}
