"use client";

import { useEffect, useState } from "react";

export type BotProfile = {
  id: string | null;
  name: string;
  username: string;
  avatar: string;
  banner: string | null;
  created: string | null;
  commands: number | null;
  guilds: number | null;
  users: number | null;
  online: boolean | null;
};

// Shown until Discord's answer arrives, and kept if the bot can't be reached.
export const FALLBACK_PROFILE: BotProfile = {
  id: null,
  name: "Risk",
  username: "risk",
  avatar: "/Risk.gif",
  banner: null,
  created: null,
  commands: null,
  guilds: null,
  users: null,
  online: null,
};

let cached: BotProfile | null = null;
let pending: Promise<BotProfile> | null = null;

function load(): Promise<BotProfile> {
  if (cached) return Promise.resolve(cached);
  pending ??= fetch("/api/status")
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
    .then((data) => {
      const p = data?.profile;
      cached = {
        ...FALLBACK_PROFILE,
        ...(p
          ? {
              id: p.id ?? null,
              name: p.name || FALLBACK_PROFILE.name,
              username: p.username || FALLBACK_PROFILE.username,
              avatar: p.avatar || FALLBACK_PROFILE.avatar,
              banner: p.banner ?? null,
              created: p.created ?? null,
              commands: typeof p.commands === "number" ? p.commands : null,
            }
          : {}),
        guilds: typeof data?.guilds === "number" ? data.guilds : null,
        users: typeof data?.users === "number" ? data.users : null,
        online: data?.status ? data.status === "online" : null,
      };
      return cached;
    })
    .catch(() => FALLBACK_PROFILE)
    .finally(() => {
      pending = null;
    });
  return pending;
}

/** Risk's live Discord profile (name, avatar, counts). Starts as the static Risk profile. */
export function useBotProfile(): BotProfile {
  const [profile, setProfile] = useState<BotProfile>(cached ?? FALLBACK_PROFILE);
  useEffect(() => {
    let alive = true;
    load().then((p) => alive && setProfile(p));
    return () => {
      alive = false;
    };
  }, []);
  return profile;
}
