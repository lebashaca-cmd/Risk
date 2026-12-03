"use client";

import { useId, useState } from "react";
import { toast } from "sonner";
import { ApiFailure, dashApi } from "@/lib/dash-api";
import type { BotProfile } from "@/types/dash";
import { btnCls, btnPrimary, inputCls } from "./ui";

const LIMITS = { avatar: 2_000_000, banner: 3_000_000 } as const;
const ACCEPT = ["image/png", "image/jpeg", "image/gif"];

const read = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("read"));
    r.readAsDataURL(file);
  });

/** The bot's profile in this server, laid out like Discord's "Customize profile". */
export function ProfileCard({ initial, guildId }: { initial: BotProfile; guildId: string }) {
  const [saved, setSaved] = useState(initial);
  const [nick, setNick] = useState(initial.nick);
  const [bio, setBio] = useState(initial.bio);
  const [avatar, setAvatar] = useState<string | null | undefined>(undefined);
  const [banner, setBanner] = useState<string | null | undefined>(undefined);
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ text: string; error: boolean }>({ text: "", error: false });
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const nickId = useId();
  const bioId = useId();

  const changes: Record<string, string | null> = {};
  if (nick.trim() !== saved.nick) changes.nick = nick.trim();
  if (bio.trim() !== saved.bio) changes.bio = bio.trim();
  if (avatar !== undefined) changes.avatar = avatar;
  if (banner !== undefined) changes.banner = banner;
  const dirty = Object.keys(changes).length > 0;

  const shownAvatar = avatar === undefined ? saved.avatar ?? saved.defaultAvatar : avatar ?? saved.defaultAvatar;
  const shownBanner = banner === undefined ? saved.banner : banner;

  const pick = async (kind: "avatar" | "banner", file: File | undefined) => {
    if (!file) return;
    if (!ACCEPT.includes(file.type)) return setNote(`The ${kind} must be a PNG, JPG or GIF.`);
    if (file.size > LIMITS[kind]) return setNote(`The ${kind} must be under ${LIMITS[kind] / 1_000_000} MB.`);
    try {
      const url = await read(file);
      setNote("");
      (kind === "avatar" ? setAvatar : setBanner)(url);
    } catch {
      setNote("That file couldn't be read.");
    }
  };

  const reset = () => {
    setNick(saved.nick);
    setBio(saved.bio);
    setAvatar(undefined);
    setBanner(undefined);
    setNote("");
    setMsg({ text: "", error: false });
  };

  const save = async () => {
    if (busy || !dirty) return;
    setBusy(true);
    setMsg({ text: "Saving…", error: false });
    try {
      const r = await dashApi.saveProfile(guildId, changes);
      setSaved(r.profile);
      setNick(r.profile.nick);
      setBio(r.profile.bio);
      setAvatar(undefined);
      setBanner(undefined);
      setMsg({ text: "Profile saved.", error: false });
      toast.success("Profile saved");
    } catch (e) {
      setMsg({ text: e instanceof ApiFailure ? e.message : "That didn't save. Try again.", error: true });
    } finally {
      setBusy(false);
    }
  };

  const fileBtn = (kind: "avatar" | "banner") => (
    <div className="flex flex-wrap gap-2">
      <label className={`${btnCls} cursor-pointer`}>
        Change {kind}
        <input type="file" accept={ACCEPT.join(",")} className="sr-only" aria-label={`Choose a ${kind}`} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void pick(kind, f); }} />
      </label>
      <button type="button" className={btnCls} onClick={() => (kind === "avatar" ? setAvatar(null) : setBanner(null))}>
        Remove
      </button>
    </div>
  );

  return (
    <section aria-labelledby="pf-title" className="rounded-2xl border border-white/10 bg-white/[0.02]">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between gap-3 p-5 text-left">
        <span>
          <h2 id="pf-title" className="text-base font-semibold">Bot profile</h2>
          <span className="text-sm text-white/45">Change Risk&apos;s name, picture, banner and bio in this server.</span>
        </span>
        <span aria-hidden className="text-white/40">{open ? "−" : "+"}</span>
      </button>
      {open && (
        <div className="grid gap-6 border-t border-white/10 p-5 lg:grid-cols-[1fr_20rem]">
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={nickId} className="text-sm font-medium text-white/85">Display name in this server</label>
              <input id={nickId} type="text" maxLength={32} autoComplete="off" placeholder={initial.botName} value={nick} className={inputCls} onChange={(e) => { setNick(e.target.value); setMsg({ text: "", error: false }); }} />
              <p className="text-xs text-white/40">Leave empty to use {initial.botName}.</p>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={bioId} className="text-sm font-medium text-white/85">About me</label>
              <textarea id={bioId} maxLength={190} rows={4} placeholder="Tell people what Risk does in this server" value={bio} className={inputCls} onChange={(e) => { setBio(e.target.value); setMsg({ text: "", error: false }); }} />
              <span className="text-right text-[11px] text-white/30">{bio.length}/190</span>
            </div>
            <div className="flex flex-col gap-1.5"><span className="text-sm font-medium text-white/85">Avatar</span>{fileBtn("avatar")}<p className="text-xs text-white/40">PNG, JPG or GIF under 2 MB.</p></div>
            <div className="flex flex-col gap-1.5"><span className="text-sm font-medium text-white/85">Banner</span>{fileBtn("banner")}<p className="text-xs text-white/40">PNG, JPG or GIF under 3 MB.</p></div>
            {note && <p role="status" className="text-xs text-[#c7a9c7]">{note}</p>}
            <div className="flex flex-wrap items-center justify-end gap-2">
              <p role={msg.error ? "alert" : "status"} className={`mr-auto text-sm ${msg.error ? "text-red-300" : "text-white/50"}`}>{msg.text || (dirty ? "You have unsaved profile changes." : "")}</p>
              <button type="button" className={btnCls} disabled={!dirty || busy} onClick={reset}>Reset</button>
              <button type="button" className={btnPrimary} disabled={!dirty || busy} onClick={save}>Save profile</button>
            </div>
            <p className="text-xs text-white/40">This changes how Risk looks in this server only. Discord shows one online status for the bot everywhere, so it can&apos;t be set per server.</p>
          </div>
          <div role="group" aria-label="Preview of the bot's profile in this server" className="self-start overflow-hidden rounded-2xl border border-white/10 bg-zinc-900">
            <div className="h-24 bg-white/10 bg-cover bg-center" style={shownBanner ? { backgroundImage: `url("${shownBanner.replace(/"/g, "")}")` } : undefined} />
            <div className="relative px-4 pb-4">
              {shownAvatar && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={shownAvatar} alt="" width={80} height={80} referrerPolicy="no-referrer" className="-mt-10 h-20 w-20 rounded-full border-4 border-zinc-900 bg-zinc-800 object-cover" />
              )}
              <p className="mt-2 flex items-center gap-2 text-lg font-semibold">{nick.trim() || saved.botName}<span className="rounded bg-[#5865f2] px-1 text-[10px] font-bold">APP</span></p>
              {nick.trim() && <p className="text-sm text-white/45">{saved.botName}</p>}
              <p className={`mt-2 text-sm ${bio.trim() ? "text-white/75" : "text-white/30"}`}>{bio.trim() || "No bio yet."}</p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
