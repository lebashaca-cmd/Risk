"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Menu, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { docHref, docNav, docSearch } from "@/lib/docs";

function SearchBox() {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const results = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return docSearch
      .map((e) => {
        const title = e.t.toLowerCase();
        const body = e.x.toLowerCase();
        let score = 0;
        for (const w of words) {
          if (title.includes(w)) score += title.startsWith(w) ? 6 : 4;
          else if (body.includes(w)) score += 1;
          else return null;
        }
        return { e, score };
      })
      .filter((r): r is { e: (typeof docSearch)[number]; score: number } => r !== null)
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
  }, [q]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const t = ev.target as HTMLElement | null;
      if (ev.key === "/" && !(t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA"))) {
        ev.preventDefault();
        ref.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="relative" role="search">
      <label htmlFor="docs-q" className="sr-only">Search the docs</label>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
      <input
        id="docs-q"
        ref={ref}
        type="search"
        autoComplete="off"
        value={q}
        placeholder="Search commands and guides"
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        className="w-full rounded-xl border border-white/10 bg-white/[0.03] py-2.5 pl-9 pr-8 text-sm placeholder:text-white/35 focus:border-[#b9a0ff]/60 focus:outline-none"
      />
      <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-white/10 px-1.5 text-[11px] text-white/35">/</kbd>
      {open && q.trim() && (
        <ul className="absolute left-0 right-0 top-full z-40 mt-1 max-h-96 overflow-auto rounded-xl border border-white/10 bg-zinc-900/95 p-1 shadow-xl backdrop-blur">
          {results.length === 0 && <li className="px-3 py-2 text-sm text-white/45">Nothing found for &quot;{q}&quot;.</li>}
          {results.map(({ e }) => (
            <li key={e.u}>
              <Link href={e.u} onClick={() => { setOpen(false); setQ(""); }} className="block rounded-lg px-3 py-2 hover:bg-white/10">
                <span className="block text-sm text-white">{e.t}</span>
                <span className="block truncate text-xs text-white/40">{e.g}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function DocsSidebar() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const current = path === "/docs" ? "" : path.replace(/^\/docs\//, "");
  return (
    <aside className="lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:self-start lg:overflow-y-auto">
      <div className="flex items-center gap-2 lg:block">
        <div className="min-w-0 flex-1"><SearchBox /></div>
        <button type="button" className="rounded-xl border border-white/10 p-2.5 text-white/70 lg:hidden" aria-expanded={open} aria-controls="docs-nav" aria-label="Pages" onClick={() => setOpen((v) => !v)}>
          {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </div>
      <nav id="docs-nav" aria-label="Documentation" className={cn("mt-4 flex-col gap-5", open ? "flex" : "hidden lg:flex")}>
        {docNav.map((g) => (
          <div key={g.group}>
            <p className="mb-1.5 px-3 text-xs font-medium text-white/40">{g.group}</p>
            <ul>
              {g.items.map((i) => (
                <li key={i.slug}>
                  <Link href={docHref(i.slug)} onClick={() => setOpen(false)} aria-current={i.slug === current ? "page" : undefined} className={cn("block rounded-lg px-3 py-1.5 text-sm transition-colors", i.slug === current ? "bg-white/[0.09] text-white" : "text-white/55 hover:bg-white/5 hover:text-white/90")}>
                    {i.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </aside>
  );
}
