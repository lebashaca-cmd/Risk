import http from "node:http";
import https from "node:https";

const DEFAULT_BOT_API_URL = "https://uison65lds.apps.bot-hosting.cloud";
const DEFAULT_BOT_API_BACKUP_URL = "https://uison65lds.apps.bot-hosting.cloud";
const configuredUrl = process.env.BOT_API_URL?.trim() || DEFAULT_BOT_API_URL;
const configuredBackupUrl = process.env.BOT_API_BACKUP_URL?.trim() || DEFAULT_BOT_API_BACKUP_URL;
const REQUEST_TIMEOUT_MS = 10_000;

export const botApiUrl = configuredUrl.replace(/\/+$/, "");
export const botApiBackupUrl = configuredBackupUrl.replace(/\/+$/, "");

export function botApiHeaders(headers: Record<string, string> = {}) {
  const next = { ...headers };
  if (process.env.BOT_API_KEY) {
    next.Authorization = `Bearer ${process.env.BOT_API_KEY}`;
  }
  return next;
}

export function botApiAvailable() {
  return Boolean(botApiUrl);
}

export type BotResponse = {
  ok: boolean;
  status: number;
  text: string;
  json: <T = unknown>() => T;
};

async function doFetch(
  baseUrl: string,
  path: string,
  init: { method?: string; body?: string; headers?: Record<string, string> } = {},
): Promise<BotResponse> {
  const url = new URL(
    path.startsWith("http")
      ? path
      : `${baseUrl}${path.startsWith("/") ? path : `/${path}`}`,
  );
  const isHttps = url.protocol === "https:";
  const lib = isHttps ? https : http;
  const headers = botApiHeaders({
    Accept: "application/json",
    ...(init.headers ?? {}),
  });
  if (init.body) {
    if (!headers["Content-Type"]) headers["Content-Type"] = "application/json";
    headers["Content-Length"] = String(Buffer.byteLength(init.body));
  }

  return new Promise((resolve, reject) => {
    const req = lib.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || (isHttps ? 443 : 80),
        path: `${url.pathname}${url.search}`,
        method: (init.method ?? "GET").toUpperCase(),
        headers,
        family: 4,
        timeout: REQUEST_TIMEOUT_MS,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          const status = res.statusCode ?? 0;
          resolve({
            ok: status >= 200 && status < 300,
            status,
            text,
            json: <T = unknown>() => {
              try {
                return JSON.parse(text) as T;
              } catch {
                return {} as T;
              }
            },
          });
        });
      },
    );

    req.on("timeout", () => {
      req.destroy();
      reject(new Error(`Bot API timeout after ${REQUEST_TIMEOUT_MS}ms`));
    });
    req.on("error", reject);
    if (init.body) req.write(init.body);
    req.end();
  });
}

export async function botFetch(
  path: string,
  init: { method?: string; body?: string; headers?: Record<string, string> } = {},
): Promise<BotResponse> {
  if (!botApiUrl) {
    throw new Error("Bot API is not configured");
  }

  try {
    return await doFetch(botApiUrl, path, init);
  } catch (primaryErr) {
    console.warn("[bot-api] Primary failed, trying backup:", primaryErr);
    return doFetch(botApiBackupUrl, path, init);
  }
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

function maybeMsToSeconds(value: number | null): number {
  if (value == null) return 0;
  return value > 10_000 ? Math.round(value / 1000) : value;
}

function mapSong(raw: Record<string, unknown> | null | undefined) {
  if (!raw || typeof raw !== "object") return null;
  const info =
    raw.info && typeof raw.info === "object" ? (raw.info as Record<string, unknown>) : {};

  const title = String(raw.title ?? info.title ?? "").trim();
  if (!title) return null;

  const art = String(
    raw.art ??
      raw.artwork ??
      raw.thumbnail ??
      raw.artworkUrl ??
      raw.image ??
      info.artworkUrl ??
      info.artwork ??
      "",
  );

  return {
    title,
    artist: String(raw.artist ?? raw.author ?? info.author ?? "Unknown"),
    art,
    elapsed: maybeMsToSeconds(
      asNumber(raw.elapsed ?? raw.position ?? raw.progress ?? info.position),
    ),
    duration: maybeMsToSeconds(
      asNumber(raw.duration ?? raw.length ?? raw.total ?? info.length ?? info.duration),
    ),
    lyrics: raw.lyrics ?? raw.lyric ?? raw.syncedLyrics ?? raw.plainLyrics ?? info.lyrics ?? "",
    lyric: raw.lyric,
    syncedLyrics: raw.syncedLyrics,
    plainLyrics: raw.plainLyrics,
  };
}

function mapQueueItem(raw: unknown) {
  if (!raw || typeof raw !== "object") return null;
  const song = mapSong(raw as Record<string, unknown>);
  if (!song) return null;
  return { title: song.title, artist: song.artist, art: song.art };
}

export function normalizeNowPlaying(data: unknown) {
  if (!data || typeof data !== "object") {
    return { song: null, queue: [] as { title: string; artist: string; art: string }[], paused: false };
  }

  const payload = data as Record<string, unknown>;
  const nested =
    payload.data && typeof payload.data === "object"
      ? (payload.data as Record<string, unknown>)
      : payload;

  const rawSong =
    nested.song ??
    nested.track ??
    nested.current ??
    nested.nowPlaying ??
    nested.now_playing ??
    nested.np ??
    null;

  const song =
    rawSong === null
      ? null
      : mapSong(
          (rawSong as Record<string, unknown>) ??
            (typeof nested.title === "string" ? nested : null),
        );

  const rawQueue = Array.isArray(nested.queue)
    ? nested.queue
    : Array.isArray(nested.tracks)
      ? nested.tracks
      : [];

  return {
    song,
    queue: rawQueue.map(mapQueueItem).filter(Boolean),
    paused: Boolean(nested.paused ?? nested.isPaused),
  };
}

export function normalizeGuildIds(data: unknown): string[] {
  if (!data || typeof data !== "object") return [];
  const payload = data as Record<string, unknown>;
  const list = Array.isArray(payload.guildIds)
    ? payload.guildIds
    : Array.isArray(payload.guilds)
      ? payload.guilds
      : Array.isArray(data)
        ? data
        : [];

  return list
    .map((item) => {
      if (typeof item === "string" || typeof item === "number") return String(item);
      if (item && typeof item === "object" && "id" in item) {
        return String((item as { id: unknown }).id);
      }
      return "";
    })
    .filter(Boolean);
}
