"use client";

import { PlasmaBackground } from "@/components/background/PlasmaBackground";
import { Command } from "@/types/commands";
import { CommandCard } from "@/components/commands";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { categories } from "@/data/categories";
import { transformApiCommandsToCommands } from "@/lib/commands";
import { cn } from "@/lib/utils";

async function fetchCommands(): Promise<Command[]> {
  const response = await fetch("/api/commands");
  if (!response.ok) throw new Error("Couldn't fetch commands");
  const data = await response.json();
  return transformApiCommandsToCommands(data);
}

export default function CommandsPage() {
  const [commands, setCommands] = useState<Command[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [displayCount, setDisplayCount] = useState(30);
  const observerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchCommands()
      .then(setCommands)
      .catch(() => setError("Failed to load commands"))
      .finally(() => setIsLoading(false));
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);
      if (event.key === "/" && !isTyping) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const filteredCommands = useMemo(() => {
    const byCategory =
      activeCategory === "All"
        ? commands
        : commands.filter((cmd) => {
          if (!cmd.cog) return false;
          return cmd.cog.trim().toLowerCase() === activeCategory.trim().toLowerCase();
        });

    if (!searchQuery.trim()) return byCategory;

    const q = searchQuery.toLowerCase();
    return byCategory.filter(
      (command) =>
        command.name.toLowerCase().includes(q) ||
        command.description.toLowerCase().includes(q) ||
        command.aliases?.some((alias: string) => alias.toLowerCase().includes(q))
    );
  }, [activeCategory, searchQuery, commands]);

  const displayedCommands = useMemo(
    () => filteredCommands.slice(0, displayCount),
    [filteredCommands, displayCount]
  );
  const hasMore = displayCount < filteredCommands.length;

  const loadMore = useCallback(() => setDisplayCount((prev) => prev + 30), []);

  useEffect(() => {
    setDisplayCount(30);
  }, [activeCategory, searchQuery]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore) {
          loadMore();
        }
      },
      { threshold: 0.1 }
    );
    const el = observerRef.current;
    if (el) observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loadMore]);

  const categoryCommandCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const cmd of commands) {
      if (!cmd.cog) continue;
      const key = cmd.cog.trim();
      counts[key] = (counts[key] || 0) + 1;
    }
    return counts;
  }, [commands]);

  const prefix = "!";

  return (
    <main className="relative pt-6 pb-16">
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#0b0a10]" aria-hidden="true">
        <PlasmaBackground className="absolute inset-0 opacity-70" />
        <div className="absolute inset-0 bg-[#0b0a10]/55" />
      </div>
      <div className="mx-auto max-w-6xl px-4">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
            <input
              ref={inputRef}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search commands..."
              className="w-full rounded-xl border border-white/10 bg-white/[0.03] py-3 pl-10 pr-12 text-sm text-white placeholder:text-white/35 transition-colors focus:border-white/20 focus:bg-white/[0.05] focus:outline-none"
            />
            <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded border border-white/10 bg-white/5 px-1.5 py-0.5 text-[11px] text-white/35">
              /
            </kbd>
          </div>

        </div>

        <div className="mt-3 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="flex w-max items-center gap-1 rounded-2xl border border-white/10 bg-white/[0.02] p-1.5">
            {categories.map((category) => {
              const count =
                category.name === "All"
                  ? commands.length
                  : categoryCommandCounts[category.name] || 0;
              const isActive = activeCategory === category.name;

              return (
                <button
                  key={category.name}
                  onClick={() => setActiveCategory(category.name)}
                  className={cn(
                    "flex shrink-0 items-center gap-2 rounded-xl px-3 py-1.5 text-[13px] transition-colors",
                    isActive
                      ? "bg-white/[0.07] text-white"
                      : "text-white/35 hover:bg-white/[0.03] hover:text-white/70"
                  )}
                >
                  <span className={isActive ? "text-white/70" : "text-white/25"}>
                    {category.icon}
                  </span>
                  {category.name}
                  <span
                    className={cn(
                      "rounded-md px-1 py-0.5 text-[11px] tabular-nums",
                      isActive ? "bg-white/10 text-white/55" : "text-white/25"
                    )}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between text-xs text-white/35">
          <p>Every command, sorted by category.</p>
          <p className="tabular-nums">
            {isLoading ? "Loading…" : `${filteredCommands.length} commands`}
          </p>
        </div>

        {isLoading ? (
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 9 }).map((_, index) => (
              <CommandCard key={`skeleton-${index}`} isLoading />
            ))}
          </div>
        ) : error ? (
          <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.02] p-8 text-center text-sm text-white/40">
            {error}
          </div>
        ) : displayedCommands.length > 0 ? (
          <>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {displayedCommands.map((command) => (
                <CommandCard
                  key={`${command.cog}-${command.name}`}
                  command={command}
                  prefix={prefix}
                />
              ))}
            </div>
            {hasMore && (
              <div ref={observerRef} className="mt-8 flex justify-center">
                <div className="h-4 w-4" />
              </div>
            )}
          </>
        ) : (
          <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.02] p-8 text-center text-sm text-white/40">
            {searchQuery || activeCategory !== "All"
              ? "No commands found matching your search."
              : "No commands available."}
          </div>
        )}
      </div>
    </main>
  );
}
