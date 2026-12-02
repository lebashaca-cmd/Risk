import { api } from "./api.js";
import { h } from "./dom.js";
import { playIntro, revealOnScroll, splitWords } from "./anim.js";
import { icon, type IconName } from "./icons.js";
import { applyStatus, currentStatus, onStatus, setExtraStat } from "./status.js";
import type { CommandInfo, ServerInfo, SiteConfig } from "./types.js";

const CATEGORY_ICON: Record<string, IconName> = {
  Info: "info", Utility: "wrench", Moderation: "shield", Fun: "gamepad", Economy: "coin", Community: "welcome",
  Levels: "info", Tickets: "ticket", "Server logs": "logs", Welcome: "welcome", AI: "ai", Lookups: "lookup", Music: "music",
};

function serverCard(server: ServerInfo): HTMLElement {
  const initial = (server.name.trim()[0] ?? "?").toUpperCase();
  const avatar = h("span", { class: "savatar" }, h("span", { class: "sinitial", "aria-hidden": "true" }, initial));
  if (server.icon) {
    const img = h("img", { src: server.icon, alt: "", width: "56", height: "56", loading: "lazy", referrerpolicy: "no-referrer" });
    img.addEventListener("error", () => img.remove());
    avatar.appendChild(img);
  }
  const members = server.members === null ? "" : `${server.members.toLocaleString()} member${server.members === 1 ? "" : "s"}`;
  return h("div", { class: "fcard server" }, avatar, h("span", { class: "ftext" }, h("strong", {}, server.name), members ? h("span", {}, members) : null));
}

function placeholderCard(): HTMLElement {
  return h(
    "div",
    { class: "fcard server ghost" },
    h("span", { class: "savatar" }, h("span", { class: "sinitial", "aria-hidden": "true" }, "+")),
    h("span", { class: "ftext" }, h("strong", {}, "Your server"), h("span", {}, "Add Risk to see it here")),
  );
}

function serverRow(servers: ServerInfo[]): HTMLElement {
  const cards = (): HTMLElement[] => (servers.length > 0 ? servers.map(serverCard) : Array.from({ length: 4 }, placeholderCard));
  const per = servers.length > 0 ? servers.length : 4;
  const copies = Math.max(1, Math.ceil(10 / per));
  const track = h("div", { class: "track" });
  for (const hidden of [false, true]) {
    const group = h("div", { class: "group" });
    for (let i = 0; i < copies; i += 1) group.append(...cards());
    if (hidden) group.setAttribute("aria-hidden", "true");
    track.appendChild(group);
  }
  return h("div", { class: "marquee", role: "group", "aria-label": "Servers using Risk" }, track);
}

/** One small piece of the page that looks like a Discord message, to show what a feature produces. */
function mock(...children: (Node | string | null)[]): HTMLElement {
  return h("div", { class: "mock", "aria-hidden": "true" }, ...children);
}

function mockMusic(): HTMLElement {
  const queue = [["Midnight City", "4:03"], ["Redbone", "5:26"], ["Instant Crush", "5:37"]];
  return mock(
    h("div", { class: "mk-head" }, h("span", { class: "mk-cover" }, icon("music")), h("span", { class: "mk-title" }, h("strong", {}, "Now playing"), h("span", {}, "Nightcall - Kavinsky"))),
    h("div", { class: "mk-bar" }, h("span", { class: "mk-fill", style: "width:42%" })),
    h("div", { class: "mk-times" }, h("span", {}, "1:36"), h("span", {}, "3:50 left")),
    h("div", { class: "mk-list" }, ...queue.map(([t, d], i) => h("div", { class: "mk-li" }, h("span", { class: "mk-n" }, String(i + 1)), h("span", {}, t), h("span", { class: "mk-d" }, d)))),
    h("div", { class: "mk-btns" }, ...["Pause", "Skip", "Loop", "Shuffle", "Stop"].map((t) => h("span", { class: "mk-btn" }, t))),
  );
}

function mockUser(): HTMLElement {
  return mock(
    h("div", { class: "mk-head" }, h("span", { class: "mk-avatar" }, "Z"), h("span", { class: "mk-title" }, h("strong", {}, "Zlitch"), h("span", {}, "@zlitch"))),
    h("div", { class: "mk-line" }, h("b", {}, "Created"), " Sunday, November 6, 2016 (10 years ago)"),
    h("div", { class: "mk-line" }, h("b", {}, "Joined"), " Friday, March 3, 2023 (3 years ago)"),
    h("div", { class: "mk-line" }, h("b", {}, "Roles"), " Member, Booster"),
    h("div", { class: "mk-btns" }, h("span", { class: "mk-btn" }, "Avatar"), h("span", { class: "mk-btn" }, "Banner")),
  );
}

function mockWelcome(): HTMLElement {
  return mock(
    h("div", { class: "mk-head" }, h("span", { class: "mk-avatar" }, "R"), h("span", { class: "mk-title" }, h("strong", {}, "Welcome, Alex!"), h("span", {}, "You are member #1,204"))),
    h("div", { class: "mk-line" }, "Read the rules in #rules, pick your roles and say hi in #chat."),
  );
}

function mockMod(): HTMLElement {
  return mock(
    h("div", { class: "mk-line" }, h("b", {}, "Timeout"), " Alex for 10 minutes"),
    h("div", { class: "mk-line mk-dim" }, "Reason: spam. Logged in #mod-log with the case number."),
    h("div", { class: "mk-line" }, h("b", {}, "Anti-raid"), " 12 joins in 60s, new accounts held"),
  );
}

function mockTicket(): HTMLElement {
  return mock(
    h("div", { class: "mk-line" }, h("b", {}, "Support"), " Press the button to open a private ticket."),
    h("div", { class: "mk-btns" }, h("span", { class: "mk-btn mk-primary" }, "Open ticket"), h("span", { class: "mk-btn" }, "Transcript")),
  );
}

function tile(cls: string, ic: IconName, title: string, text: string, preview: HTMLElement): HTMLElement {
  return h("article", { class: `tile ${cls}`, "data-reveal": true }, h("div", { class: "tile-copy" }, h("span", { class: "tile-ic" }, icon(ic)), h("h3", {}, title), h("p", {}, text)), preview);
}

function stat(key: string, label: string, unit = ""): HTMLElement {
  return h("div", { class: "stat" }, h("b", { class: "num", "data-stat": key, "data-empty": "true" }, "–"), unit ? h("span", { class: "stat-unit" }, unit) : null, h("span", { class: "stat-label" }, label));
}

function step(n: string, title: string, text: string): HTMLElement {
  return h("li", { class: "step", "data-reveal": true }, h("span", { class: "step-n" }, n), h("h3", {}, title), h("p", {}, text));
}

function faq(q: string, a: string): HTMLElement {
  return h("details", { class: "faq" }, h("summary", {}, q, h("span", { class: "faq-plus", "aria-hidden": "true" }, icon("plus"))), h("p", {}, a));
}

export function renderHome(config: SiteConfig): { node: HTMLElement; cleanup: () => void } {
  const main = h("span", { class: "h1-main" }, "Run your server");
  splitWords(main);
  const title = h("h1", { id: "hero-title" }, main, h("span", { class: "h1-sub", "data-step": true, style: "--s:1" }, "with Risk"));

  const invite = config.inviteUrl ? h("a", { class: "btn btn-primary", href: config.inviteUrl, rel: "noopener" }, icon("link"), "Add to Discord") : null;
  const hero = h(
    "section",
    { class: "hero2 container", "aria-labelledby": "hero-title" },
    h("img", { class: "hero-logo", "data-step": true, style: "--s:0", src: "/assets/logo.jpg", alt: "", width: "88", height: "88", decoding: "async" }),
    title,
    h("p", { class: "lede", "data-step": true, style: "--s:2" }, "Music, moderation, tickets, levels, welcome messages and more in one Discord bot. Start a command with !, ? or , whichever you like."),
    h("div", { class: "actions", "data-step": true, style: "--s:3" }, invite, h("a", { class: "btn btn-quiet", href: "/commands", "data-link": true }, icon("terminal"), "View Commands")),
    h(
      "p",
      { class: "hero-stats", "data-step": true, style: "--s:4", id: "status" },
      h("span", { class: "live" }, h("span", { class: "status-dot", "data-status-dot": true, "data-state": "checking" }), h("span", { "data-status-label": true }, "Checking status")),
      h("span", { class: "sep", "aria-hidden": "true" }, "·"),
      h("span", { class: "stat-inline" }, h("b", { "data-stat": "guilds", "data-empty": "true" }, "–"), " servers"),
      h("span", { class: "sep", "aria-hidden": "true" }, "·"),
      h("span", { class: "stat-inline" }, h("b", { "data-stat": "commands", "data-empty": "true" }, "–"), " commands"),
    ),
  );

  const rows = h("section", { class: "feature-rows", "aria-label": "Servers using Risk", "data-step": true, style: "--s:5" });
  let shown = "";
  const fillRows = (servers: ServerInfo[]): void => {
    const key = JSON.stringify(servers);
    if (key === shown && rows.firstChild) return;
    shown = key;
    rows.replaceChildren(h("p", { class: "strip-label" }, servers.length > 0 ? "Servers running Risk" : "Servers running Risk will show up here"), serverRow(servers));
  };
  fillRows(currentStatus()?.servers ?? []);
  const stopStatus = onStatus((status) => fillRows(status?.servers ?? []));

  const features = h(
    "section",
    { class: "container section", "aria-labelledby": "feat-title" },
    h("div", { class: "sec-head", "data-reveal": true }, h("h2", { id: "feat-title" }, "What Risk posts in your server"), h("p", { class: "lede" }, "Short, clean messages that look the same everywhere.")),
    h(
      "div",
      { class: "bento" },
      tile("t-music", "music", "Music with a live panel", "Queue, time left, volume, EQ, sound modes and an Auto DJ that keeps songs coming.", mockMusic()),
      tile("t-user", "info", "Cards, not clutter", "User, server and bot info in tidy cards with buttons for the avatar and banner.", mockUser()),
      tile("t-welcome", "welcome", "Welcome your members", "Greet people with your own message, role and channel.", mockWelcome()),
      tile("t-mod", "shield", "Moderation and logs", "Timeouts, bans, anti-raid and a log of what happened.", mockMod()),
      tile("t-ticket", "ticket", "Tickets", "Private support channels with transcripts.", mockTicket()),
    ),
  );

  const catGrid = h("div", { class: "cat-grid" });
  const cats = h(
    "section",
    { class: "container section", "aria-labelledby": "cats-title" },
    h("div", { class: "sec-head", "data-reveal": true }, h("h2", { id: "cats-title" }, "Countless more commands"), h("p", { class: "lede" }, "Pick a category to see every command in it.")),
    catGrid,
  );

  const stats = h(
    "section",
    { class: "container section", "aria-label": "Risk in numbers" },
    h("div", { class: "stats", "data-reveal": true }, stat("guilds", "servers"), stat("commands", "commands"), stat("latency", "latency", "ms")),
  );

  const steps = h(
    "section",
    { class: "container section", "aria-labelledby": "steps-title" },
    h("div", { class: "sec-head", "data-reveal": true }, h("h2", { id: "steps-title" }, "Get started in minutes")),
    h(
      "ol",
      { class: "steps" },
      step("1", "Add Risk", "Press Add to Discord and pick your server."),
      step("2", "Set it up", "Open the dashboard to set the welcome message, music, logs and more. No commands needed."),
      step("3", "Enjoy", "Run !play, !userinfo or !help. Prefixes ! ? and , all work."),
    ),
  );

  const faqs = h(
    "section",
    { class: "container section narrow", "aria-labelledby": "faq-title" },
    h("div", { class: "sec-head", "data-reveal": true }, h("h2", { id: "faq-title" }, "Questions")),
    h(
      "div",
      { class: "faqs", "data-reveal": true },
      faq("Is Risk free?", "You can add Risk and use its commands for free. VIP is an optional upgrade with extras; see the VIP page for what it adds."),
      faq("How do I add it to my server?", "Press Add to Discord, choose your server and approve the permissions. You need the Manage Server permission."),
      faq("What permissions does it need?", "The invite link asks for what the features use, like sending messages, managing roles and channels for moderation, and connecting to voice for music. You can remove any you don't want to use."),
      faq("Which prefixes work?", "!, ? and , all work. Use !help or the command list to see everything."),
      faq("Where can I get help?", "Join the support server from the top bar or the footer."),
    ),
  );

  const cta = h(
    "section",
    { class: "container section", "aria-labelledby": "cta-title" },
    h(
      "div",
      { class: "cta-panel", "data-reveal": true },
      h("h2", { id: "cta-title" }, "Ready to get started?"),
      h("p", { class: "lede" }, "Add Risk in one click, then open the dashboard."),
      h(
        "div",
        { class: "actions" },
        config.inviteUrl ? h("a", { class: "btn btn-primary", href: config.inviteUrl, rel: "noopener" }, icon("link"), "Add to Discord") : null,
        config.supportUrl ? h("a", { class: "btn btn-quiet", href: config.supportUrl, rel: "noopener" }, "Support server") : h("a", { class: "btn btn-quiet", href: "/commands", "data-link": true }, "View Commands"),
      ),
    ),
  );

  const node = h("div", { class: "view intro home2" }, hero, rows, features, cats, stats, steps, faqs, cta);

  const stopReveal = revealOnScroll(node, "[data-reveal]", "in", 0.15);
  applyStatus(node);
  playIntro(node);

  let stopCats: () => void = () => undefined;
  api
    .commands()
    .then((data) => {
      setExtraStat("commands", data.commands.length);
      const groups = new Map<string, CommandInfo[]>();
      for (const command of data.commands) groups.set(command.category, [...(groups.get(command.category) ?? []), command]);
      catGrid.replaceChildren(
        ...[...groups].map(([name, items], i) =>
          h(
            "a",
            { class: "cat", href: "/commands", "data-link": true, "data-reveal": true, style: `--n:${i % 4}`, "aria-label": `${name}: ${items.length} commands` },
            h("span", { class: "cat-ic" }, icon(CATEGORY_ICON[name] ?? "terminal")),
            h("span", { class: "cat-name" }, name),
            h("span", { class: "cat-count" }, `${items.length}`),
          ),
        ),
      );
      stopCats = revealOnScroll(catGrid, ".cat", "in", 0.2);
    })
    .catch(() => cats.remove());

  return { node, cleanup: () => { stopReveal(); stopCats(); stopStatus(); } };
}
