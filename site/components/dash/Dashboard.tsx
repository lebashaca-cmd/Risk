"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { ApiFailure, dashApi } from "@/lib/dash-api";
import type { AccountStats, DashGuildCard, GuildPayload, MePayload } from "@/types/dash";
import { Editor } from "./Editor";
import { Notice, btnCls, btnPrimary } from "./ui";

const LOGIN_PROBLEMS: Record<string, (origin: string) => string> = {
  denied: () => "Sign-in was cancelled or expired. Try again.",
  secret: () => "Discord rejected the site's client secret. The site owner should copy DISCORD_CLIENT_SECRET again from the Developer Portal (OAuth2 page, Reset Secret) and update it on the host.",
  redirect: (o) => `Discord says the redirect address doesn't match. The site owner should add ${o}/api/auth/callback under OAuth2, Redirects in the Developer Portal.`,
  expired: () => "That sign-in link was already used or expired. Try again.",
  busy: () => "Discord is limiting requests from this site right now. Wait a minute and try again.",
  blocked: () => "Discord's firewall blocked the sign-in request. The site owner should set DISCORD_CLIENT_SECRET on the bot's host so the bot signs people in, then restart the bot.",
  helper: () => "The site couldn't use the bot to sign you in. The site owner should check that DASHBOARD_KEY matches on the site and the bot, and that DISCORD_CLIENT_SECRET is set on the bot.",
  unreachable: () => "The site couldn't reach Discord. Try again in a moment.",
  failed: () => "Discord didn't complete the sign-in. Try again in a moment.",
};

const compact = (n: number) => new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
const span = (s: number) => {
  if (s < 60) return s > 0 ? "<1m" : "0m";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m`;
};
const dateOf = (t: number) => new Date(t * 1000).toLocaleDateString("en", { year: "numeric", month: "short", day: "numeric" });

function Avatar({ url, name, size = 48 }: { url: string | null; name: string; size?: number }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer" className="shrink-0 rounded-2xl object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <span aria-hidden className="grid shrink-0 place-items-center rounded-2xl bg-white/10 font-semibold" style={{ width: size, height: size }}>
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

function SignIn({ reason, enabled }: { reason: string | null; enabled: boolean }) {
  const text = reason ? (LOGIN_PROBLEMS[reason] ?? LOGIN_PROBLEMS.failed)!(typeof window === "undefined" ? "" : window.location.origin) : null;
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-5 py-16 text-center">
      <h1 className="text-4xl font-semibold">Dashboard</h1>
      <p className="text-white/60">Change how Risk works in your server: welcome messages, logs, levels, auto-moderation and more.</p>
      {text && <Notice kind="error">{text}</Notice>}
      {enabled ? (
        <a href="/api/auth/login" className={cn(btnPrimary, "px-6 py-3 text-base")}>
          Sign in with Discord
        </a>
      ) : (
        <Notice>The dashboard isn&apos;t switched on yet. Check back soon.</Notice>
      )}
      <p className="text-xs text-white/35">Risk sees your Discord name, avatar and the servers you manage. It doesn&apos;t get your messages and can&apos;t act as you. See the <Link href="/privacy" className="underline">privacy policy</Link> for details.</p>
    </div>
  );
}

function AccountBar({ me }: { me: MePayload }) {
  const user = me.user!;
  const [stats, setStats] = useState<AccountStats | null | "off">(null);
  useEffect(() => {
    let alive = true;
    dashApi.account().then((a) => alive && setStats(a)).catch(() => alive && setStats("off"));
    return () => { alive = false; };
  }, []);
  const out = async () => {
    try { await dashApi.logout(); } catch { /* the cookie expires on its own */ }
    window.location.assign("/dashboard");
  };
  const a = typeof stats === "object" && stats ? stats : null;
  const pct = a && a.needed > 0 ? Math.min(100, Math.round((a.progress / a.needed) * 100)) : 0;
  const items: [string, string][] = a
    ? [["Total XP", compact(a.xp)], ["Rank", a.rank ? `#${a.rank.toLocaleString()}` : "Unranked"], ["Messages", compact(a.messages)], ["Best server level", a.bestLevel.toLocaleString()], ["Money", compact(a.money)], ["Servers with Risk", String(a.servers)], ["You manage", `${a.managed}${a.vip ? ` (${a.vip} VIP)` : ""}`], ["Streams", `${a.streams} (${span(a.streamSeconds)})`]]
    : [];
  return (
    <section aria-label="Your account" className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02]">
      <div className="h-24 bg-white/10 bg-cover bg-center" style={user.banner ? { backgroundImage: `url("${user.banner}")` } : user.accent ? { backgroundColor: user.accent } : undefined} />
      <div className="flex flex-wrap items-center gap-4 px-5 pb-4">
        <div className="-mt-8 rounded-2xl border-4 border-[#0b0a10]"><Avatar url={user.avatar} name={user.name} size={72} /></div>
        <div className="min-w-0 flex-1 pt-2">
          <h2 className="truncate text-lg font-semibold">{user.name}</h2>
          <p className="text-sm text-white/45">{[user.username && user.username !== user.name ? `@${user.username}` : "", user.created ? `On Discord since ${dateOf(user.created)}` : ""].filter(Boolean).join("  ·  ")}</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {user.tag && <span className="rounded-md bg-white/10 px-2 py-0.5 text-xs" title="Your Discord server tag">{user.tag.text}</span>}
            {user.nitro && <span className="rounded-md bg-white/10 px-2 py-0.5 text-xs">{user.nitro}</span>}
            {(user.badges ?? []).map((b) => <span key={b} className="rounded-md bg-white/10 px-2 py-0.5 text-xs">{b}</span>)}
          </div>
        </div>
        <div className="min-w-48 flex-1 pt-2" role="status">
          {stats === null && <span className="text-sm text-white/40">Loading your stats</span>}
          {stats === "off" && <span className="text-sm text-white/40">Your stats aren&apos;t available right now.</span>}
          {a && (
            <>
              <p className="flex justify-between text-sm"><strong>Level {a.level.toLocaleString()}</strong><span className="text-white/45">{a.progress.toLocaleString()} / {a.needed.toLocaleString()} XP to level {(a.level + 1).toLocaleString()}</span></p>
              <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Progress to the next level" className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-[#b9a0ff]" style={{ width: `${pct}%` }} /></div>
            </>
          )}
        </div>
        <button type="button" className={btnCls} onClick={out}>Sign out</button>
      </div>
      {items.length > 0 && (
        <dl className="grid grid-cols-2 gap-px border-t border-white/10 bg-white/10 sm:grid-cols-4">
          {items.map(([l, v]) => (
            <div key={l} className="bg-[#0b0a10] px-4 py-3"><dt className="text-xs text-white/40">{l}</dt><dd className="font-medium">{v}</dd></div>
          ))}
        </dl>
      )}
    </section>
  );
}

function ServerCard({ g }: { g: DashGuildCard }) {
  const body = (
    <>
      <Avatar url={g.icon} name={g.name} />
      <div className="min-w-0 flex-1">
        <strong className="block truncate">{g.name}</strong>
        <span className="text-sm text-white/45">{g.members ? `${g.members.toLocaleString()} members` : g.botPresent === true ? "Risk is here" : g.botPresent === false ? "Risk isn't here yet" : "Status unknown"}</span>
      </div>
    </>
  );
  const cls = "flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.02] p-4 transition-colors";
  if (g.botPresent === true) return <Link href={`/dashboard/${g.id}`} className={cn(cls, "hover:border-[#b9a0ff]/50 hover:bg-white/[0.05]")}>{body}<span className="text-sm text-[#b9a0ff]">Open settings</span></Link>;
  if (g.invite) return <a href={g.invite} rel="noopener" className={cn(cls, "hover:bg-white/[0.05]")}>{body}<span className="text-sm text-white/70">Add Risk</span></a>;
  return <div className={cn(cls, "opacity-60")}>{body}</div>;
}

export default function Dashboard({ guildId }: { guildId: string | null }) {
  const [me, setMe] = useState<MePayload | null>(null);
  const [payload, setPayload] = useState<GuildPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [reason] = useState<string | null>(() => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("login")));

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const m = await dashApi.me();
        if (!alive) return;
        setMe(m);
        if (m.user && guildId) {
          const p = await dashApi.guild(guildId);
          if (alive) setPayload(p);
        }
      } catch (e) {
        if (alive) setError(e instanceof ApiFailure ? e.message : "Something went wrong. Refresh the page and try again.");
      }
    })();
    return () => { alive = false; };
  }, [guildId]);

  return (
    <main className="relative mx-auto w-full max-w-7xl px-4 pb-16 pt-8">
      {error ? (
        <div className="mx-auto flex max-w-xl flex-col gap-4 py-12">
          <h1 className="text-2xl font-semibold">Dashboard</h1>
          <Notice kind="error">{error}</Notice>
          <div><Link href="/dashboard" className={btnCls}>Back to your servers</Link></div>
        </div>
      ) : !me ? (
        <p role="status" className="py-24 text-center text-white/45">Loading</p>
      ) : !me.user ? (
        <SignIn reason={reason} enabled={me.enabled} />
      ) : !guildId ? (
        <div className="flex flex-col gap-6">
          <h1 className="text-2xl font-semibold">Your servers</h1>
          <AccountBar me={me} />
          {me.botReachable === false && <Notice>Risk is offline right now, so server status can&apos;t be checked. Servers are listed anyway.</Notice>}
          {me.guilds.length === 0 && !me.botGuilds?.length ? (
            <Notice>You don&apos;t manage any servers. You need the Manage Server permission to change Risk&apos;s settings.</Notice>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{me.guilds.map((g) => <ServerCard key={g.id} g={g} />)}</div>
          )}
          {me.botGuilds && me.botGuilds.length > 0 && (
            <section className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">All servers Risk is in <span className="text-sm font-normal text-white/45">({me.botGuilds.length}, owner only)</span></h2>
                <input
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder="Search servers"
                  aria-label="Search servers"
                  className="w-full rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm outline-none focus:border-[#b9a0ff]/50 sm:w-64"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {me.botGuilds.filter((g) => !filter || g.name.toLowerCase().includes(filter.toLowerCase()) || g.id.includes(filter)).slice(0, 120).map((g) => <ServerCard key={g.id} g={g} />)}
              </div>
            </section>
          )}
          <p className="text-xs text-white/35">Only servers where you are the owner or have Manage Server or Administrator are listed. If a server is missing, sign out and back in to refresh the list.</p>
        </div>
      ) : !payload ? (
        <p role="status" className="py-24 text-center text-white/45">Loading</p>
      ) : (
        <div className="flex flex-col gap-6">
          <div className="flex items-center gap-4">
            <Avatar url={payload.guild.icon} name={payload.guild.name} />
            <div>
              <Link href="/dashboard" className="text-sm text-white/45 hover:text-white">All servers</Link>
              <h1 className="text-2xl font-semibold">{payload.guild.name}</h1>
            </div>
          </div>
          <AccountBar me={me} />
          <Editor payload={payload} guildId={guildId} />
        </div>
      )}
    </main>
  );
}
