"use client";

import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { AllSettings, CommandRule, Responder, SectionId } from "@/types/dash";
import {
  ChannelsPicker, Group, NumberField, RolesPicker, SelectField, TextField, Toggle, VipBadge, btnCls, btnPrimary,
  type Choice,
} from "./ui";
import type { SectionProps } from "./sections-basic";

const nf = new Intl.NumberFormat();

function ago(unix: number): string {
  const seconds = Math.max(0, Math.round(Date.now() / 1000 - unix));
  for (const [size, name] of [[86400, "day"], [3600, "hour"], [60, "minute"]] as const) {
    if (seconds >= size) {
      const n = Math.floor(seconds / size);
      return `${n} ${name}${n === 1 ? "" : "s"} ago`;
    }
  }
  return "just now";
}

function age(unix: number): string {
  const days = Math.max(0, Math.floor(Date.now() / 1000 - unix) / 86400);
  return days >= 365 ? `${(days / 365).toFixed(1)} years` : `${Math.floor(days)} days`;
}

export const SECTION_LABEL: Record<string, string> = {
  general: "General", welcome: "Welcome and leave", logs: "Server logs", levels: "Levels", automod: "Auto-moderation", community: "Community",
  profile: "Bot profile", commands: "Commands", responders: "Auto-replies", customcmds: "Custom commands", announcements: "Announcements", vip: "VIP", music: "Music",
};

export function Upsell({ url, what }: { url: string | null; what: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#c7a9c7]/30 bg-[#c7a9c7]/[0.06] p-4">
      <p className="flex items-center gap-2 text-sm text-white/80">
        <VipBadge /> {what}
      </p>
      {url ? (
        <a className={btnPrimary} href={url} rel="noopener noreferrer">
          Get VIP
        </a>
      ) : (
        <p className="text-xs text-white/45">Ask the bot owner to switch VIP on for this server.</p>
      )}
    </div>
  );
}

export function Overview({ d, guildName, guildIcon, go }: { d: AllSettings["overview"]; guildName: string; guildIcon: string | null; go: (s: SectionId) => void }) {
  const s = d.stats;
  const done = d.checklist.filter((i) => i.done).length;
  const tiles: [string, string, string | undefined][] = [
    [nf.format(s.members ?? 0), "members", `${nf.format(s.people)} people, ${nf.format(s.bots)} bots`],
    [String(s.textChannels + s.voiceChannels), "channels", `${s.textChannels} text, ${s.voiceChannels} voice`],
    [String(s.roles), "roles", `${s.emojis} emojis`],
    [`Level ${s.boostTier}`, "boost", `${s.boosts} boosts`],
    [age(s.created), "old", s.owner ? `Owned by ${s.owner}` : undefined],
  ];
  const use = d.usage;
  return (
    <>
      <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        {guildIcon ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={guildIcon} alt="" width={64} height={64} referrerPolicy="no-referrer" className="h-16 w-16 rounded-2xl" />
        ) : (
          <span aria-hidden className="grid h-16 w-16 place-items-center rounded-2xl bg-white/10 text-2xl font-semibold">{guildName.charAt(0).toUpperCase()}</span>
        )}
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-2 text-lg font-semibold">
            <span className="truncate">{guildName}</span>
            {d.vip && <VipBadge />}
          </h3>
          <p className="text-sm text-white/50">
            {done} of {d.checklist.length} setup steps done
          </p>
          <div role="img" aria-label={`${done} of ${d.checklist.length} setup steps done`} className="mt-2 flex gap-1">
            {d.checklist.map((i) => (
              <i key={i.id} className={cn("h-1.5 flex-1 rounded-full", i.done ? "bg-[#c7a9c7]" : "bg-white/10")} />
            ))}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {tiles.map(([value, label, note]) => (
          <div key={label} className="flex min-w-0 flex-col rounded-2xl border border-white/10 bg-white/[0.02] p-4">
            <strong className="truncate text-xl font-semibold">{value}</strong>
            <span className="text-sm text-white/55">{label}</span>
            {note && <small className="mt-1 truncate text-xs text-white/35">{note}</small>}
          </div>
        ))}
      </div>
      <Group title="Setup checklist" hint="Finish these to get the most out of Risk.">
        <ul className="flex flex-col gap-1.5">
          {d.checklist.map((i) => (
            <li key={i.id} className="flex items-center gap-3 rounded-xl border border-white/10 px-3 py-2">
              <span aria-hidden className={cn("grid h-5 w-5 place-items-center rounded-full text-xs", i.done ? "bg-[#c7a9c7] text-black" : "border border-white/20")}>{i.done ? "✓" : ""}</span>
              <span className="flex-1 text-sm text-white/80">
                {i.label}
                <span className="sr-only">{i.done ? " (done)" : " (not done)"}</span>
              </span>
              <button type="button" className={cn(btnCls, "px-2.5 py-1 text-xs")} onClick={() => go(i.section)}>
                {i.done ? "Edit" : "Set up"}
              </button>
            </li>
          ))}
        </ul>
      </Group>
      <div className="grid gap-5 lg:grid-cols-2">
        <Group title="In use">
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm">
            {([["Commands switched off", use.disabledCommands], ["Command rules", use.commandRules], ["Auto-replies", use.responders], ["Announcements", use.announcements], ["Log types on", use.logCategories ?? "-"]] as [string, number | string][]).map(([l, v]) => (
              <div key={l} className="contents">
                <dt className="text-white/55">{l}</dt>
                <dd className="font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </Group>
        <Group title="Recent changes" hint="Saved from this dashboard.">
          {d.activity.length ? (
            <ul className="flex flex-col gap-2 text-sm">
              {d.activity.map((a, i) => (
                <li key={i} className="flex flex-wrap justify-between gap-2 text-white/70">
                  <span>
                    <strong className="text-white">{a.user}</strong> changed {SECTION_LABEL[a.section] ?? a.section}
                  </span>
                  <span className="text-xs text-white/35">{ago(a.at)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-white/35">No changes from the dashboard yet.</p>
          )}
        </Group>
      </div>
    </>
  );
}

export function Commands({ d, set, meta }: SectionProps<"commands">) {
  const limit = meta.limits["command_rules"] ?? 500;
  const names = meta.commands.map((c) => c.name);
  const taken = new Set(d.rules.map((r) => r.command));
  const edit = (i: number, patch: Partial<CommandRule>) => set({ ...d, rules: d.rules.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const b = d.basics;
  const setB = (patch: Partial<typeof b>) => set({ ...d, basics: { ...b, ...patch } });
  return (
    <>
      <Group title="Basic rules" hint="These apply to every command. Members with Manage Server ignore them, and help always works.">
        <ChannelsPicker label="Commands are off in these channels" meta={meta} values={b.blockedChannels} onChange={(v) => setB({ blockedChannels: v })} />
        <ChannelsPicker label="Commands only work in these channels" meta={meta} values={b.onlyChannels} hint="Leave empty to allow every channel." onChange={(v) => setB({ onlyChannels: v })} />
        <RolesPicker label="These roles can't use commands" meta={meta} values={b.blockedRoles} onChange={(v) => setB({ blockedRoles: v })} />
        <NumberField label="Wait between a member's commands (seconds)" value={b.cooldown} min={0} max={60} hint="0 means no wait." onChange={(v) => setB({ cooldown: v })} />
        <Toggle label="Delete the command message" hint="Risk removes what the member typed after the command runs. Needs the Manage Messages permission." value={b.deleteInvocations} onChange={(v) => setB({ deleteInvocations: v })} />
      </Group>
      <Group title="Command rules" hint="Limit who can run one command, where, and how often. Members with Manage Server ignore these rules.">
        {d.rules.length === 0 && <p className="text-sm text-white/35">No rules yet. Everyone can use every switched-on command anywhere.</p>}
        {d.rules.map((rule, i) => {
          const choices: Choice[] = names.filter((n) => n === rule.command || !taken.has(n)).map((n) => ({ value: n, label: n }));
          return (
            <div key={i} className="flex flex-col gap-4 rounded-xl border border-white/10 p-4">
              <SelectField label="Command" choices={choices} value={rule.command} onChange={(v) => edit(i, { command: v })} />
              <RolesPicker label="Only these roles can use it" meta={meta} values={rule.roles} hint="Leave empty to allow everyone." onChange={(v) => edit(i, { roles: v })} />
              <ChannelsPicker label="Only works in these channels" meta={meta} values={rule.channels} hint="Leave empty to allow every channel." onChange={(v) => edit(i, { channels: v })} />
              <RolesPicker label="These roles can't use it" meta={meta} values={rule.blockedRoles} hint="Blocked roles win over the allowed list." onChange={(v) => edit(i, { blockedRoles: v })} />
              <ChannelsPicker label="Turned off in these channels" meta={meta} values={rule.blockedChannels} onChange={(v) => edit(i, { blockedChannels: v })} />
              <Toggle label="Managers only" hint="Only members with Manage Server can use it." value={rule.staffOnly} onChange={(v) => edit(i, { staffOnly: v })} />
              <NumberField label="Cooldown per member (seconds)" value={rule.cooldown} min={0} max={3600} hint="0 means no cooldown." onChange={(v) => edit(i, { cooldown: v })} />
              <div>
                <button type="button" className={btnCls} onClick={() => set({ ...d, rules: d.rules.filter((_, j) => j !== i) })}>
                  Remove
                </button>
              </div>
            </div>
          );
        })}
        <p role="status" className="text-xs text-white/40">
          {d.rules.length} {d.rules.length === 1 ? "rule" : "rules"}.
        </p>
        <div>
          <button
            type="button"
            className={btnCls}
            onClick={() => {
              if (d.rules.length >= limit) return void toast(`That is the most rules one server can have (${limit}).`);
              const first = names.find((n) => !taken.has(n));
              if (!first) return;
              set({ ...d, rules: [...d.rules, { command: first, roles: [], channels: [], blockedRoles: [], blockedChannels: [], staffOnly: false, cooldown: 10 }] });
            }}
          >
            Add a rule
          </button>
        </div>
      </Group>
    </>
  );
}

const MATCHES: Choice[] = [
  { value: "contains", label: "Message contains the trigger" },
  { value: "exact", label: "Message is exactly the trigger" },
  { value: "starts", label: "Message starts with the trigger" },
];

export function Responders({ d, set, meta }: SectionProps<"responders">) {
  const limit = meta.limits["responders"] ?? 500;
  const edit = (i: number, patch: Partial<Responder>) => set({ ...d, items: d.items.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  return (
    <Group title="Auto-replies" hint="Risk answers a message when it matches a trigger.">
      {d.items.length === 0 && <p className="text-sm text-white/35">No auto-replies yet.</p>}
      {d.items.map((item, i) => (
        <div key={i} className="flex flex-col gap-4 rounded-xl border border-white/10 p-4">
          <TextField label="Trigger" single max={60} placeholder="for example: server ip" value={item.trigger} onChange={(v) => edit(i, { trigger: v })} />
          <SelectField label="When to reply" choices={MATCHES} value={item.match} onChange={(v) => edit(i, { match: v as Responder["match"] })} />
          <TextField label="Reply" max={500} rows={3} variables={meta.variables} value={item.reply} onChange={(v) => edit(i, { reply: v })} hint="Type { to find a variable. Risk waits 10 seconds before repeating a reply." />
          <div>
            <Toggle label="Send as an embed" hint="Uses your VIP colour." value={item.embed} disabled={!meta.vip} onChange={(v) => edit(i, { embed: v })} />
            {!meta.vip && (
              <p className="mt-1 flex items-center gap-2 text-xs text-white/45">
                <VipBadge /> Embed replies are for VIP servers.
              </p>
            )}
          </div>
          <div>
            <button type="button" className={btnCls} onClick={() => set({ ...d, items: d.items.filter((_, j) => j !== i) })}>
              Remove
            </button>
          </div>
        </div>
      ))}
      <p role="status" className="text-xs text-white/40">
        {d.items.length} {d.items.length === 1 ? "auto-reply" : "auto-replies"}.
      </p>
      <div>
        <button
          type="button"
          className={btnCls}
          onClick={() => {
            if (d.items.length >= limit) return void toast(`That is the most auto-replies one server can have (${limit}).`);
            set({ ...d, items: [...d.items, { trigger: "", reply: "", match: "contains", embed: false }] });
          }}
        >
          Add an auto-reply
        </button>
      </div>
    </Group>
  );
}
