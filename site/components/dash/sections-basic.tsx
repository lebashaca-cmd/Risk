"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { AllSettings, Meta } from "@/types/dash";
import {
  ChannelSelect, ChannelsPicker, Group, NumberField, RoleSelect, RolesPicker, SelectField, TagEditor, TextField, Toggle,
  btnCls, channelChoices, inputCls, roleChoices,
} from "./ui";

export interface SectionProps<K extends keyof AllSettings> {
  d: AllSettings[K];
  set: (next: AllSettings[K]) => void;
  meta: Meta;
}

export function General({ d, set, meta }: SectionProps<"general">) {
  const [term, setTerm] = useState("");
  const categories = useMemo(() => [...new Set(meta.commands.map((c) => c.category))], [meta.commands]);
  const off = new Set(d.disabledCommands);
  const t = term.trim().toLowerCase();
  const setMany = (names: string[], on: boolean) =>
    set({ ...d, disabledCommands: on ? d.disabledCommands.filter((n) => !names.includes(n)) : [...new Set([...d.disabledCommands, ...names])] });
  return (
    <>
      <Group title="Prefix" hint="Risk always answers to ! ? and , . You can add one more prefix that only works in this server.">
        <TextField label="Extra prefix" single max={3} placeholder="For example $" hint="Up to 3 characters. No spaces, and not ! ? or ,. Leave empty for none." value={d.prefix ?? ""} onChange={(v) => set({ ...d, prefix: v.trim() === "" ? null : v.trim() })} />
      </Group>
      <Group title="Channels where commands are ignored" hint="Members with Manage Server can still use commands there.">
        <ChannelsPicker label="Ignored channels" meta={meta} values={d.ignoredChannels} onChange={(v) => set({ ...d, ignoredChannels: v })} />
      </Group>
      <Group title="Commands" hint="Switch off any command you don't want members to use here. Members with Manage Server can still run switched-off commands.">
        <input type="search" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Search commands" aria-label="Search commands" autoComplete="off" className={inputCls} />
        {categories.map((category) => {
          const all = meta.commands.filter((c) => c.category === category).map((c) => c.name);
          const names = all.filter((n) => !t || n.includes(t));
          if (names.length === 0) return null;
          return (
            <div key={category} className="rounded-xl border border-white/10 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h4 className="text-sm font-medium text-white/80">
                  {category} ({all.length})
                </h4>
                <div className="flex gap-1.5">
                  <button type="button" className={cn(btnCls, "px-2.5 py-1 text-xs")} onClick={() => setMany(all, true)}>
                    All on
                  </button>
                  <button type="button" className={cn(btnCls, "px-2.5 py-1 text-xs")} onClick={() => setMany(all, false)}>
                    All off
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-4">
                {names.map((name) => (
                  <label key={name} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-sm text-white/70 hover:bg-white/5">
                    <input type="checkbox" className="accent-[#b9a0ff]" checked={!off.has(name)} onChange={(e) => setMany([name], e.target.checked)} />
                    <span className="truncate">{name}</span>
                  </label>
                ))}
              </div>
            </div>
          );
        })}
      </Group>
    </>
  );
}

export function Welcome({ d, set, meta }: SectionProps<"welcome">) {
  return (
    <>
      <Group title="When someone joins">
        <Toggle label="Send a welcome message" value={d.enabled} onChange={(v) => set({ ...d, enabled: v })} />
        {d.enabled && (
          <>
            <ChannelSelect label="Welcome channel" meta={meta} value={d.channel} none="Choose a channel" onChange={(v) => set({ ...d, channel: v })} />
            <TextField label="Welcome message" max={1500} variables={meta.variables} value={d.text} onChange={(v) => set({ ...d, text: v })} hint="Write New_user or {user} where the member should be mentioned. Type { to find a variable. Put {embed} at the start and the end to send it as an embed." />
          </>
        )}
      </Group>
      <Group title="When someone leaves">
        <Toggle label="Send a leave message" value={d.leaveEnabled} onChange={(v) => set({ ...d, leaveEnabled: v })} />
        {d.leaveEnabled && (
          <>
            <ChannelSelect label="Leave channel" meta={meta} value={d.leaveChannel} none="Choose a channel" onChange={(v) => set({ ...d, leaveChannel: v })} />
            <TextField label="Leave message" max={1500} variables={meta.variables} value={d.leaveText} onChange={(v) => set({ ...d, leaveText: v })} hint="Write New_user or {user} where the member's name should go. Type { to find a variable. Put {embed} at the start and the end to send it as an embed." />
          </>
        )}
      </Group>
    </>
  );
}

export function Logs({ d, set, meta }: SectionProps<"logs">) {
  const choices = channelChoices(meta, "Default log channel");
  return (
    <>
      <Group title="Default log channel" hint="Logs go here unless a category has its own channel. Leave it off to stop all logging.">
        <ChannelSelect label="Log channel" meta={meta} value={d.channel} onChange={(v) => set({ ...d, channel: v })} />
      </Group>
      <Group title="What gets logged" hint="Untick a category to stop logging it. Pick a channel to send that category somewhere else.">
        <div className="flex flex-col gap-2">
          {meta.logCategories.map((c) => {
            const on = !d.disabled.includes(c.id);
            return (
              <div key={c.id} className="grid items-center gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
                <label className="flex cursor-pointer items-center gap-2 text-sm text-white/80">
                  <input type="checkbox" className="accent-[#b9a0ff]" aria-label={`Log ${c.label}`} checked={on} onChange={(e) => set({ ...d, disabled: e.target.checked ? d.disabled.filter((x) => x !== c.id) : [...d.disabled, c.id] })} />
                  {c.label}
                </label>
                <select
                  aria-label={`Channel for ${c.label}`}
                  disabled={!on}
                  value={d.routes[c.id] ?? ""}
                  className={inputCls}
                  onChange={(e) => {
                    const routes = { ...d.routes };
                    if (e.target.value) routes[c.id] = e.target.value;
                    else delete routes[c.id];
                    set({ ...d, routes });
                  }}
                >
                  {choices.map((o) => (
                    <option key={o.value} value={o.value} disabled={o.disabled} className="bg-zinc-900">
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>
      </Group>
      <Group title="Ignored channels" hint="Messages and voice activity in these channels are not logged.">
        <ChannelsPicker label="Ignored channels" meta={meta} values={d.ignoredChannels} onChange={(v) => set({ ...d, ignoredChannels: v })} />
      </Group>
    </>
  );
}

export function Levels({ d, set, meta }: SectionProps<"levels">) {
  const roles = roleChoices(meta, null);
  const sorted = [...d.rewards];
  const edit = (i: number, patch: Partial<(typeof d.rewards)[number]>) => set({ ...d, rewards: d.rewards.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  void sorted;
  return (
    <>
      <Group title="XP" hint="Each message earns 15 to 25 XP, multiplied by the setting below.">
        <NumberField label="XP multiplier" value={d.multiplier} min={0.1} max={100} step={0.1} hint="From 0.1 to 100. Try 2 for double XP." onChange={(v) => set({ ...d, multiplier: v })} />
        <NumberField label="Seconds between XP gains" value={d.cooldown} min={1} max={3600} hint="A member earns XP at most once in this time." onChange={(v) => set({ ...d, cooldown: v })} />
        <ChannelsPicker label="Channels that earn no XP" meta={meta} values={d.noxpChannels} onChange={(v) => set({ ...d, noxpChannels: v })} />
        <RolesPicker label="Roles that earn no XP" meta={meta} values={d.noxpRoles} onChange={(v) => set({ ...d, noxpRoles: v })} />
      </Group>
      <Group title="Level-up message">
        <SelectField label="Where to announce" choices={channelChoices(meta, null, [{ value: "same", label: "In the channel where they levelled up" }, { value: "off", label: "Don't announce" }])} value={d.announce} onChange={(v) => set({ ...d, announce: v })} />
        <Toggle label="Send the Level-up! picture" hint="Adds a small picture with their avatar and their old and new level. It is skipped when the message is an embed." value={d.card} onChange={(v) => set({ ...d, card: v })} />
        <TextField label="Message" max={500} rows={3} variables={meta.variables} value={d.message} onChange={(v) => set({ ...d, message: v })} hint="Type { to find a variable. {user}, {name}, {level}, {xp}, {nextlevel} and {messages} are made for this. Put {embed} at the start and the end to send it as an embed. Leave empty for the default." />
      </Group>
      <Group title="Role rewards" hint="Members get a role when they reach a level.">
        <SelectField label="When a member reaches a new reward" choices={[{ value: "stack", label: "Keep earlier reward roles" }, { value: "replace", label: "Replace earlier reward roles" }]} value={d.mode} onChange={(v) => set({ ...d, mode: v === "replace" ? "replace" : "stack" })} />
        <div className="flex flex-col gap-2">
          {d.rewards.length === 0 && <p className="text-sm text-white/35">No rewards yet.</p>}
          {d.rewards.map((r, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-white/60">At level</span>
              <input type="number" min={1} max={1000} aria-label="Level" value={r.level} className={cn(inputCls, "w-24")} onChange={(e) => edit(i, { level: Number(e.target.value) })} />
              <select aria-label="Role" value={r.role ?? ""} className={cn(inputCls, "min-w-0 flex-1")} onChange={(e) => edit(i, { role: e.target.value || null })}>
                <option value="" className="bg-zinc-900">Choose a role</option>
                {roles.map((o) => (
                  <option key={o.value} value={o.value} disabled={o.disabled} className="bg-zinc-900">
                    {o.label}
                  </option>
                ))}
              </select>
              <button type="button" className={btnCls} aria-label={`Remove the level ${r.level} reward`} onClick={() => set({ ...d, rewards: d.rewards.filter((_, j) => j !== i) })}>
                Remove
              </button>
            </div>
          ))}
        </div>
        <div>
          <button
            type="button"
            className={btnCls}
            onClick={() => {
              if (d.rewards.length >= 1000) return void toast("That is the most rewards one server can have.");
              const last = d.rewards.reduce((m, r) => Math.max(m, r.level), 0);
              set({ ...d, rewards: [...d.rewards, { level: Math.min(1000, last + 5), role: null }] });
            }}
          >
            Add a reward
          </button>
        </div>
      </Group>
    </>
  );
}

export function Automod({ d, set, meta }: SectionProps<"automod">) {
  return (
    <>
      <Group title="Protections" hint="Members with Manage Messages or Administrator are never checked.">
        <Toggle label="Block links" hint="Deletes messages that contain a link." value={d.antilink} onChange={(v) => set({ ...d, antilink: v })} />
        <Toggle label="Block Discord invites" hint="Deletes messages that advertise another server." value={d.antiinvite} onChange={(v) => set({ ...d, antiinvite: v })} />
        <Toggle label="Stop spam" hint="Deletes message floods (6 messages in 5 seconds) and times the sender out for 5 minutes." value={d.antispam} onChange={(v) => set({ ...d, antispam: v })} />
        <NumberField label="Mention limit" value={d.maxMentions} min={0} max={50} hint="Deletes messages that mention more people or roles than this. Use 0 to turn it off." onChange={(v) => set({ ...d, maxMentions: v })} />
      </Group>
      <Group title="Blocked words" hint="Messages that contain one of these words or phrases are deleted.">
        <TagEditor label="Words and phrases" values={d.badWords} onChange={(v) => set({ ...d, badWords: v })} max={10000} maxLength={40} minLength={2} lower importFile placeholder="Type a word and press Enter" />
      </Group>
      <Group title="Exceptions">
        <ChannelsPicker label="Channels automod leaves alone" meta={meta} values={d.ignoreChannels} onChange={(v) => set({ ...d, ignoreChannels: v })} />
        <RolesPicker label="Roles automod leaves alone" meta={meta} values={d.ignoreRoles} onChange={(v) => set({ ...d, ignoreRoles: v })} />
      </Group>
    </>
  );
}

export function Community({ d, set, meta }: SectionProps<"community">) {
  const ch = (label: string, key: keyof AllSettings["community"], hint: string) => (
    <ChannelSelect label={label} meta={meta} value={d[key] as string | null} hint={hint} onChange={(v) => set({ ...d, [key]: v })} />
  );
  return (
    <>
      <Group title="New members">
        <RoleSelect label="Auto role" meta={meta} value={d.autorole} none="No auto role" hint="Given to every new member. Pick a role below Risk's role." onChange={(v) => set({ ...d, autorole: v })} />
      </Group>
      <Group title="Channels" hint="Each feature stays off until you pick a channel.">
        {ch("Suggestions", "suggestionChannel", "Where !suggest posts go for voting.")}
        {ch("Starboard", "starboardChannel", "Messages with enough ⭐ reactions are copied here.")}
        <NumberField label="Stars needed" value={d.starboardThreshold} min={1} max={25} onChange={(v) => set({ ...d, starboardThreshold: v })} />
        {ch("Birthdays", "birthdayChannel", "Happy-birthday messages are posted here.")}
        {ch("Member reports", "reportChannel", "Where !report sends reports for your staff.")}
        {ch("Counting game", "countingChannel", "Changing this restarts the count at 0.")}
        {ch("Ticket transcripts", "ticketLogChannel", "Closed tickets are logged here.")}
      </Group>
      <Group title="Server rules" hint="Shown when someone uses !rules. Type { to add variables like the server name or member count.">
        <TextField label="Rules" max={1500} rows={7} variables={meta.variables} value={d.rules} onChange={(v) => set({ ...d, rules: v })} />
      </Group>
    </>
  );
}
