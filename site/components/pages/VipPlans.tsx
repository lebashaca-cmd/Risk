"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { btnCls, btnPrimary } from "@/components/dash/ui";

type Key = "basic" | "lifetime" | "white" | "supreme";
interface Config {
  supportUrl: string | null;
  vip?: Record<Key, { price: string; url: string | null; variant?: string | null }>;
  shoppex?: { shop: string; product: string } | null;
}

// Shoppex checkout window. The shop and product ids are public (they sit in every buy button's HTML).
const SHOPPEX = { shop: "risk-bot", product: "01a26943-3180-7e55-a2e0-2a721fd70b71" };

const CORE = [
  "Scheduled announcements, from the dashboard or with !schedule",
  "Embed-style auto-replies and a custom accent colour",
  "!vippoll, !vipannounce, !vipsay and !vipembed",
  "!servercard, !userreport, !rolereport and !topmessages",
  "!vipcolor and !viprolecolor",
  "A VIP badge and tab in your server's dashboard",
];

// Edit this list to change what each plan says. Prices and checkout links come from the bot's site settings.
const PLANS: { key: Key; name: string; period: string; note: string; perks: string[]; featured?: boolean }[] = [
  { key: "basic", name: "Basic", period: "per month", note: "Cancel any time. VIP stays on until the end of the month you paid for.", perks: [...CORE, "Renews every month until you cancel"] },
  { key: "lifetime", name: "Lifetime", period: "one time", note: "Pay once. Every VIP feature, forever, on that server.", perks: ["Everything in Basic, VIP White and VIP Supreme", "Custom commands, auto reactions, welcome DM, auto delete, server lock, backups and more", "Up to 200 custom commands", "Lifetime-only: !founder supporter card and !motd message of the day", "Never expires, and new VIP features are included"], featured: true },
  { key: "white", name: "VIP White", period: "per month", note: "Everything in Basic, plus tools for running a community.", perks: ["Everything in Basic", "!customcmd: your own text commands (up to 50)", "!autoreact: react to chosen words", "!welcomedm: a private welcome message", "!embededit and !stafflist", "!honeypot: a trap channel that bans spam bots", "!stickyroles and !joingate (new-account filter)", "Priority support in the support server"] },
  { key: "supreme", name: "VIP Supreme", period: "per month", note: "Everything in White, plus power tools for big servers.", perks: ["Everything in VIP White", "!autodelete: clear a channel on a timer", "!lockall and !unlockall for the whole server", "!serverbackup and !permaudit", "!membercounter and !slowmodeall", "!massrole and !exportmembers", "Up to 200 custom commands"] },
];

export function VipPlans() {
  const [config, setConfig] = useState<Config | null>(null);
  useEffect(() => {
    fetch("/api/site-config", { headers: { Accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : null))
      .then(setConfig)
      .catch(() => setConfig(null));
  }, []);
  const support = config?.supportUrl || "/support";
  const shoppex = config?.shoppex ?? SHOPPEX;
  return (
    <>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {PLANS.map((p) => {
          const data = config?.vip?.[p.key];
          return (
            <article key={p.key} className={cn("flex flex-col rounded-2xl border p-5", p.featured ? "border-[#b9a0ff]/60 bg-[#b9a0ff]/[0.06]" : "border-white/10 bg-white/[0.02]")}>
              <h2 className="text-lg font-semibold">{p.name}</h2>
              <p className="mt-2 flex items-baseline gap-2"><strong className="text-3xl font-semibold">{data?.price ?? "—"}</strong><span className="text-sm text-white/45">{p.period}</span></p>
              <p className="mt-2 text-sm text-white/55">{p.note}</p>
              <p className="mt-4 text-xs font-medium text-white/40">What&apos;s included</p>
              <ul className="mt-2 flex-1 list-disc space-y-1.5 pl-4 text-sm text-white/70">{p.perks.map((t) => <li key={t}>{t}</li>)}</ul>
              {data?.url ? (
                <a href={data.url} target="_blank" rel="noopener noreferrer" className={cn(p.featured ? btnPrimary : btnCls, "mt-5")}>Get {p.name.toLowerCase()}</a>
              ) : (
                // Shoppex's embed script (loaded in the layout) opens the checkout window when this is pressed.
                <button
                  type="button"
                  data-shoppex-shop-id={shoppex.shop}
                  data-shoppex-product-id={shoppex.product}
                  data-shoppex-variant-id={data?.variant || undefined}
                  data-shoppex-theme="dark"
                  className={cn(p.featured ? btnPrimary : btnCls, "mt-5")}
                >
                  Get {p.name.toLowerCase()}
                </button>
              )}
            </article>
          );
        })}
      </div>
      <h2 className="mt-12 text-xl font-semibold">After you pay</h2>
      <ol className="mt-3 list-decimal space-y-2 pl-5 text-white/70">
        <li>After you pay, your key arrives on the order page and in your Discord DMs. It looks like <code className="rounded bg-white/10 px-1.5 py-0.5 text-sm">RISK-XXXX-XXXX-XXXX-XXXX</code>.</li>
        <li>In the server you want to upgrade, run <code className="rounded bg-white/10 px-1.5 py-0.5 text-sm">!redeem</code> followed by your key. You need the Manage Server permission.</li>
        <li>VIP turns on right away for that server, and the VIP tab in the dashboard unlocks.</li>
      </ol>
      <p className="mt-4 text-sm text-white/55">No key after paying? Ask in the <a className="underline" href={support} target="_blank" rel="noopener noreferrer">support server</a> with your receipt.</p>
      <p className="mt-6 text-sm text-white/40">VIP belongs to one server. Payments are handled by the payment provider, and Risk never sees your card details.</p>
    </>
  );
}
