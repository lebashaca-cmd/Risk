import { h } from "./dom.js";
import type { Child } from "./dom.js";
import type { Meta, TemplateVariable } from "./dash-types.js";

let counter = 0;
export function uid(prefix: string): string {
  counter += 1;
  return `${prefix}-${counter}`;
}

export function group(title: string, hint: string | null, ...children: Child[]): HTMLElement {
  return h("section", { class: "dash-group" }, h("h3", {}, title), hint ? h("p", { class: "dash-hint" }, hint) : null, ...children);
}

function labelled(id: string, label: string, control: HTMLElement, hint?: string): HTMLElement {
  return h(
    "div",
    { class: "dash-field" },
    h("label", { for: id }, label),
    control,
    hint ? h("p", { class: "dash-hint", id: `${id}-hint` }, hint) : null,
  );
}

export function toggle(label: string, hint: string | undefined, value: boolean, onChange: (value: boolean) => void): HTMLElement {
  const id = uid("sw");
  const input = h("input", { type: "checkbox", id, role: "switch", class: "dash-switch-input", "aria-describedby": hint ? `${id}-hint` : null });
  input.checked = value;
  input.addEventListener("change", () => onChange(input.checked));
  return h(
    "div",
    { class: "dash-toggle" },
    input,
    h("label", { for: id, class: "dash-switch", "aria-hidden": "true" }),
    h("div", { class: "dash-toggle-text" }, h("label", { for: id }, label), hint ? h("p", { class: "dash-hint", id: `${id}-hint` }, hint) : null),
  );
}

interface TextOptions {
  max?: number;
  placeholder?: string;
  hint?: string;
  rows?: number;
  variables?: TemplateVariable[];
  single?: boolean; // a one-line box instead of a text area
}

export function textInput(label: string, value: string, onChange: (value: string) => void, options: TextOptions = {}): HTMLElement {
  if (options.variables) return textArea(label, value, onChange, { ...options, single: true });
  const id = uid("tx");
  const input = h("input", { type: "text", id, class: "dash-input", maxlength: options.max ?? 200, placeholder: options.placeholder ?? "", autocomplete: "off", spellcheck: false, "aria-describedby": options.hint ? `${id}-hint` : null });
  input.value = value;
  input.addEventListener("input", () => onChange(input.value));
  return labelled(id, label, input, options.hint);
}

export function textArea(label: string, value: string, onChange: (value: string) => void, options: TextOptions = {}): HTMLElement {
  const id = uid("ta");
  const shared = {
    id,
    maxlength: options.max ?? (options.single ? 200 : 1500),
    placeholder: options.placeholder ?? "",
    "aria-describedby": options.hint ? `${id}-hint` : null,
    role: options.variables ? "combobox" : null,
    "aria-autocomplete": options.variables ? "list" : null,
    "aria-expanded": options.variables ? "false" : null,
    "aria-controls": options.variables ? `${id}-suggestions` : null,
  };
  const area = (options.single
    ? h("input", { ...shared, type: "text", class: "dash-input", autocomplete: "off", spellcheck: false }) as unknown
    : h("textarea", { ...shared, class: "dash-input dash-area", rows: options.rows ?? 4 })) as HTMLTextAreaElement; // a one-line box shares everything this uses
  area.value = value;
  const limit = options.max ?? (options.single ? 200 : 1500);
  const counterEl = h("span", { class: "dash-count", "aria-hidden": "true" }, `${value.length}/${limit}`);
  const suggestions = options.variables ? h("div", { id: `${id}-suggestions`, class: "dash-variable-suggestions", role: "listbox", "aria-label": "Available variables", hidden: true }) : null;
  const wrap = h("div", { class: "dash-area-wrap" }, area, counterEl, suggestions);
  let active = 0;

  const closeSuggestions = (): void => {
    if (!suggestions) return;
    suggestions.hidden = true;
    area.setAttribute("aria-expanded", "false");
    area.removeAttribute("aria-activedescendant");
  };
  const selectVariable = (token: string): void => {
    if (!suggestions) return;
    const caret = area.selectionStart ?? area.value.length;
    const end = area.selectionEnd ?? caret;
    const before = area.value.slice(0, caret);
    const open = /\{([^{}]*)$/.exec(before);
    if (!open) return;
    const start = caret - open[0].length;
    area.value = area.value.slice(0, start) + token + area.value.slice(end);
    const nextCaret = start + token.length;
    area.setSelectionRange(nextCaret, nextCaret);
    counterEl.textContent = `${area.value.length}/${limit}`;
    closeSuggestions();
    area.focus();
    onChange(area.value);
  };
  const updateSuggestions = (): void => {
    if (!suggestions || !options.variables) return;
    const caret = area.selectionStart ?? area.value.length;
    const open = /\{([^{}]*)$/.exec(area.value.slice(0, caret));
    if (!open) {
      closeSuggestions();
      return;
    }

    const query = (open[1] ?? "").toLowerCase();
    const matches = options.variables.filter(({ token }) => {
      const name = token.slice(1, -1).toLowerCase();
      return name.startsWith(query) || (query.includes(":") && name.split(":", 1)[0] === query.split(":", 1)[0]);
    });
    if (!matches.length) {
      closeSuggestions();
      return;
    }

    active = 0;
    const shown = matches.slice(0, 8);
    suggestions.replaceChildren(...shown.map((variable, index) => {
      const optionId = `${id}-suggestion-${index}`;
      const option = h(
        "button",
        { id: optionId, type: "button", class: "dash-variable-option", role: "option", "aria-selected": index === 0 ? "true" : "false" },
        h("span", { class: "dash-variable-token" }, variable.token),
        h("span", { class: "dash-variable-group" }, variable.group),
        h("span", { class: "dash-variable-description" }, variable.description),
      );
      option.addEventListener("mousedown", (event) => event.preventDefault());
      option.addEventListener("click", () => selectVariable(variable.token));
      return option;
    }));
    if (matches.length > shown.length) {
      suggestions.appendChild(h("p", { class: "dash-variable-more" }, `Type more to narrow ${matches.length} matches.`));
    }
    suggestions.hidden = false;
    area.setAttribute("aria-expanded", "true");
    area.setAttribute("aria-activedescendant", `${id}-suggestion-0`);
  };
  area.addEventListener("input", () => {
    counterEl.textContent = `${area.value.length}/${limit}`;
    onChange(area.value);
    updateSuggestions();
  });
  if (suggestions) {
    area.addEventListener("keydown", (event) => {
      if (suggestions.hidden) return;
      const options = [...suggestions.querySelectorAll<HTMLElement>('[role="option"]')];
      if (event.key === "Escape") {
        closeSuggestions();
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        active = (active + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
        options.forEach((option, index) => option.setAttribute("aria-selected", String(index === active)));
        area.setAttribute("aria-activedescendant", options[active]?.id ?? "");
      } else if (event.key === "Enter" || event.key === "Tab") {
        const selected = options[active];
        if (selected) {
          event.preventDefault();
          selectVariable(selected.querySelector(".dash-variable-token")?.textContent ?? "");
          active = 0;
        }
      }
    });
    area.addEventListener("keyup", (event) => {
      if (event.key === "Escape") return;
      if (suggestions.hidden || !["ArrowUp", "ArrowDown", "Enter", "Tab"].includes(event.key)) updateSuggestions();
    });
    area.addEventListener("click", updateSuggestions);
    area.addEventListener("blur", closeSuggestions);
  }
  return labelled(id, label, wrap, options.hint);
}

export function numberInput(label: string, value: number, onChange: (value: number) => void, min: number, max: number, step = 1, hint?: string): HTMLElement {
  const id = uid("nm");
  const input = h("input", { type: "number", id, class: "dash-input dash-number", min, max, step, inputmode: "decimal", "aria-describedby": hint ? `${id}-hint` : null });
  input.value = String(value);
  input.addEventListener("input", () => {
    const parsed = Number(input.value);
    if (input.value !== "" && Number.isFinite(parsed)) onChange(parsed);
  });
  return labelled(id, label, input, hint ?? `From ${min} to ${max}.`);
}

export interface Choice {
  value: string;
  label: string;
  disabled?: boolean;
}

export function selectInput(label: string, choices: Choice[], value: string, onChange: (value: string) => void, hint?: string): HTMLElement {
  const id = uid("sl");
  const select = h("select", { id, class: "dash-input", "aria-describedby": hint ? `${id}-hint` : null });
  for (const choice of choices) {
    const option = h("option", { value: choice.value, disabled: choice.disabled ?? false }, choice.label);
    if (choice.value === value) option.selected = true;
    select.appendChild(option);
  }
  select.addEventListener("change", () => onChange(select.value));
  return labelled(id, label, select, hint);
}

export function channelChoices(meta: Meta, none: string | null, extra: Choice[] = []): Choice[] {
  const choices: Choice[] = [];
  if (none !== null) choices.push({ value: "", label: none });
  choices.push(...extra);
  for (const channel of meta.channels) {
    choices.push({ value: channel.id, label: `#${channel.name}${channel.category ? `  (${channel.category})` : ""}${channel.canSend ? "" : "  (I can't post here)"}`, disabled: !channel.canSend });
  }
  return choices;
}

export function channelSelect(label: string, meta: Meta, value: string | null, onChange: (value: string | null) => void, none = "Off", hint?: string): HTMLElement {
  const known = value && !meta.channels.some((c) => c.id === value) ? [{ value, label: "A channel that no longer exists" }] : [];
  return selectInput(label, [...channelChoices(meta, none), ...known], value ?? "", (v) => onChange(v === "" ? null : v), hint);
}

export function roleSelect(label: string, meta: Meta, value: string | null, onChange: (value: string | null) => void, none = "None", hint?: string): HTMLElement {
  const choices: Choice[] = [{ value: "", label: none }];
  for (const role of meta.roles) choices.push({ value: role.id, label: role.assignable ? `@${role.name}` : `@${role.name}  (above my role)`, disabled: !role.assignable });
  if (value && !meta.roles.some((r) => r.id === value)) choices.push({ value, label: "A role that no longer exists" });
  return selectInput(label, choices, value ?? "", (v) => onChange(v === "" ? null : v), hint);
}

function chip(text: string, onRemove: () => void, color?: string | null): HTMLElement {
  const remove = h("button", { type: "button", class: "dash-chip-x", "aria-label": `Remove ${text}` }, "×");
  remove.addEventListener("click", onRemove);
  return h("span", { class: "dash-chip" }, color ? h("i", { class: "dash-dot", style: `background:${color}` }) : null, text, remove);
}

/** A list of chips with a picker to add more. `pool` is the choices; `values` is the current selection. */
export function multiPicker(label: string, pool: Choice[], values: string[], onChange: (values: string[]) => void, hint?: string, empty = "Nothing added."): HTMLElement {
  const id = uid("mp");
  const list = h("div", { class: "dash-chips", "aria-live": "polite" });
  const select = h("select", { id, class: "dash-input", "aria-describedby": hint ? `${id}-hint` : null });
  const names = new Map(pool.map((c) => [c.value, c.label.replace(/\s{2,}\(.*\)$/, "")]));
  const draw = (): void => {
    list.replaceChildren();
    if (values.length === 0) list.appendChild(h("span", { class: "dash-empty" }, empty));
    for (const value of values) {
      list.appendChild(
        chip(names.get(value) ?? "Removed item", () => {
          values = values.filter((v) => v !== value);
          onChange(values);
          draw();
        }),
      );
    }
    select.replaceChildren(h("option", { value: "" }, "Add…"));
    for (const choice of pool) {
      if (values.includes(choice.value) || choice.value === "") continue;
      select.appendChild(h("option", { value: choice.value }, choice.label));
    }
  };
  select.addEventListener("change", () => {
    if (!select.value) return;
    values = [...values, select.value];
    onChange(values);
    draw();
    select.focus();
  });
  draw();
  return labelled(id, label, h("div", { class: "dash-multi" }, list, select), hint);
}

export function multiChannels(label: string, meta: Meta, values: string[], onChange: (values: string[]) => void, hint?: string): HTMLElement {
  const pool = meta.channels.map((c) => ({ value: c.id, label: `#${c.name}${c.category ? `  (${c.category})` : ""}` }));
  return multiPicker(label, pool, values, onChange, hint);
}

export function multiRoles(label: string, meta: Meta, values: string[], onChange: (values: string[]) => void, hint?: string): HTMLElement {
  return multiPicker(label, meta.roles.map((r) => ({ value: r.id, label: `@${r.name}` })), values, onChange, hint);
}

const SHOWN_TAGS = 200;

/** Pulls words out of a .txt or .env file: one per line, or comma separated. KEY=value lines use the value. */
export function wordsFromText(text: string, minLength: number, maxLength: number, lower: boolean): { words: string[]; skipped: number } {
  const words: string[] = [];
  let skipped = 0;
  for (let line of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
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

/** Free-text tags: type a value and press Enter or Add. With `importFile`, also load many at once from a .txt or .env file. */
export function tagEditor(label: string, values: string[], onChange: (values: string[]) => void, options: { max: number; maxLength: number; minLength?: number; placeholder?: string; hint?: string; lower?: boolean; importFile?: boolean }): HTMLElement {
  const id = uid("tg");
  const list = h("div", { class: "dash-chips", "aria-live": "polite" });
  const input = h("input", { type: "text", id, class: "dash-input", maxlength: options.maxLength, placeholder: options.placeholder ?? "", autocomplete: "off", "aria-describedby": options.hint ? `${id}-hint` : null });
  const add = h("button", { type: "button", class: "btn btn-quiet btn-small" }, "Add");
  const note = h("p", { class: "dash-hint dash-note", role: "status" });
  const count = h("p", { class: "dash-hint" });
  const find = h("input", { type: "search", class: "dash-input", placeholder: "Search the list", "aria-label": `Search ${label.toLowerCase()}`, autocomplete: "off" });
  let query = "";
  const draw = (): void => {
    list.replaceChildren();
    const matches = query ? values.filter((v) => v.includes(query)) : values;
    if (values.length === 0) list.appendChild(h("span", { class: "dash-empty" }, "Nothing added."));
    else if (matches.length === 0) list.appendChild(h("span", { class: "dash-empty" }, "Nothing matches."));
    const fragment = document.createDocumentFragment();
    for (const value of matches.slice(0, SHOWN_TAGS)) {
      fragment.appendChild(
        chip(value, () => {
          values = values.filter((v) => v !== value);
          onChange(values);
          draw();
        }),
      );
    }
    list.appendChild(fragment);
    count.textContent = `${values.length} in the list.` + (matches.length > SHOWN_TAGS ? ` Showing the first ${SHOWN_TAGS}${query ? " matches" : ". Search to find the rest"}.` : "");
    find.hidden = values.length <= SHOWN_TAGS && !query;
  };
  const merge = (incoming: string[]): { added: number; duplicates: number; full: number } => {
    const have = new Set(values);
    const fresh: string[] = [];
    let duplicates = 0;
    let full = 0;
    for (const word of incoming) {
      if (have.has(word)) {
        duplicates += 1;
        continue;
      }
      if (values.length + fresh.length >= options.max) {
        full += 1;
        continue;
      }
      have.add(word);
      fresh.push(word);
    }
    if (fresh.length) {
      values = [...values, ...fresh];
      onChange(values);
    }
    return { added: fresh.length, duplicates, full };
  };
  const commit = (): void => {
    let text = input.value.trim();
    if (options.lower) text = text.toLowerCase();
    if (!text) return;
    if (text.length < (options.minLength ?? 1)) {
      note.textContent = `Use at least ${options.minLength} characters.`;
      return;
    }
    if (values.includes(text)) {
      note.textContent = "That one is already on the list.";
      return;
    }
    if (values.length >= options.max) {
      note.textContent = `The list is full (${options.max}).`;
      return;
    }
    note.textContent = "";
    values = [...values, text];
    input.value = "";
    onChange(values);
    draw();
  };
  add.addEventListener("click", commit);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      commit();
    }
  });
  find.addEventListener("input", () => {
    query = options.lower ? find.value.trim().toLowerCase() : find.value.trim();
    draw();
  });

  const tools = h("div", { class: "dash-add" });
  if (options.importFile) {
    const file = h("input", { type: "file", accept: ".txt,.env,text/plain", class: "sr-only", "aria-label": `Import ${label.toLowerCase()} from a file` });
    const choose = h("button", { type: "button", class: "btn btn-quiet btn-small" }, "Import from a file");
    const clear = h("button", { type: "button", class: "btn btn-quiet btn-small" }, "Clear all");
    choose.addEventListener("click", () => file.click());
    file.addEventListener("change", async () => {
      const chosen = file.files?.[0];
      file.value = "";
      if (!chosen) return;
      if (chosen.size > 1_000_000) {
        note.textContent = "That file is over 1 MB. Split it into smaller files.";
        return;
      }
      let text: string;
      try {
        text = await chosen.text();
      } catch {
        note.textContent = "That file couldn't be read.";
        return;
      }
      if (text.includes("\u0000")) {
        note.textContent = "That doesn't look like a text file.";
        return;
      }
      const found = wordsFromText(text, options.minLength ?? 1, options.maxLength, Boolean(options.lower));
      const result = merge(found.words);
      draw();
      const parts = [`Added ${result.added}.`];
      if (result.duplicates) parts.push(`${result.duplicates} were already on the list.`);
      if (found.skipped) parts.push(`${found.skipped} skipped (needs ${options.minLength ?? 1} to ${options.maxLength} characters).`);
      if (result.full) parts.push(`${result.full} didn't fit (the list holds ${options.max}).`);
      if (!found.words.length && !found.skipped) parts.push("The file had no words in it.");
      note.textContent = parts.join(" ") + (result.added ? " Save to apply them." : "");
    });
    clear.addEventListener("click", () => {
      if (values.length === 0) return;
      if (!window.confirm(`Remove all ${values.length} from the list? You can still discard before saving.`)) return;
      values = [];
      onChange(values);
      note.textContent = "";
      draw();
    });
    tools.append(choose, clear, file);
  }
  draw();
  return labelled(id, label, h("div", { class: "dash-multi" }, find, list, count, h("div", { class: "dash-add" }, input, add), tools, note), options.hint ? options.hint : options.importFile ? "Import a .txt or .env file with one word per line, or words separated by commas. Lines starting with # are ignored." : undefined);
}

/** Disables every control inside an element (used for features a server hasn't unlocked). */
export function lockControls(root: HTMLElement, locked: boolean): HTMLElement {
  if (locked) root.querySelectorAll<HTMLElement>("input, select, textarea, button").forEach((el) => el.setAttribute("disabled", ""));
  root.classList.toggle("is-locked", locked);
  return root;
}

export function vipBadge(): HTMLElement {
  return h("span", { class: "dash-vip" }, "VIP");
}
