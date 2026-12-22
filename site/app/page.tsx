"use client";

import { useBotProfile } from "@/lib/use-bot-profile";
import Link from "next/link";
import { SiDiscord } from "react-icons/si";
import { IoTerminal } from "react-icons/io5";
import { MoreFeatures } from "@/components/MoreFeatures";
import { WhatRiskPosts } from "@/components/WhatRiskPosts";
import { BsStack } from "react-icons/bs";
import { useState, useEffect, useCallback } from "react";

interface GuildItem {
  name: string;
  memberCount: number;
  icon: string;
}

const MIN_SERVER_MEMBERS = 3000;

function ServerStrip() {
  const [stats, setStats] = useState({ users: 2449, guilds: 2 });
  const [guilds, setGuilds] = useState<GuildItem[]>([]);

  const fetchGuilds = useCallback(async () => {
    try {
      const res = await fetch("/api/status");
      if (!res.ok) return;
      const data = await res.json();
      if (data.users || data.guilds) {
        setStats({
          users: typeof data.users === "number" ? data.users : 2449,
          guilds: typeof data.guilds === "number" ? data.guilds : (Array.isArray(data.guildList) ? data.guildList.length : 2),
        });
      }
      if (Array.isArray(data.guildList) && data.guildList.length > 0) {
        const list: GuildItem[] = data.guildList
          .map((g: any) => ({
            name: g.name,
            memberCount: g.memberCount || g.members || 0,
            icon: g.icon
              ? (g.icon.startsWith("http") ? g.icon : `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png?size=128`)
              : "https://cdn.discordapp.com/icons/1490477179266662630/83f8b18cb8ccfa3adfad2978d79c8e04.webp?size=128",
          }))
          .filter((g: GuildItem) => g.memberCount >= MIN_SERVER_MEMBERS);
        if (data.guildList.length > 0) {
          setGuilds(list);
          return;
        }
      }
      setTimeout(fetchGuilds, 5000);
    } catch { }
  }, []);

  useEffect(() => {
    fetchGuilds();
  }, [fetchGuilds]);

  const renderList = guilds.length < 4 ? [...guilds, ...guilds, ...guilds] : guilds;

  return (
    <div className="w-full max-w-2xl mx-auto flex flex-col items-center gap-3 pt-3">
      <style>{`
        @keyframes marquee-scroll {
          0% {
            transform: translateX(0);
          }
          100% {
            transform: translateX(-50%);
          }
        }
        .marquee-container {
          display: flex;
          width: max-content;
          animation: marquee-scroll 24s linear infinite;
        }
        .marquee-container:hover {
          animation-play-state: paused;
        }
      `}</style>

      <p className="text-white/60 text-xs sm:text-sm font-normal tracking-wide text-center">
        Powering <span className="text-white font-semibold">{stats.users.toLocaleString()}</span> users within <span className="text-white font-semibold">{stats.guilds.toLocaleString()}</span> Servers
      </p>

      {guilds.length === 0 ? (
        <p className="text-white/40 text-xs italic py-1">
          No servers with 3,000+ members yet.
        </p>
      ) : (
      <div
        className="w-full overflow-hidden relative py-1"
        style={{
          maskImage: "linear-gradient(to right, transparent, black 15%, black 85%, transparent)",
          WebkitMaskImage: "linear-gradient(to right, transparent, black 15%, black 85%, transparent)",
        }}
      >
        <div className="marquee-container">
          <div className="flex items-center gap-10 shrink-0 pr-10">
            {renderList.map((s, i) => (
              <div
                key={`a-${i}`}
                className="flex items-center gap-3 shrink-0 select-none"
              >
                <img
                  src={s.icon}
                  alt={s.name}
                  className="w-9 h-9 rounded-full object-cover shrink-0 border border-white/10"
                />
                <div className="flex flex-col items-start leading-tight">
                  <span className="text-white text-sm font-semibold whitespace-nowrap">
                    {s.name}
                  </span>
                  <span className="text-white/45 text-[11px] font-normal whitespace-nowrap mt-0.5">
                    {s.memberCount.toLocaleString()} members
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-10 shrink-0 pr-10" aria-hidden="true">
            {renderList.map((s, i) => (
              <div
                key={`b-${i}`}
                className="flex items-center gap-3 shrink-0 select-none"
              >
                <img
                  src={s.icon}
                  alt={s.name}
                  className="w-9 h-9 rounded-full object-cover shrink-0 border border-white/10"
                />
                <div className="flex flex-col items-start leading-tight">
                  <span className="text-white text-sm font-semibold whitespace-nowrap">
                    {s.name}
                  </span>
                  <span className="text-white/45 text-[11px] font-normal whitespace-nowrap mt-0.5">
                    {s.memberCount.toLocaleString()} members
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      )}
    </div>
  );
}

const faqs = [
  { q: "Is Risk free to use?", a: "Risk has a free tier available to all servers. A premium plan is also available for a one time payment of $7, unlocking additional features forever." },
  { q: "How do I invite Risk?", a: "Click the \"Invite Bot\" button at the top of this page and follow the Discord authorization flow." },
  { q: "What permissions does Risk need?", a: "Risk requests only the permissions it needs to function   such as managing messages, roles, and members for moderation features." },
  { q: "Where can I get support?", a: "Join our support server via the Support link in the navigation bar and open a ticket." },
];

function FAQ() {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <section className="px-4 pb-24 max-w-3xl mx-auto">
      <div className="text-center mb-12">
        <h2 className="text-3xl font-semibold text-gradient mb-3">Frequently asked questions</h2>
        <p className="text-white/50 max-w-md mx-auto">Got questions? We&apos;ve got answers.</p>
      </div>
      <div className="flex flex-col gap-3">
        {faqs.map((f, i) => (
          <div key={i} className="glass-panel overflow-hidden">
            <button
              className="w-full flex items-center justify-between px-6 py-4 text-left text-white font-medium hover:bg-white/5 transition-colors"
              onClick={() => setOpen(open === i ? null : i)}
            >
              {f.q}
              <span className="ml-4 text-[#b9a0ff] text-lg leading-none">{open === i ? "−" : "+"}</span>
            </button>
            {open === i && (
              <p className="px-6 pb-4 text-white/50 text-sm leading-relaxed">{f.a}</p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

export default function HomePage() {
  const profile = useBotProfile();
  return (
    <>
      <main className="relative isolate min-h-[calc(100vh-5rem)] flex flex-col items-center justify-center px-4 pt-24 pb-16">
        <div
          className="pointer-events-none absolute inset-0 -z-10 overflow-hidden bg-[#0b0a10]"
          aria-hidden="true"
        >
          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(50% 42% at 50% 0%, rgba(125,90,240,0.42), transparent 72%), radial-gradient(36% 30% at 88% 30%, rgba(157,123,255,0.16), transparent 70%), radial-gradient(30% 28% at 6% 55%, rgba(109,79,224,0.14), transparent 72%)",
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(to bottom, rgba(11,10,16,0) 0%, rgba(11,10,16,0.3) 45%, #0b0a10 88%, #0b0a10 100%)",
            }}
          />
        </div>
        <div className="max-w-3xl w-full mx-auto text-center space-y-8">
          <div className="space-y-5">
            <div className="flex justify-center mb-2">
              <img
                src={profile.avatar}
                alt={profile.name}
                width={112}
                height={112}
                className="h-28 w-28 rounded-full object-cover ring-2 ring-[#9d7bff]/40 shadow-[0_0_40px_rgba(157,123,255,0.35)]"
              />
            </div>
            <h1
              className="text-5xl sm:text-6xl md:text-[4.5rem] font-bold tracking-tight leading-[1.1]"
              style={{
                background: "linear-gradient(135deg, #b9a0ff 0%, #b9a0ff 60%, #b9a0ff 100%)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
                backgroundClip: "text",
              }}
            >
              Risk
            </h1>
            <p className="text-white/55 text-lg sm:text-xl max-w-xl mx-auto leading-relaxed">
              Music, moderation, tickets, levels, welcome messages and more in one Discord bot.{" "}
              <span className="relative inline-block whitespace-nowrap">
                <span
                  className="font-medium"
                  style={{
                    backgroundImage: "linear-gradient(to right, #9d7bff, #ffffff)",
                    WebkitBackgroundClip: "text",
                    WebkitTextFillColor: "transparent",
                    backgroundClip: "text",
                  }}
                >
                  Start a command with !, ?
                </span>
                <svg
                  className="absolute left-0 -bottom-1 w-full h-[6px] pointer-events-none overflow-visible"
                  viewBox="0 0 120 11"
                  fill="none"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="multiPurposeSquiggle" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#9d7bff" />
                      <stop offset="100%" stopColor="#ffffff" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M 0,5.5 Q 10,1.5 20,5.5 T 40,5.5 T 60,5.5 T 80,5.5 T 100,5.5 T 120,5.5"
                    stroke="url(#multiPurposeSquiggle)"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>{" "}
              or whichever you like.
            </p>
            <ServerStrip />
          </div>

          <div className="flex flex-wrap gap-3 justify-center pt-2">
            <Link
              href="/invite"
              className="inline-flex items-center gap-2.5 px-6 py-3 rounded-xl text-sm font-semibold bg-white/12 text-white border border-white/20 hover:bg-white/20 transition-all duration-200 backdrop-blur-sm"
            >
              <SiDiscord size={15} />
              Invite Bot
            </Link>
            <Link
              href="/commands"
              className="inline-flex items-center gap-2.5 px-6 py-3 rounded-xl text-sm font-semibold bg-white/6 text-white/75 border border-white/10 hover:bg-white/12 hover:text-white transition-all duration-200 backdrop-blur-sm"
            >
              <IoTerminal size={15} />
              View Commands
            </Link>
          </div>
        </div>
      </main>

      <WhatRiskPosts />

      <MoreFeatures />

      <FAQ />

      <section className="px-4 pb-32 max-w-3xl mx-auto text-center">
        <div className="glass-panel p-10 flex flex-col items-center gap-6">
          <BsStack size={32} style={{ color: "#b9a0ff" }} />
          <h2 className="text-3xl font-semibold text-gradient">Ready to get started?</h2>
          <p className="text-white/50 max-w-sm">Add Risk to your server today and experience the difference.</p>
          <Link
            href="/invite"
            className="inline-flex items-center gap-2.5 px-7 py-3 rounded-xl text-sm font-semibold bg-white/12 text-white border border-white/20 hover:bg-white/20 transition-all duration-200 backdrop-blur-sm"
          >
            <SiDiscord size={15} />
            Invite Risk
          </Link>
        </div>
      </section>
    </>
  );
}
