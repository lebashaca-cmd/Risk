"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Bot, Clock, Code2, Crown, LayoutGrid, MessageSquareReply, Music2, ScrollText, Shield, ShieldCheck, Sparkles, Star, TerminalSquare, Wrench, Zap,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { ApiFailure, dashApi } from "@/lib/dash-api";
import type { AllSettings, GuildPayload, SectionId } from "@/types/dash";
import { Notice, VipBadge, btnCls, btnPrimary } from "./ui";
import { Automod, Community, General, Levels, Logs, Welcome } from "./sections-basic";
import { Commands, Overview, Responders } from "./sections-rules";
import { CustomCommands } from "./sections-custom";
import { Announcements, Music, Vip } from "./sections-music";
import { ProfileCard } from "./ProfileCard";

const SECTIONS: { id: SectionId; label: string; blurb: string; icon: LucideIcon; vip?: boolean; readOnly?: boolean }[] = [
  { id: "overview", label: "Overview", blurb: "Your server at a glance.", icon: LayoutGrid, readOnly: true },
  { id: "general", label: "General", blurb: "Prefix, which commands work, and where commands are ignored.", icon: Wrench },
  { id: "welcome", label: "Welcome and leave", blurb: "Messages when members join or leave.", icon: Sparkles },
  { id: "logs", label: "Server logs", blurb: "Where each kind of log goes, and what is left out.", icon: ScrollText },
  { id: "levels", label: "Levels", blurb: "XP speed, level-up messages and role rewards.", icon: Zap },
  { id: "automod", label: "Auto-moderation", blurb: "Blocks links, invites, spam and listed words.", icon: ShieldCheck },
  { id: "community", label: "Community", blurb: "Auto role, suggestions, starboard, birthdays, reports, counting and rules.", icon: Star },
  { id: "commands", label: "Command rules", blurb: "Limit who can use a command, where, and how often.", icon: TerminalSquare },
  { id: "responders", label: "Auto-replies", blurb: "Have Risk answer messages that match a trigger.", icon: MessageSquareReply },
  { id: "customcmds", label: "Custom commands", blurb: "Your own commands: replies, roles, channels, moderation and more.", icon: Code2, vip: true },
  { id: "announcements", label: "Announcements", blurb: "Messages Risk repeats on a timer.", icon: Clock, vip: true },
  { id: "music", label: "Music", blurb: "The !play music player: sound modes, equalizer, bass and effects, volume and who can control it.", icon: Music2 },
  { id: "vip", label: "VIP", blurb: "Your plan and the extras VIP unlocks.", icon: Crown, vip: true },
];

void Bot; void Shield;

export function Editor({ payload, guildId }: { payload: GuildPayload; guildId: string }) {
  const [saved, setSaved] = useState<AllSettings>(payload.settings);
  const [drafts, setDrafts] = useState<AllSettings>(payload.settings);
  const [current, setCurrent] = useState<SectionId>("overview");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const meta = payload.meta;
  const info = SECTIONS.find((s) => s.id === current)!;
  const vipUrl = payload.settings.vip.url;

  const dirtyIds = useMemo(() => new Set(SECTIONS.filter((s) => !s.readOnly && JSON.stringify(drafts[s.id]) !== JSON.stringify(saved[s.id])).map((s) => s.id)), [drafts, saved]);
  const dirty = dirtyIds.has(current);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirtyIds.size === 0) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirtyIds]);

  const setDraft = <K extends SectionId>(id: K, value: AllSettings[K]) => {
    setError("");
    setDrafts((d) => ({ ...d, [id]: value }));
  };

  const save = async () => {
    if (saving || !dirty) return;
    const id = current;
    setSaving(true);
    setError("");
    try {
      const r = await dashApi.save(guildId, id, drafts[id] as never);
      setSaved((s) => ({ ...s, [id]: r.settings }));
      setDrafts((d) => ({ ...d, [id]: r.settings }));
      toast.success("Saved");
    } catch (e) {
      setError(e instanceof ApiFailure ? e.message : "That didn't save. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const problem = payload.unavailable?.[current];
  const body = () => {
    if (problem) return <Notice>{problem}</Notice>;
    switch (current) {
      case "overview": return <Overview d={drafts.overview} guildName={payload.guild.name} guildIcon={payload.guild.icon} go={setCurrent} />;
      case "general": return <General d={drafts.general} set={(v) => setDraft("general", v)} meta={meta} />;
      case "welcome": return <Welcome d={drafts.welcome} set={(v) => setDraft("welcome", v)} meta={meta} />;
      case "logs": return <Logs d={drafts.logs} set={(v) => setDraft("logs", v)} meta={meta} />;
      case "levels": return <Levels d={drafts.levels} set={(v) => setDraft("levels", v)} meta={meta} />;
      case "automod": return <Automod d={drafts.automod} set={(v) => setDraft("automod", v)} meta={meta} />;
      case "community": return <Community d={drafts.community} set={(v) => setDraft("community", v)} meta={meta} />;
      case "commands": return <Commands d={drafts.commands} set={(v) => setDraft("commands", v)} meta={meta} />;
      case "responders": return <Responders d={drafts.responders} set={(v) => setDraft("responders", v)} meta={meta} />;
      case "customcmds": return <CustomCommands d={drafts.customcmds} set={(v) => setDraft("customcmds", v)} meta={meta} vipUrl={vipUrl} />;
      case "announcements": return <Announcements d={drafts.announcements} set={(v) => setDraft("announcements", v)} meta={meta} vipUrl={vipUrl} />;
      case "music": return <Music d={drafts.music} set={(v) => setDraft("music", v)} meta={meta} />;
      case "vip": return <Vip d={drafts.vip} set={(v) => setDraft("vip", v)} />;
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {payload.profile && <ProfileCard initial={payload.profile} guildId={guildId} />}
      <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <nav aria-label="Settings sections" role="tablist" className="flex gap-1 overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.02] p-2 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:flex-col lg:self-start lg:overflow-y-auto">
          {SECTIONS.map((s) => {
            const Icon = s.icon;
            const on = s.id === current;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                id={`tab-${s.id}`}
                aria-selected={on}
                aria-controls="dash-panel"
                onClick={() => { setCurrent(s.id); setError(""); }}
                className={cn("flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm transition-colors", on ? "bg-white/[0.09] text-white" : "text-white/55 hover:bg-white/5 hover:text-white/85", payload.unavailable?.[s.id] && "opacity-50")}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden />
                <span className="whitespace-nowrap">{s.label}</span>
                {s.vip && <VipBadge />}
                {dirtyIds.has(s.id) && <span aria-label="Unsaved changes" className="ml-auto h-2 w-2 rounded-full bg-[#b9a0ff]" />}
              </button>
            );
          })}
        </nav>
        <div className="min-w-0">
          <div id="dash-panel" role="tabpanel" aria-labelledby={`tab-${current}`} tabIndex={-1} className="flex flex-col gap-5 pb-24">
            <header>
              <h2 className="text-xl font-semibold">{info.label}</h2>
              <p className="text-sm text-white/50">{info.blurb}</p>
            </header>
            {body()}
          </div>
          {!info.readOnly && (
            <div className="sticky bottom-4 z-30 mt-[-4.5rem] flex flex-wrap items-center justify-end gap-2 rounded-2xl border border-white/10 bg-zinc-900/90 p-3 shadow-xl shadow-black/40 backdrop-blur-xl">
              <p role={error ? "alert" : "status"} className={cn("mr-auto text-sm", error ? "text-red-300" : "text-white/50")}>
                {saving ? "" : error || (dirty ? "You have unsaved changes." : "")}
              </p>
              <button type="button" className={btnCls} disabled={!dirty || saving} onClick={() => setDrafts((d) => ({ ...d, [current]: JSON.parse(JSON.stringify(saved[current])) }))}>
                Discard
              </button>
              <button type="button" className={btnPrimary} disabled={!dirty || saving} onClick={save}>
                {saving ? "Saving…" : "Save changes"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
