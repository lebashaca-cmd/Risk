"use client";

import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { ActionField, ActionType, AllSettings, CustomCommand, Meta, Step, StepValue } from "@/types/dash";
import { Group, MultiPicker, NumberField, SelectField, TextField, Toggle, VipBadge, btnCls, btnPrimary, type Choice, Notice, ChannelSelect } from "./ui";
import { Upsell } from "./sections-rules";
import type { SectionProps } from "./sections-basic";

const KIND_MAP: Record<string, string[]> = { text: ["text", "announcement"], voice: ["voice"], stage: ["stage"], category: ["category"], forum: ["forum"] };
const ROLE_TOUCH = new Set(["add_role", "remove_role", "toggle_role", "nickname"]);

function StepField({ f, step, d, meta, set }: { f: ActionField; step: Step; d: AllSettings["customcmds"]; meta: Meta; set: (v: StepValue) => void }) {
  const value = step[f.key] ?? f.default ?? "";
  switch (f.kind) {
    case "text":
      return <TextField label={f.label} max={1900} rows={3} variables={meta.variables} value={String(value)} onChange={set} hint={f.hint ?? "Type { to find a variable."} />;
    case "name":
      return <TextField label={f.label} single max={200} variables={meta.variables} value={String(value)} onChange={set} hint={f.hint ?? "Type { to find a variable."} />;
    case "number":
      return <NumberField label={f.label} value={Number(value)} min={f.min ?? 0} max={f.max ?? 1000} hint={f.hint} onChange={set} />;
    case "bool":
      return <Toggle label={f.label} hint={f.hint} value={Boolean(value)} onChange={set} />;
    case "select":
      return <SelectField label={f.label} choices={Object.entries(f.options ?? {}).map(([v, l]) => ({ value: v, label: l }))} value={String(value)} onChange={set} hint={f.hint} />;
    case "role":
      return (
        <SelectField
          label={f.label}
          hint={f.hint}
          value={String(value)}
          onChange={set}
          choices={[{ value: "", label: "Pick a role" }, { value: "created", label: "The role made earlier in this command" }, ...meta.roles.map((r) => ({ value: r.id, label: `@${r.name}` }))]}
        />
      );
    default: {
      const wanted = new Set((f.kinds ?? ["text"]).flatMap((k) => (k === "any" ? ["text", "announcement", "voice", "stage", "category", "forum"] : KIND_MAP[k] ?? [k])));
      const mark = (t: string) => (t === "voice" || t === "stage" ? "\u{1F50A} " : t === "category" ? "\u{1F4C1} " : "#");
      const choices: Choice[] = [];
      if (!f.kinds) choices.push({ value: "", label: "This channel" });
      else if (f.kinds.includes("category")) choices.push({ value: "", label: "No category" });
      else choices.push({ value: "", label: "Pick a channel" });
      choices.push({ value: "created", label: "The channel made earlier in this command" });
      for (const c of d.allChannels) if (wanted.has(c.type)) choices.push({ value: c.id, label: `${mark(c.type)}${c.name}` });
      return <SelectField label={f.label} choices={choices} value={String(value)} onChange={set} hint={f.hint} />;
    }
  }
}

export function CustomCommands({ d, set, meta, vipUrl }: SectionProps<"customcmds"> & { vipUrl: string | null }) {
  if (!d.unlocked) return <Upsell url={vipUrl} what="Custom commands are included with VIP White, VIP Supreme and Lifetime." />;
  const types = new Map<string, ActionType>(d.actionTypes.map((t) => [t.type, t]));
  const groups = new Map<string, ActionType[]>();
  for (const t of d.actionTypes) groups.set(t.group, [...(groups.get(t.group) ?? []), t]);
  const edit = (i: number, patch: Partial<CustomCommand>) => set({ ...d, items: d.items.map((c, j) => (j === i ? { ...c, ...patch } : c)) });

  return (
    <Group title="Custom commands" hint="Commands you make up. Each one runs steps: reply, send an embed, give a role, make a channel or role, moderate, save values and more. Use {args}, {arg1} and {target} to read what the person typed. They can also be managed in chat with !customcmd.">
      {d.items.length === 0 && <p className="text-sm text-white/35">No custom commands yet.</p>}
      {d.items.map((item, i) => {
        const risky = item.steps.some((s) => types.get(s.type)?.danger || (ROLE_TOUCH.has(s.type) && s.who === "target"));
        const setSteps = (steps: Step[], extra: Partial<CustomCommand> = {}) => edit(i, { steps, ...extra });
        const addStep = (type: string) => {
          const info = types.get(type);
          if (!info) return;
          if (item.steps.length >= 15) return void toast("A command can have up to 15 steps.");
          const step: Step = { type };
          for (const f of info.fields) step[f.key] = f.default ?? (f.kind === "bool" ? false : f.kind === "number" ? f.min ?? 0 : "");
          const extra: Partial<CustomCommand> = {};
          if (info.danger && item.who === "everyone") {
            extra.who = "mods";
            toast("This step changes the server, so the command now runs for moderators only. Change who can run it above.");
          }
          setSteps([...item.steps, step], extra);
        };
        return (
          <div key={i} className="flex flex-col gap-4 rounded-xl border border-white/10 p-4">
            <TextField label="Command name" single max={20} placeholder="for example: rules" value={item.name} onChange={(v) => edit(i, { name: v })} hint="Letters, numbers, _ and -. Members run it with ! ? , or your server's own prefix in front. Names of built-in commands can't be used." />
            <SelectField
              label="Who can run it"
              value={item.who}
              hint={risky ? "This command changes roles, channels or members, so it can't be open to everyone." : "Server admins can always run it."}
              onChange={(v) => edit(i, { who: v as CustomCommand["who"] })}
              choices={[
                { value: "everyone", label: "Everyone", disabled: risky },
                { value: "mods", label: "Moderators (Manage Server, Manage Messages or Timeout Members)" },
                { value: "roles", label: "Only certain roles" },
              ]}
            />
            {item.who === "roles" && <MultiPicker label="Roles that can run it" pool={meta.roles.map((r) => ({ value: r.id, label: `@${r.name}` }))} values={item.roles} onChange={(v) => edit(i, { roles: v })} />}
            <MultiPicker label="Only in these channels" pool={meta.channels.map((c) => ({ value: c.id, label: `#${c.name}` }))} values={item.channels} hint="Leave empty to allow it in every channel." onChange={(v) => edit(i, { channels: v })} />
            <NumberField label="Cooldown per person (seconds)" value={item.cooldown} min={0} max={3600} hint="How long each person waits before running it again." onChange={(v) => edit(i, { cooldown: v })} />
            <p className="text-xs text-white/40">
              Run {item.uses} time{item.uses === 1 ? "" : "s"}. Steps run top to bottom. If one fails, the rest are skipped and the person is told why.
            </p>
            <div className="flex flex-col gap-3">
              {item.steps.map((step, si) => {
                const info = types.get(step.type);
                if (!info) return null;
                const move = (by: number) => {
                  const to = si + by;
                  if (to < 0 || to >= item.steps.length) return;
                  const next = [...item.steps];
                  [next[si], next[to]] = [next[to]!, next[si]!];
                  setSteps(next);
                };
                return (
                  <div key={si} className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span aria-hidden className="grid h-6 w-6 place-items-center rounded-full bg-white/10 text-xs">{si + 1}</span>
                      <strong className="text-sm">{info.label}</strong>
                      {info.danger && <span className="rounded-md bg-amber-400/15 px-1.5 py-0.5 text-[11px] text-amber-200">Changes the server</span>}
                      <span className="ml-auto flex gap-1.5">
                        <button type="button" aria-label="Move step up" disabled={si === 0} className={cn(btnCls, "px-2.5 py-1 text-xs")} onClick={() => move(-1)}>Up</button>
                        <button type="button" aria-label="Move step down" disabled={si === item.steps.length - 1} className={cn(btnCls, "px-2.5 py-1 text-xs")} onClick={() => move(1)}>Down</button>
                        <button type="button" aria-label="Remove step" className={cn(btnCls, "px-2.5 py-1 text-xs")} onClick={() => setSteps(item.steps.filter((_, k) => k !== si))}>Remove</button>
                      </span>
                    </div>
                    <div className="mt-3 flex flex-col gap-3">
                      {info.fields.length ? (
                        info.fields.map((f) => (
                          <StepField key={f.key} f={f} step={step} d={d} meta={meta} set={(v) => setSteps(item.steps.map((s, k) => (k === si ? { ...s, [f.key]: v } : s)))} />
                        ))
                      ) : (
                        <p className="text-xs text-white/40">Nothing to set for this step.</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <details className="group rounded-xl border border-white/10">
              <summary className={cn(btnCls, "cursor-pointer list-none border-0")}>{item.steps.length ? "Add another step" : "Add a step"}</summary>
              <div className="flex flex-col gap-3 p-3">
                {[...groups].map(([name, members]) => (
                  <div key={name}>
                    <p className="mb-1.5 text-xs text-white/40">{name}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {members.map((t) => (
                        <button key={t.type} type="button" title={t.danger ? "Changes the server, so the command is limited to moderators" : t.label} className={btnCls} onClick={(e) => { addStep(t.type); e.currentTarget.closest("details")?.removeAttribute("open"); }}>
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </details>
            <div>
              <button type="button" className={btnCls} onClick={() => set({ ...d, items: d.items.filter((_, j) => j !== i) })}>
                Remove command
              </button>
            </div>
          </div>
        );
      })}
      <p role="status" className="text-xs text-white/40">
        {d.items.length} of {d.limit} custom commands. Saved values: {d.saved.length ? d.saved.map((s) => `${s.name}=${s.value}`).join(", ") : "none yet"}.
      </p>
      <div>
        <button
          type="button"
          className={btnCls}
          onClick={() => {
            if (d.items.length >= d.limit) return void toast(`That is the most custom commands this server can have (${d.limit}).`);
            set({ ...d, items: [...d.items, { name: "", steps: [{ type: "reply", text: "" }], who: "everyone", roles: [], channels: [], cooldown: 3, uses: 0 }] });
          }}
        >
          Add a custom command
        </button>
      </div>
    </Group>
  );
}

void btnPrimary; void VipBadge; void Notice; void ChannelSelect;
