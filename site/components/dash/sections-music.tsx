"use client";

import { useId, useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { AllSettings, Announcement, MusicMode } from "@/types/dash";
import { Field, Group, NumberField, SelectField, TextField, Toggle, VipBadge, btnCls, inputCls } from "./ui";
import { Upsell } from "./sections-rules";
import type { SectionProps } from "./sections-basic";

const EQ_MIN = -0.25;
const EQ_MAX = 0.5; // Lavalink allows up to 1, but past 0.5 it distorts badly
const signed = (gain: number) => {
  const pct = Math.round(gain * 100);
  return pct > 0 ? `+${pct}` : String(pct);
};

function Slider({ label, value, min, max, step, show, onChange }: { label: string; value: number; min: number; max: number; step: number; show: (v: number) => string; onChange: (v: number) => void }) {
  return (
    <label className="grid grid-cols-[7rem_1fr_4rem] items-center gap-3 text-sm text-white/80">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} className="accent-[#c7a9c7]" onChange={(e) => onChange(Number(e.target.value))} />
      <output className="text-right tabular-nums text-white/55">{show(value)}</output>
    </label>
  );
}

const EFFECTS = [
  ["rotation", "8D audio", "The sound slowly circles your head. Best in headphones."],
  ["karaoke", "Karaoke", "Tries to remove the singer's voice."],
  ["tremolo", "Tremolo", "The volume pulses up and down."],
  ["vibrato", "Vibrato", "The pitch wobbles."],
  ["muffled", "Muffled", "Cuts the high notes, like the music is behind a wall."],
  ["mono", "Mono", "Both ears hear the same thing."],
  ["echo", "Echo", "Repeats the sound after a short delay. Replaces reverb while it's on. Needs the LavaDSPX plugin."],
] as const;

export function Music({ d, set, meta }: SectionProps<"music">) {
  const [name, setName] = useState("");
  const apply = (fx: MusicMode) =>
    set({ ...d, eq: [...fx.eq], bass: fx.bass, speed: fx.speed, pitch: fx.pitch, reverb: fx.reverb, rotation: fx.rotation, karaoke: fx.karaoke, tremolo: fx.tremolo, vibrato: fx.vibrato, muffled: fx.muffled, mono: fx.mono, echo: fx.echo });
  const now = (): MusicMode => ({ eq: [...d.eq], bass: d.bass, reverb: d.reverb, speed: d.speed, pitch: d.pitch, rotation: d.rotation, karaoke: d.karaoke, tremolo: d.tremolo, vibrato: d.vibrato, muffled: d.muffled, mono: d.mono, echo: d.echo });
  const span = EQ_MAX - EQ_MIN;
  const points = d.eq.map((g, i) => `${(i + 0.5) * (150 / d.eq.length)},${100 - ((g - EQ_MIN) / span) * 100}`).join(" ");
  const customNames = Object.keys(d.custom).sort();
  const cap = (s: string) => (s === "8d" ? "8D" : s.charAt(0).toUpperCase() + s.slice(1));
  return (
    <>
      <Group title="Auto DJ" hint="When the queue runs out, Risk picks more songs on its own and keeps going until someone stops it. Give it a vibe to stay in one style, or leave the vibe empty to pick songs like what just played.">
        <Toggle label="Auto DJ" hint="Risk keeps the music going after the queue ends." value={d.autodj} onChange={(v) => set({ ...d, autodj: v })} />
        <TextField label="Vibe" single max={60} placeholder="lofi, 90s rock, phonk" value={d.vibe} hint="Optional. Used for what Risk searches for." onChange={(v) => set({ ...d, vibe: v })} />
      </Group>
      <Group title="Sound modes" hint="One click sets the whole sound: the equalizer, bass, speed, pitch and effects below. Pick Normal to clear everything. You can fine-tune after.">
        <div role="group" aria-label="Sound modes" className="flex flex-wrap gap-2">
          {Object.entries(d.modes).map(([n, fx]) => (
            <button key={n} type="button" className={btnCls} onClick={() => apply(fx)}>
              {cap(n)}
            </button>
          ))}
        </div>
      </Group>
      <Group title="Equalizer" hint="Drag a band up to boost it or down to cut it. Low bands are bass, middle bands are voices, high bands are treble. Anything you save applies right away to music that's already playing.">
        <p role="status" className="text-xs text-white/40">{d.ready ? "The music server is connected." : d.problem ?? "The music server isn't connected yet."}</p>
        <div role="group" aria-label="Equalizer presets" className="flex flex-wrap gap-2">
          {Object.entries(d.presets).map(([n, levels]) => (
            <button key={n} type="button" className={btnCls} onClick={() => set({ ...d, eq: [...levels] })}>
              {cap(n)}
            </button>
          ))}
        </div>
        <div className="relative rounded-xl border border-white/10 bg-white/[0.02] px-3 pb-2 pt-4">
          <svg aria-hidden viewBox="0 0 150 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-3 top-9 h-[120px] w-[calc(100%-1.5rem)]">
            <polyline points={points} fill="none" stroke="#c7a9c7" strokeOpacity="0.55" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          </svg>
          <div className="flex justify-between gap-1">
            {d.eq.map((g, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-[11px] tabular-nums text-white/45">{signed(g)}</span>
                <input
                  type="range"
                  min={EQ_MIN}
                  max={EQ_MAX}
                  step={0.01}
                  value={g}
                  aria-label={`${d.bands[i]} Hz`}
                  className="h-[120px] accent-[#c7a9c7] [direction:rtl] [writing-mode:vertical-lr]"
                  onChange={(e) => set({ ...d, eq: d.eq.map((x, j) => (j === i ? Number(e.target.value) : x)) })}
                />
                <span className="text-[11px] text-white/45">{d.bands[i]}</span>
              </div>
            ))}
          </div>
        </div>
      </Group>
      <Group title="Saved presets" hint="Your own sound mixes. Anyone controlling the music can load one with !fxpreset load <name>. Press Save changes to keep your list.">
        {customNames.length === 0 && <p className="text-sm text-white/35">No saved presets yet. Set the sound you like, name it below and save it.</p>}
        {customNames.map((n) => (
          <div key={n} className="flex items-center gap-2">
            <span className="flex-1 truncate text-sm">{n}</span>
            <button type="button" className={btnCls} onClick={() => apply(d.custom[n]!)}>Use</button>
            <button type="button" className={btnCls} onClick={() => { const next = { ...d.custom }; delete next[n]; set({ ...d, custom: next }); }}>Delete</button>
          </div>
        ))}
        <div className="flex gap-2">
          <input type="text" maxLength={24} value={name} placeholder="Name, like late night" aria-label="Preset name" className={inputCls} onChange={(e) => setName(e.target.value)} />
          <button
            type="button"
            className={cn(btnCls, "shrink-0")}
            onClick={() => {
              const n = name.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 24);
              if (!n) return void toast("Give the preset a name first.");
              if (!(n in d.custom) && customNames.length >= 15) return void toast("You can save up to 15 presets. Delete one first.");
              set({ ...d, custom: { ...d.custom, [n]: now() } });
              setName("");
              toast(`Saved "${n}". Press Save changes to keep it.`);
            }}
          >
            Save current sound
          </button>
        </div>
      </Group>
      <Group title="Bass and effects" hint="Bass adds extra boost to the lowest bands on top of the equalizer.">
        <Slider label="Bass boost" value={d.bass} min={0} max={100} step={5} show={(v) => `${v}%`} onChange={(v) => set({ ...d, bass: v })} />
        <Slider label="Speed" value={d.speed} min={0.5} max={2} step={0.05} show={(v) => `${v.toFixed(2)}x`} onChange={(v) => set({ ...d, speed: v })} />
        <Slider label="Pitch" value={d.pitch} min={0.5} max={2} step={0.05} show={(v) => `${v.toFixed(2)}x`} onChange={(v) => set({ ...d, pitch: v })} />
        <Slider label="Reverb" value={d.reverb} min={0} max={100} step={5} show={(v) => `${v}%`} onChange={(v) => set({ ...d, reverb: v })} />
        <p className="text-xs text-white/40">Reverb and echo only work if the music server has the LavaDSPX plugin. Without it Risk skips them and says so.</p>
        {EFFECTS.map(([key, label, hint]) => (
          <Toggle key={key} label={label} hint={hint} value={d[key]} onChange={(v) => set({ ...d, [key]: v })} />
        ))}
      </Group>
      <Group title="Player" hint="Where the player starts each time Risk joins a voice channel. Anyone in the channel can still change these with chat commands while music plays.">
        <NumberField label="Default volume" value={d.volume} min={1} max={150} hint="1 to 150. Above 100 can sound distorted." onChange={(v) => set({ ...d, volume: v })} />
        <SelectField label="DJ role" value={d.dj ?? ""} hint="People with Manage Server can always control the music." onChange={(v) => set({ ...d, dj: v === "" ? null : v })} choices={[{ value: "", label: "Anyone can control the music" }, ...meta.roles.map((r) => ({ value: r.id, label: `@${r.name}` }))]} />
        <Toggle label="Send a message when a new song starts" hint="Posts the song in the channel where !play was used." value={d.announce} onChange={(v) => set({ ...d, announce: v })} />
        <Toggle label="Stay in the voice channel (24/7)" hint="Risk won't leave when the music stops or the channel empties. Use !stop to make it leave." value={d.stay} onChange={(v) => set({ ...d, stay: v })} />
        <Toggle label="Show the song in the voice channel status" hint="Sets the line under the voice channel's name to what's playing and clears it when the music stops. Risk needs the Set Voice Channel Status permission." value={d.status} onChange={(v) => set({ ...d, status: v })} />
      </Group>
    </>
  );
}

export function Announcements({ d, set, meta, vipUrl }: SectionProps<"announcements"> & { vipUrl: string | null }) {
  const limit = meta.limits["schedules"] ?? 0;
  if (!meta.vip) return <Upsell url={vipUrl} what="Announcements repeat a message in a channel on a timer. They are included with VIP." />;
  const edit = (i: number, patch: Partial<Announcement>) => set({ ...d, items: d.items.map((a, j) => (j === i ? { ...a, ...patch } : a)) });
  return (
    <Group title="Scheduled messages" hint="Risk posts each message again and again on its timer. The first post comes one interval after you save.">
      {d.items.length === 0 && <p className="text-sm text-white/35">No announcements yet.</p>}
      {d.items.map((item, i) => (
        <div key={item.id ?? `new-${i}`} className="flex flex-col gap-4 rounded-xl border border-white/10 p-4">
          <SelectField label="Channel" value={item.channel ?? ""} onChange={(v) => edit(i, { channel: v === "" ? null : v })} choices={[{ value: "", label: "Pick a channel" }, ...meta.channels.map((c) => ({ value: c.id, label: `#${c.name}`, disabled: !c.canSend }))]} />
          <NumberField label="Repeat every (minutes)" value={item.everyMinutes} min={5} max={43200} step={5} hint="From 5 minutes to 30 days. 60 is hourly, 1440 is daily." onChange={(v) => edit(i, { everyMinutes: v })} />
          <TextField label="Message" max={1500} rows={3} variables={meta.variables} value={item.text} onChange={(v) => edit(i, { text: v })} hint="Type { to find a variable. Variables fill in each time it posts." />
          <Toggle label="Running" hint="Switch off to pause it without deleting it." value={item.on} onChange={(v) => edit(i, { on: v })} />
          <div>
            <button type="button" className={btnCls} onClick={() => set({ ...d, items: d.items.filter((_, j) => j !== i) })}>Remove</button>
          </div>
        </div>
      ))}
      <p role="status" className="text-xs text-white/40">{d.items.length} of {limit || 50} announcements.</p>
      <div>
        <button type="button" className={btnCls} onClick={() => { if (d.items.length >= limit) return void toast(`You can set up to ${limit} announcements.`); set({ ...d, items: [...d.items, { channel: null, everyMinutes: 60, text: "", on: true }] }); }}>
          Add an announcement
        </button>
      </div>
    </Group>
  );
}

const PLAN_NAME = { basic: "Every VIP plan", lifetime: "Lifetime", white: "VIP White and Supreme", supreme: "VIP Supreme" } as const;

export function Vip({ d, set }: { d: AllSettings["vip"]; set: (n: AllSettings["vip"]) => void }) {
  const id = useId();
  return (
    <>
      {d.active ? (
        <div className="rounded-2xl border border-[#c7a9c7]/40 bg-[#c7a9c7]/[0.07] p-5">
          <h3 className="flex items-center gap-2 text-base font-semibold"><VipBadge /> {d.tier ?? "VIP"} is on for this server</h3>
          <p className="mt-1 text-sm text-white/60">{d.until ? `Until ${new Date(d.until * 1000).toLocaleDateString()}.` : "With no end date."}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3 rounded-2xl border border-white/10 p-5">
          <h3 className="text-base font-semibold">This server is on the free plan</h3>
          <p className="text-sm text-white/55">VIP unlocks a few extras. Nothing in the regular settings is limited.</p>
          <Upsell url={d.url} what="Get VIP to unlock everything below." />
        </div>
      )}
      <Group title="What VIP includes">
        <ul className="list-disc space-y-1 pl-5 text-sm text-white/70">{d.perks.map((p) => <li key={p}>{p}</li>)}</ul>
      </Group>
      <Group title="Commands by plan" hint="Run !vipcommands in Discord for the same list.">
        {d.commands.map((c) => (
          <div key={c.plan}>
            <p className="text-sm font-medium">{PLAN_NAME[c.plan]}{d.active ? (c.unlocked ? " (unlocked)" : " (locked)") : ""}</p>
            <p className="mt-1 text-xs leading-relaxed text-white/45">{c.names.map((n) => `!${n}`).join("  ")}</p>
          </div>
        ))}
      </Group>
      <Group title="Appearance">
        <Field label="Accent colour" id={id} hint="Used for VIP embeds, embed auto-replies and !serverstats.">
          <div className="flex flex-wrap items-center gap-2">
            <input id={id} type="color" disabled={!d.active} value={d.color ?? "#5865f2"} aria-label="Accent colour" className="h-10 w-14 cursor-pointer rounded-lg border border-white/10 bg-transparent disabled:opacity-40" onChange={(e) => set({ ...d, color: e.target.value })} />
            <button type="button" disabled={!d.active} className={btnCls} onClick={() => set({ ...d, color: null })}>Use the default</button>
            <span role="status" className="text-xs text-white/45">{d.color ? `Current colour: ${d.color}` : "Using the default colour."}</span>
          </div>
          {!d.active && <p className="flex items-center gap-2 text-xs text-white/45"><VipBadge /> The accent colour is for VIP servers.</p>}
        </Field>
      </Group>
    </>
  );
}
