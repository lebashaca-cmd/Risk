"use client";

import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { Meta, TemplateVariable } from "@/types/dash";

export const inputCls =
  "w-full rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-white placeholder:text-white/30 transition-colors focus:border-[#b9a0ff]/60 focus:bg-white/[0.05] focus:outline-none disabled:opacity-50";
export const btnCls =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.05] px-3.5 py-2 text-sm text-white/80 transition-colors hover:bg-white/[0.09] hover:text-white disabled:cursor-not-allowed disabled:opacity-40";
export const btnPrimary =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-[#b9a0ff] px-4 py-2 text-sm font-medium text-black transition-colors hover:bg-[#cfc6f5] disabled:cursor-not-allowed disabled:opacity-40";

export function Group({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
      <h3 className="text-base font-semibold text-white">{title}</h3>
      {hint && <p className="mt-1 text-sm text-white/45">{hint}</p>}
      <div className="mt-4 flex flex-col gap-4">{children}</div>
    </section>
  );
}

export function Notice({ kind = "info", children }: { kind?: "info" | "error" | "good"; children: ReactNode }) {
  const tone = kind === "error" ? "border-red-400/30 bg-red-400/10 text-red-100" : kind === "good" ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-100" : "border-white/10 bg-white/[0.04] text-white/70";
  return (
    <p role={kind === "error" ? "alert" : "status"} className={cn("rounded-xl border px-4 py-3 text-sm", tone)}>
      {children}
    </p>
  );
}

export function Field({ label, hint, id, children }: { label: string; hint?: string; id: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-white/85">
        {label}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-white/40">
          {hint}
        </p>
      )}
    </div>
  );
}

export function Toggle({ label, hint, value, onChange, disabled }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={value}
        aria-describedby={hint ? `${id}-hint` : undefined}
        disabled={disabled}
        onClick={() => onChange(!value)}
        className={cn("relative mt-0.5 h-6 w-11 shrink-0 rounded-full border transition-colors disabled:opacity-50", value ? "border-[#b9a0ff] bg-[#b9a0ff]" : "border-white/15 bg-white/10")}
      >
        <span className={cn("absolute top-0.5 h-4.5 w-4.5 rounded-full transition-all", value ? "left-[22px] bg-black" : "left-0.5 bg-white/70")} style={{ width: 18, height: 18 }} />
      </button>
      <div>
        <label htmlFor={id} className="cursor-pointer text-sm font-medium text-white/85">
          {label}
        </label>
        {hint && (
          <p id={`${id}-hint`} className="text-xs text-white/40">
            {hint}
          </p>
        )}
      </div>
    </div>
  );
}

interface TextProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  max?: number;
  placeholder?: string;
  hint?: string;
  rows?: number;
  variables?: TemplateVariable[];
  single?: boolean;
  disabled?: boolean;
}

/** A text box. With `variables`, typing { suggests the message variables, like the old dashboard did. */
export function TextField({ label, value, onChange, max, placeholder, hint, rows = 4, variables, single, disabled }: TextProps) {
  const id = useId();
  const limit = max ?? (single ? 200 : 1500);
  const ref = useRef<HTMLTextAreaElement & HTMLInputElement>(null);
  const [open, setOpen] = useState<{ query: string } | null>(null);
  const [active, setActive] = useState(0);

  const matches = useMemo(() => {
    if (!open || !variables) return [];
    const q = open.query.toLowerCase();
    return variables.filter(({ token }) => {
      const name = token.slice(1, -1).toLowerCase();
      return name.startsWith(q) || (q.includes(":") && name.split(":", 1)[0] === q.split(":", 1)[0]);
    });
  }, [open, variables]);

  const look = () => {
    const el = ref.current;
    if (!el || !variables) return;
    const caret = el.selectionStart ?? el.value.length;
    const found = /\{([^{}]*)$/.exec(el.value.slice(0, caret));
    setOpen(found ? { query: found[1] ?? "" } : null);
    setActive(0);
  };

  const pick = (token: string) => {
    const el = ref.current;
    if (!el) return;
    const caret = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? caret;
    const found = /\{([^{}]*)$/.exec(el.value.slice(0, caret));
    if (!found) return;
    const start = caret - found[0].length;
    const next = el.value.slice(0, start) + token + el.value.slice(end);
    onChange(next);
    setOpen(null);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const shown = matches.slice(0, 8);
  const common = {
    id,
    value,
    disabled,
    maxLength: limit,
    placeholder,
    className: cn(inputCls, !single && "resize-y"),
    "aria-describedby": hint ? `${id}-hint` : undefined,
    onChange: (e: { target: { value: string } }) => {
      onChange(e.target.value);
      requestAnimationFrame(look);
    },
    onClick: look,
    onBlur: () => setOpen(null),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (!open || shown.length === 0) return;
      if (e.key === "Escape") setOpen(null);
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setActive((a) => (a + (e.key === "ArrowDown" ? 1 : -1) + shown.length) % shown.length);
      } else if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        pick(shown[active]!.token);
      }
    },
  };

  return (
    <Field label={label} hint={hint} id={id}>
      <div className="relative">
        {single ? <input ref={ref} type="text" autoComplete="off" spellCheck={false} {...common} /> : <textarea ref={ref} rows={rows} {...common} />}
        <span aria-hidden className="pointer-events-none absolute bottom-1.5 right-3 text-[11px] text-white/30">
          {value.length}/{limit}
        </span>
        {open && shown.length > 0 && (
          <div role="listbox" aria-label="Available variables" className="absolute left-0 right-0 top-full z-20 mt-1 max-h-64 overflow-auto rounded-xl border border-white/10 bg-zinc-900/95 p-1 shadow-xl backdrop-blur">
            {shown.map((v, i) => (
              <button
                key={v.token}
                type="button"
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(v.token)}
                className={cn("flex w-full flex-col gap-0.5 rounded-lg px-3 py-2 text-left text-sm", i === active ? "bg-white/10" : "hover:bg-white/5")}
              >
                <span className="flex items-center gap-2">
                  <code className="text-[#b9a0ff]">{v.token}</code>
                  <span className="text-xs text-white/35">{v.group}</span>
                </span>
                <span className="text-xs text-white/50">{v.description}</span>
              </button>
            ))}
            {matches.length > shown.length && <p className="px-3 py-1 text-xs text-white/35">Type more to narrow {matches.length} matches.</p>}
          </div>
        )}
      </div>
    </Field>
  );
}

export function NumberField({ label, value, onChange, min, max, step = 1, hint, disabled }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; hint?: string; disabled?: boolean }) {
  const id = useId();
  const [text, setText] = useState(String(value));
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    setText(String(value));
  }
  return (
    <Field label={label} hint={hint ?? `From ${min} to ${max}.`} id={id}>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={text}
        aria-describedby={`${id}-hint`}
        className={cn(inputCls, "max-w-40")}
        onChange={(e) => {
          setText(e.target.value);
          const n = Number(e.target.value);
          if (e.target.value !== "" && Number.isFinite(n)) {
            setLast(n);
            onChange(n);
          }
        }}
      />
    </Field>
  );
}

export interface Choice {
  value: string;
  label: string;
  disabled?: boolean;
}

export function SelectField({ label, choices, value, onChange, hint, disabled }: { label: string; choices: Choice[]; value: string; onChange: (v: string) => void; hint?: string; disabled?: boolean }) {
  const id = useId();
  return (
    <Field label={label} hint={hint} id={id}>
      <select id={id} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} aria-describedby={hint ? `${id}-hint` : undefined} className={inputCls}>
        {choices.map((c) => (
          <option key={c.value} value={c.value} disabled={c.disabled} className="bg-zinc-900">
            {c.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function channelChoices(meta: Meta, none: string | null, extra: Choice[] = []): Choice[] {
  const out: Choice[] = [];
  if (none !== null) out.push({ value: "", label: none });
  out.push(...extra);
  for (const c of meta.channels) out.push({ value: c.id, label: `#${c.name}${c.category ? `  (${c.category})` : ""}${c.canSend ? "" : "  (I can't post here)"}`, disabled: !c.canSend });
  return out;
}

export function ChannelSelect({ label, meta, value, onChange, none = "Off", hint, disabled }: { label: string; meta: Meta; value: string | null; onChange: (v: string | null) => void; none?: string; hint?: string; disabled?: boolean }) {
  const known = value && !meta.channels.some((c) => c.id === value) ? [{ value, label: "A channel that no longer exists" }] : [];
  return <SelectField label={label} choices={[...channelChoices(meta, none), ...known]} value={value ?? ""} onChange={(v) => onChange(v === "" ? null : v)} hint={hint} disabled={disabled} />;
}

export function roleChoices(meta: Meta, none: string | null, value?: string | null): Choice[] {
  const out: Choice[] = [];
  if (none !== null) out.push({ value: "", label: none });
  for (const r of meta.roles) out.push({ value: r.id, label: r.assignable ? `@${r.name}` : `@${r.name}  (above my role)`, disabled: !r.assignable });
  if (value && !meta.roles.some((r) => r.id === value)) out.push({ value, label: "A role that no longer exists" });
  return out;
}

export function RoleSelect({ label, meta, value, onChange, none = "None", hint, disabled }: { label: string; meta: Meta; value: string | null; onChange: (v: string | null) => void; none?: string; hint?: string; disabled?: boolean }) {
  return <SelectField label={label} choices={roleChoices(meta, none, value)} value={value ?? ""} onChange={(v) => onChange(v === "" ? null : v)} hint={hint} disabled={disabled} />;
}

function Chip({ text, onRemove, disabled }: { text: string; onRemove: () => void; disabled?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.06] py-1 pl-2.5 pr-1 text-sm text-white/85">
      {text}
      <button type="button" disabled={disabled} aria-label={`Remove ${text}`} onClick={onRemove} className="grid h-5 w-5 place-items-center rounded-md text-white/50 hover:bg-white/10 hover:text-white">
        ×
      </button>
    </span>
  );
}

/** Chips plus a menu to add more. `pool` is every choice; `values` the current selection. */
export function MultiPicker({ label, pool, values, onChange, hint, empty = "Nothing added.", disabled }: { label: string; pool: Choice[]; values: string[]; onChange: (v: string[]) => void; hint?: string; empty?: string; disabled?: boolean }) {
  const id = useId();
  const names = new Map(pool.map((c) => [c.value, c.label.replace(/\s{2,}\(.*\)$/, "")]));
  return (
    <Field label={label} hint={hint} id={id}>
      <div className="flex flex-wrap gap-2" aria-live="polite">
        {values.length === 0 && <span className="text-sm text-white/35">{empty}</span>}
        {values.map((v) => (
          <Chip key={v} text={names.get(v) ?? "Removed item"} disabled={disabled} onRemove={() => onChange(values.filter((x) => x !== v))} />
        ))}
      </div>
      <select
        id={id}
        value=""
        disabled={disabled}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(e) => e.target.value && onChange([...values, e.target.value])}
        className={inputCls}
      >
        <option value="" className="bg-zinc-900">
          Add…
        </option>
        {pool.filter((c) => c.value !== "" && !values.includes(c.value)).map((c) => (
          <option key={c.value} value={c.value} disabled={c.disabled} className="bg-zinc-900">
            {c.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function ChannelsPicker({ label, meta, values, onChange, hint, disabled }: { label: string; meta: Meta; values: string[]; onChange: (v: string[]) => void; hint?: string; disabled?: boolean }) {
  return <MultiPicker label={label} pool={meta.channels.map((c) => ({ value: c.id, label: `#${c.name}${c.category ? `  (${c.category})` : ""}` }))} values={values} onChange={onChange} hint={hint} disabled={disabled} />;
}

export function RolesPicker({ label, meta, values, onChange, hint, disabled }: { label: string; meta: Meta; values: string[]; onChange: (v: string[]) => void; hint?: string; disabled?: boolean }) {
  return <MultiPicker label={label} pool={meta.roles.map((r) => ({ value: r.id, label: `@${r.name}` }))} values={values} onChange={onChange} hint={hint} disabled={disabled} />;
}

const SHOWN_TAGS = 200;

/** Reads words from a .txt or .env file: one per line or comma separated; KEY=value lines use the value. */
export function wordsFromText(text: string, minLength: number, maxLength: number, lower: boolean) {
  const words: string[] = [];
  let skipped = 0;
  for (let line of text.replace(/^﻿/, "").split(/\r?\n/)) {
    line = line.trim();
    if (!line || line.startsWith("#") || line.startsWith("//")) continue;
    line = line.replace(/^export\s+/, "");
    const assignment = /^[A-Za-z_][\w.-]*\s*=(.*)$/.exec(line);
    if (assignment) line = (assignment[1] ?? "").trim().replace(/^(["'])(.*)\1$/, "$2");
    for (const part of line.split(/[,;]/)) {
      let word = part.trim().replace(/^(["'])(.*)\1$/, "$2").trim();
      if (lower) word = word.toLowerCase();
      if (!word) continue;
      if (word.length < minLength || word.length > maxLength) {
        skipped += 1;
        continue;
      }
      words.push(word);
    }
  }
  return { words, skipped };
}

/** Free-text tags: type a value and press Enter. With `importFile`, load many at once from a .txt or .env file. */
export function TagEditor({ label, values, onChange, max, maxLength, minLength = 1, placeholder, hint, lower, importFile, disabled }: { label: string; values: string[]; onChange: (v: string[]) => void; max: number; maxLength: number; minLength?: number; placeholder?: string; hint?: string; lower?: boolean; importFile?: boolean; disabled?: boolean }) {
  const id = useId();
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [note, setNote] = useState("");
  const file = useRef<HTMLInputElement>(null);

  const q = lower ? query.trim().toLowerCase() : query.trim();
  const matches = q ? values.filter((v) => v.includes(q)) : values;

  const commit = () => {
    let t = text.trim();
    if (lower) t = t.toLowerCase();
    if (!t) return;
    if (t.length < minLength) return setNote(`Use at least ${minLength} characters.`);
    if (values.includes(t)) return setNote("That one is already on the list.");
    if (values.length >= max) return setNote(`The list is full (${max}).`);
    setNote("");
    setText("");
    onChange([...values, t]);
  };

  const importText = async (f: File) => {
    if (f.size > 1_000_000) return setNote("That file is over 1 MB. Split it into smaller files.");
    let content: string;
    try {
      content = await f.text();
    } catch {
      return setNote("That file couldn't be read.");
    }
    if (content.includes("\u0000")) return setNote("That doesn't look like a text file.");
    const found = wordsFromText(content, minLength, maxLength, Boolean(lower));
    const have = new Set(values);
    const fresh: string[] = [];
    let dup = 0;
    let full = 0;
    for (const w of found.words) {
      if (have.has(w)) dup++;
      else if (values.length + fresh.length >= max) full++;
      else {
        have.add(w);
        fresh.push(w);
      }
    }
    if (fresh.length) onChange([...values, ...fresh]);
    const parts = [`Added ${fresh.length}.`];
    if (dup) parts.push(`${dup} were already on the list.`);
    if (found.skipped) parts.push(`${found.skipped} skipped (needs ${minLength} to ${maxLength} characters).`);
    if (full) parts.push(`${full} didn't fit (the list holds ${max}).`);
    if (!found.words.length && !found.skipped) parts.push("The file had no words in it.");
    setNote(parts.join(" ") + (fresh.length ? " Save to apply them." : ""));
  };

  return (
    <Field label={label} id={id} hint={hint ?? (importFile ? "Import a .txt or .env file with one word per line, or words separated by commas. Lines starting with # are ignored." : undefined)}>
      {(values.length > SHOWN_TAGS || query) && <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search the list" aria-label={`Search ${label.toLowerCase()}`} className={inputCls} />}
      <div className="flex flex-wrap gap-2" aria-live="polite">
        {values.length === 0 && <span className="text-sm text-white/35">Nothing added.</span>}
        {values.length > 0 && matches.length === 0 && <span className="text-sm text-white/35">Nothing matches.</span>}
        {matches.slice(0, SHOWN_TAGS).map((v) => (
          <Chip key={v} text={v} disabled={disabled} onRemove={() => onChange(values.filter((x) => x !== v))} />
        ))}
      </div>
      <p className="text-xs text-white/40">
        {values.length} in the list.{matches.length > SHOWN_TAGS ? ` Showing the first ${SHOWN_TAGS}${query ? " matches" : ". Search to find the rest"}.` : ""}
      </p>
      <div className="flex gap-2">
        <input
          id={id}
          type="text"
          value={text}
          disabled={disabled}
          maxLength={maxLength}
          placeholder={placeholder}
          autoComplete="off"
          className={inputCls}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            }
          }}
        />
        <button type="button" disabled={disabled} className={btnCls} onClick={commit}>
          Add
        </button>
      </div>
      {importFile && (
        <div className="flex flex-wrap gap-2">
          <input
            ref={file}
            type="file"
            accept=".txt,.env,text/plain"
            className="sr-only"
            aria-label={`Import ${label.toLowerCase()} from a file`}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void importText(f);
            }}
          />
          <button type="button" disabled={disabled} className={btnCls} onClick={() => file.current?.click()}>
            Import from a file
          </button>
          <button
            type="button"
            disabled={disabled || values.length === 0}
            className={btnCls}
            onClick={() => {
              if (window.confirm(`Remove all ${values.length} from the list? You can still discard before saving.`)) {
                setNote("");
                onChange([]);
              }
            }}
          >
            Clear all
          </button>
        </div>
      )}
      {note && (
        <p role="status" className="text-xs text-[#b9a0ff]">
          {note}
        </p>
      )}
    </Field>
  );
}

export function VipBadge() {
  return <span className="rounded-md bg-[#b9a0ff]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#d6c9ff]">VIP</span>;
}

/** Greys out and disables everything inside (for features a server hasn't unlocked). */
export function Locked({ locked, children }: { locked: boolean; children: ReactNode }) {
  return (
    <fieldset disabled={locked} className={cn("m-0 min-w-0 border-0 p-0", locked && "opacity-50")}>
      <div className="flex flex-col gap-5">{children}</div>
    </fieldset>
  );
}
