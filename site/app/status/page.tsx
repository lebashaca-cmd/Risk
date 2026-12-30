"use client";

import { PlasmaBackground } from "@/components/background/PlasmaBackground";
import { useEffect, useState, useCallback } from "react";
import { Server, Users, Wifi, Layers } from "lucide-react";
import Loader from "@/components/loading/Loader";
import { IoPeople } from "react-icons/io5";
import { HiServer } from "react-icons/hi";
import { FaWifi } from "react-icons/fa6";
import { BsStack } from "react-icons/bs";
import { IoMusicalNotes } from "react-icons/io5";

interface ShardInfo {
  id: number;
  latency: number;
  guilds: number;
  users: number;
  status?: string;
}

interface PlayingTrack {
  title: string;
  author: string;
  url: string | null;
  cover: string | null;
  paused: boolean;
  server: string;
  serverIcon: string | null;
  join: string | null;
}

interface StatusData {
  music?: { servers: number; tracks: PlayingTrack[] };
  status: string;
  latency: number;
  guilds: number;
  users: number;
  shards?: ShardInfo[] | number;
}

function StatCard({
  icon,
  label,
  value,
  unit,
  className = "",
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  unit?: string;
  className?: string;
}) {
  return (
    <div className={`glass-panel p-5 transition-colors hover:bg-[#b9a0ff]/[0.02] ${className}`}>
      <div className="flex items-center gap-3 mb-4">
        <div className="p-2 rounded-lg bg-[#b9a0ff]/10 text-[#b9a0ff] border border-[#b9a0ff]/20">
          {icon}
        </div>
        <div className="text-white/50 text-xs sm:text-sm font-medium">{label}</div>
      </div>
      <div className="text-3xl sm:text-4xl font-semibold text-white tracking-tight">
        {value}
        {unit && <span className="text-lg text-white/60 ml-1">{unit}</span>}
      </div>
    </div>
  );
}

function ShardRow({ shard }: { shard: ShardInfo }) {
  const isOnline = (shard.status ?? "online").toLowerCase() === "online";

  return (
    <div className="rounded-lg border border-[#b9a0ff]/15 bg-[#b9a0ff]/[0.02] px-3 py-3 sm:px-4 hover:bg-[#b9a0ff]/[0.035] transition-colors">
      <div className="grid grid-cols-2 md:grid-cols-12 gap-3 md:gap-4 items-center">
        <div className="md:col-span-2">
          <p className="text-[11px] text-white/45 uppercase tracking-wide mb-1 md:hidden">
            Shard
          </p>
          <p className="text-sm font-medium text-white">#{shard.id}</p>
        </div>

        <div className="md:col-span-3">
          <p className="text-[11px] text-white/45 uppercase tracking-wide mb-1 md:hidden">
            Status
          </p>
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-[11px] font-medium border ${
              isOnline
                ? "bg-emerald-400/10 text-emerald-300 border-emerald-400/20"
                : "bg-red-400/10 text-red-300 border-red-400/20"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isOnline ? "bg-emerald-300" : "bg-red-300"
              }`}
            />
            {isOnline ? "Online" : "Offline"}
          </span>
        </div>

        <div className="md:col-span-2">
          <p className="text-[11px] text-white/45 uppercase tracking-wide mb-1 md:hidden">
            Latency
          </p>
          <p className="text-sm font-medium text-white/90">{Math.round(shard.latency)}ms</p>
        </div>

        <div className="md:col-span-2">
          <p className="text-[11px] text-white/45 uppercase tracking-wide mb-1 md:hidden">
            Servers
          </p>
          <p className="text-sm font-medium text-white/90">
            {shard.guilds.toLocaleString()}
          </p>
        </div>

        <div className="md:col-span-3">
          <p className="text-[11px] text-white/45 uppercase tracking-wide mb-1 md:hidden">
            Users
          </p>
          <p className="text-sm font-medium text-white/90">
            {shard.users.toLocaleString()}
          </p>
        </div>
      </div>
    </div>
  );
}

function NowPlayingCard({ track }: { track: PlayingTrack }) {
  const [coverFailed, setCoverFailed] = useState(false);
  return (
    <div className="flex items-center gap-4 rounded-xl border border-[#b9a0ff]/15 bg-[#b9a0ff]/[0.02] p-3 hover:bg-[#b9a0ff]/[0.035] transition-colors">
      <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-[#b9a0ff]/20 bg-[#b9a0ff]/10">
        {track.cover && !coverFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={track.cover} alt="" referrerPolicy="no-referrer" loading="lazy" onError={() => setCoverFailed(true)} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[#b9a0ff]">
            <IoMusicalNotes size={24} />
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-white" title={track.title}>{track.title}</p>
        {track.author && <p className="truncate text-xs text-white/50">{track.author}</p>}
        {track.server && (
          <p className="mt-1 flex min-w-0 items-center gap-1.5 text-[11px] text-white/45">
            {track.serverIcon && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={track.serverIcon} alt="" referrerPolicy="no-referrer" loading="lazy" className="h-3.5 w-3.5 shrink-0 rounded-full" />
            )}
            <span className="truncate" title={track.server}>in {track.server}</span>
            {track.join && (
              <a
                href={track.join}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 rounded border border-[#b9a0ff]/25 px-1.5 py-px text-[10px] text-[#d6c9ff] transition-colors hover:bg-[#b9a0ff]/15"
              >
                Join
              </a>
            )}
            {track.paused && <span className="shrink-0 text-white/35">· Paused</span>}
          </p>
        )}
        {!track.server && track.paused && <p className="mt-0.5 text-[11px] text-white/40">Paused</p>}
      </div>
      {track.url && (
        <a
          href={track.url}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 rounded-lg border border-[#b9a0ff]/25 bg-[#b9a0ff]/10 px-3 py-1.5 text-xs font-medium text-[#d6c9ff] transition-colors hover:bg-[#b9a0ff]/20"
        >
          Listen
        </a>
      )}
    </div>
  );
}

export default function StatusPage() {
  const [data, setData] = useState<StatusData | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/status");
      if (res.ok) {
        setData(await res.json());
        setLastUpdated(new Date());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
    const id = setInterval(fetchStatus, 15000);
    return () => clearInterval(id);
  }, [fetchStatus]);

 
  const shardArray: ShardInfo[] = (() => {
    if (!data) return [];
    if (Array.isArray(data.shards) && data.shards.length > 0) return data.shards;
    const count = typeof data.shards === "number" && data.shards > 0 ? data.shards : 1;
    return Array.from({ length: count }, (_, i) => ({
      id: i,
      latency: data.latency ?? 0,
      guilds: count > 0 ? Math.round((data.guilds ?? 0) / count) : 0,
      users: count > 0 ? Math.round((data.users ?? 0) / count) : 0,
      status: data.status,
    }));
  })();

  const shardCount = data ? shardArray.length || (typeof data.shards === "number" ? data.shards : 0) : 0;
  const isOnline = data?.status?.toLowerCase() === "online";

  if (loading) return <Loader />;

  return (
    <main className="relative flex min-h-screen items-start justify-center px-4 z-10 py-20 sm:py-24">
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#0b0a10]" aria-hidden="true">
        <PlasmaBackground className="absolute inset-0 opacity-70" />
        <div className="absolute inset-0 bg-[#0b0a10]/55" />
      </div>
      <div className="flex flex-col gap-6 sm:gap-8 max-w-6xl w-full">
        <div className="w-full">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-3xl sm:text-4xl md:text-5xl font-medium mb-2 flex items-center gap-3">
                <BsStack className="w-8 h-8 sm:w-10 sm:h-10 text-white" />
                <span className="text-gradient">Status</span>
              </h1>
              <p className="text-white/60 text-sm sm:text-base">
                Live overview of Risk&apos;s performance and shard health.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <span
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border ${
                  isOnline
                    ? "bg-emerald-400/10 text-emerald-300 border-emerald-400/20"
                    : "bg-red-400/10 text-red-300 border-red-400/20"
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    isOnline ? "bg-emerald-300" : "bg-red-300"
                  }`}
                />
                {isOnline ? "All systems operational" : "Bot API unavailable"}
              </span>
            </div>
          </div>

          {lastUpdated && (
            <p className="text-white/35 text-xs mt-4">
              Last updated: {lastUpdated.toLocaleTimeString()}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-4 sm:gap-5">
          <StatCard
            icon={<HiServer size={18} />}
            label="Total Guilds"
            value={(data?.guilds ?? 0).toLocaleString()}
          />
          <StatCard
            icon={<IoPeople size={18} />}
            label="Total Users"
            value={(data?.users ?? 0).toLocaleString()}
          />
          <StatCard
            icon={<FaWifi size={18} />}
            label="Latency"
            value={data?.latency ?? " "}
            unit="ms"
          />
          <StatCard
            icon={<BsStack size={18} />}
            label="Shards"
            value={shardCount}
          />
          <StatCard
            className="sm:col-span-2"
            icon={<IoMusicalNotes size={18} />}
            label="Playing music"
            value={(data?.music?.servers ?? 0).toLocaleString()}
            unit={(data?.music?.servers ?? 0) === 1 ? "server" : "servers"}
          />
        </div>

        <div className="w-full glass-panel p-6 sm:p-7">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-[#b9a0ff]/10 rounded-lg text-[#b9a0ff] border border-[#b9a0ff]/20">
                <BsStack size={18} />
              </div>
              <h3 className="text-lg sm:text-xl font-semibold text-white">Shards</h3>
            </div>
            <div className="px-3 py-1 bg-[#b9a0ff]/10 rounded-lg border border-[#b9a0ff]/20">
              <span className="text-[#b9a0ff] text-xs sm:text-sm font-medium">
                {shardCount} {shardCount === 1 ? "Shard" : "Shards"}
              </span>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="hidden md:grid md:grid-cols-12 gap-4 px-4 text-[11px] uppercase tracking-wide text-white/45">
              <span className="md:col-span-2">Shard</span>
              <span className="md:col-span-3">Status</span>
              <span className="md:col-span-2">Latency</span>
              <span className="md:col-span-2">Servers</span>
              <span className="md:col-span-3">Users</span>
            </div>
            {shardArray.length > 0 ? (
              shardArray.map((shard) => (
                <ShardRow key={shard.id} shard={shard} />
              ))
            ) : (
              <div className="py-6 text-center text-white/40 text-sm">
                No shard data available
              </div>
            )}
          </div>
        </div>

        <div className="w-full glass-panel p-6 sm:p-7">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-[#b9a0ff]/10 rounded-lg text-[#b9a0ff] border border-[#b9a0ff]/20">
                <IoMusicalNotes size={18} />
              </div>
              <h3 className="text-lg sm:text-xl font-semibold text-white">Now playing</h3>
            </div>
          </div>
          {(data?.music?.tracks?.length ?? 0) > 0 ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {data!.music!.tracks.map((track, i) => (
                <NowPlayingCard key={`${track.url ?? track.title}-${i}`} track={track} />
              ))}
            </div>
          ) : (
            <div className="py-6 text-center text-white/40 text-sm">Nothing is playing right now.</div>
          )}
        </div>

      </div>
    </main>
  );
}
