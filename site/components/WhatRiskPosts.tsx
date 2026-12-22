"use client";

import { useEffect, useState } from "react";
import {
  IdCard,
  Music2,
  Pause,
  Play,
  Repeat,
  ShieldCheck,
  Shuffle,
  SkipForward,
  Square,
  Ticket,
  UserPlus,
  Volume2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useBotProfile } from "@/lib/use-bot-profile";

const NOW_PLAYING = {
  title: "Nightcall",
  artist: "Kavinsky",
  duration: 230,
};

function createdText(iso: string | null) {
  if (!iso) return "...";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "...";
  return date.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

const INITIAL_QUEUE = [
  { title: "Midnight City", duration: 243 },
  { title: "Redbone", duration: 326 },
  { title: "Instant Crush", duration: 337 },
];

function formatTime(totalSeconds: number) {
  const safe = Math.max(0, Math.min(totalSeconds, 59 * 60 + 59));
  const minutes = Math.floor(safe / 60);
  const seconds = Math.floor(safe % 60);
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function FeatureCard({
  icon: Icon,
  title,
  description,
  className,
  children,
}: {
  icon: React.ElementType;
  title: string;
  description: string;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex flex-col rounded-2xl border border-white/[0.07] bg-white/[0.02] p-6",
        className
      )}
    >
      <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-white/55">
        <Icon className="h-[18px] w-[18px]" />
      </div>
      <h3 className="mt-5 text-lg font-semibold text-white/90">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-white/40">{description}</p>
      {children}
    </div>
  );
}

const controlClass =
  "flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-[11px] text-white/55 transition-colors hover:bg-white/[0.08] hover:text-white/80";

function LivePlayer() {
  const [playing, setPlaying] = useState(true);
  const [elapsed, setElapsed] = useState(96);
  const [track, setTrack] = useState(NOW_PLAYING);
  const [queue, setQueue] = useState(INITIAL_QUEUE);
  const [loop, setLoop] = useState(false);
  const [shuffle, setShuffle] = useState(false);

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      setElapsed((current) => (current + 1 >= track.duration ? 0 : current + 1));
    }, 1000);
    return () => clearInterval(id);
  }, [playing, track.duration]);

  const skip = () => {
    const [next, ...rest] = queue;
    if (!next) return;
    setTrack({ title: next.title, artist: "Risk Radio", duration: next.duration });
    setQueue([...rest, { title: track.title, duration: track.duration }]);
    setElapsed(0);
    setPlaying(true);
  };

  const stop = () => {
    setPlaying(false);
    setElapsed(0);
  };

  return (
    <div className="mt-6 rounded-xl border border-white/[0.06] bg-black/40 p-4">
      <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.14em] text-white/30">
        <span>Now playing</span>
        <span className="flex items-center gap-1.5 normal-case tracking-normal text-white/35">
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              playing ? "bg-emerald-400/80" : "bg-white/20"
            )}
          />
          {playing ? "Live" : "Paused"}
        </span>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#b9a0ff]/70 to-[#3a2b3a]">
          <Music2 className="h-4 w-4 text-black/50" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm text-white/90">
            {track.title} <span className="text-white/30">-</span>{" "}
            <span className="text-white/45">{track.artist}</span>
          </p>
          <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-[#b9a0ff]/70 transition-[width] duration-1000 ease-linear"
              style={{ width: `${Math.min((elapsed / track.duration) * 100, 100)}%` }}
            />
          </div>
        </div>
        <span className="shrink-0 text-[11px] tabular-nums text-white/30">
          {formatTime(elapsed)}
          <span className="text-white/20"> / {formatTime(track.duration)} left</span>
        </span>
      </div>

      <div className="mt-4 space-y-1">
        {queue.map((song, index) => (
          <div
            key={`${song.title}-${index}`}
            className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-[11px] text-white/40"
          >
            <span className="w-3 tabular-nums text-white/25">{index + 1}</span>
            <span className="min-w-0 flex-1 truncate">{song.title}</span>
            <span className="tabular-nums text-white/25">{formatTime(song.duration)}</span>
          </div>
        ))}
      </div>

      <div className="mt-4 flex items-center gap-2 text-[11px] text-white/30">
        <Volume2 className="h-3 w-3 shrink-0" />
        <div className="h-1 w-20 overflow-hidden rounded-full bg-white/10">
          <div className="h-full w-2/3 rounded-full bg-white/30" />
        </div>
        <span className="tabular-nums text-white/25">65%</span>
        <span className="ml-auto flex items-center gap-1.5">
          <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-white/45">
            Bass boost
          </span>
          <span className="flex items-center gap-1 rounded bg-emerald-300/10 px-1.5 py-0.5 text-[10px] text-emerald-200/60">
            <span className="h-1 w-1 rounded-full bg-emerald-300/70" />
            Auto DJ
          </span>
        </span>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        <button onClick={() => setPlaying((v) => !v)} className={controlClass}>
          {playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          {playing ? "Pause" : "Play"}
        </button>
        <button onClick={skip} className={controlClass}>
          <SkipForward className="h-3 w-3" />
          Skip
        </button>
        <button
          onClick={() => setLoop((v) => !v)}
          className={cn(controlClass, loop && "border-white/20 bg-white/[0.1] text-white/80")}
        >
          <Repeat className="h-3 w-3" />
          Loop
        </button>
        <button
          onClick={() => setShuffle((v) => !v)}
          className={cn(controlClass, shuffle && "border-white/20 bg-white/[0.1] text-white/80")}
        >
          <Shuffle className="h-3 w-3" />
          Shuffle
        </button>
        <button onClick={stop} className={controlClass}>
          <Square className="h-3 w-3" />
          Stop
        </button>
      </div>
    </div>
  );
}

export function WhatRiskPosts() {
  const profile = useBotProfile();
  return (
    <section className="mx-auto max-w-6xl px-4 py-24">
      <div className="max-w-2xl">
        <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          What Risk posts{" "}
          <span className="bg-gradient-to-r from-white/75 to-[#b9a0ff] bg-clip-text text-transparent">
            in your server
          </span>
        </h2>
        <p className="mt-3 text-sm text-white/40 sm:text-base">
          Short, clean messages that look the same everywhere.
        </p>
      </div>

      <div className="mt-10 grid gap-4 lg:grid-cols-3">
        <FeatureCard
          icon={Music2}
          title="Music with a live panel"
          description="Queue, time left, volume, EQ, sound modes and an Auto DJ that keeps songs coming."
          className="lg:col-span-2"
        >
          <LivePlayer />
        </FeatureCard>

        <FeatureCard
          icon={IdCard}
          title="Cards, not clutter"
          description="User, server and bot info in tidy cards with buttons for the avatar and banner."
        >
          <div className="mt-6 rounded-xl border border-white/[0.06] bg-black/40 p-4">
            <div className="flex items-center gap-3">
              <img
                src={profile.avatar}
                alt={profile.name}
                width={40}
                height={40}
                className="h-10 w-10 shrink-0 rounded-full border border-white/10 object-cover"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-white/90">{profile.name}</p>
                <p className="truncate text-[11px] text-white/35">@{profile.username}</p>
              </div>
            </div>

            <div className="mt-4 space-y-1.5 text-[11px]">
              <div className="flex items-baseline justify-between gap-3">
                <span className="shrink-0 text-white/25">Created</span>
                <span className="truncate text-white/45">{createdText(profile.created)}</span>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <span className="shrink-0 text-white/25">Servers</span>
                <span className="truncate text-white/45">{profile.guilds?.toLocaleString() ?? "..."}</span>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <span className="shrink-0 text-white/25">Commands</span>
                <span className="truncate text-white/45">{profile.commands?.toLocaleString() ?? "..."}</span>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <span className="shrink-0 text-white/25">Prefixes</span>
                <span className="flex gap-1 truncate">
                  {["!", "?", ","].map((p) => (
                    <span key={p} className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-white/50">{p}</span>
                  ))}
                </span>
              </div>
            </div>

            <div className="mt-4 flex gap-1.5">
              <span className="rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-white/55">
                Avatar
              </span>
              <span className="rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-white/55">
                Banner
              </span>
            </div>
          </div>
        </FeatureCard>

        <FeatureCard
          icon={UserPlus}
          title="Welcome your members"
          description="Greet people with your own message, role and channel."
        >
          <div className="mt-6 rounded-xl border border-white/[0.06] bg-black/40 p-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#9d7bff] to-[#6d4fe0] text-xs font-semibold text-white">A</span>
              <p className="truncate text-sm text-white/90">Welcome, Alex!</p>
            </div>
            <p className="mt-2 text-[11px] text-white/35">You are member #1,204</p>
            <p className="mt-2 text-[11px] leading-relaxed text-white/40">
              Read the rules in <span className="text-[#b9a0ff]">#rules</span>, pick your roles and
              say hi in <span className="text-[#b9a0ff]">#chat</span>.
            </p>
          </div>
        </FeatureCard>

        <FeatureCard
          icon={ShieldCheck}
          title="Moderation and logs"
          description="Timeouts, bans, anti-raid and a log of what happened."
        >
          <div className="mt-6 space-y-2">
            <div className="rounded-xl border border-white/[0.06] bg-black/40 p-3">
              <p className="text-[11px] text-white/45">
                Timeout <span className="text-white/85">Alex</span> for 10 minutes
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-white/30">
                Reason: spam. Logged in #mod-log with the case number.
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-white/[0.06] bg-black/40 px-3 py-2">
              <span className="shrink-0 rounded bg-amber-300/10 px-1.5 py-0.5 text-[10px] text-amber-200/70">
                Anti-raid
              </span>
              <p className="truncate text-[11px] text-white/30">12 joins in 60s, new accounts held</p>
            </div>
          </div>
        </FeatureCard>

        <FeatureCard
          icon={Ticket}
          title="Tickets"
          description="Private support channels with transcripts."
        >
          <div className="mt-6 rounded-xl border border-white/[0.06] bg-black/40 p-4">
            <p className="text-sm text-white/90">Support</p>
            <p className="mt-1 text-[11px] leading-relaxed text-white/35">
              Press the button to open a private ticket.
            </p>
            <div className="mt-3 flex gap-1.5">
              <span className="rounded-md bg-white/[0.1] px-2.5 py-1 text-[11px] text-white/70">
                Open ticket
              </span>
              <span className="rounded-md border border-white/10 px-2.5 py-1 text-[11px] text-white/40">
                Transcript
              </span>
            </div>
          </div>
        </FeatureCard>
      </div>
    </section>
  );
}
