"use client";

import { useState, useEffect, useRef } from "react";
import { MagnifyingGlassIcon } from "@radix-ui/react-icons";
import { Command } from "@/types/commands";
import { categories } from "@/data/categories";

interface CommandSearchProps {
  commands: Command[];
  onSelectCategory: (_category: string) => void;
  onSelectCommand: (_name: string) => void;
}

export function CommandSearch({ commands, onSelectCategory, onSelectCommand }: CommandSearchProps) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const matchedCategories = query.trim()
    ? categories.filter(
        (c) => c.name !== "All" && c.name.toLowerCase().includes(query.toLowerCase())
      )
    : [];

  const matchedCommands = query.trim()
    ? commands
        .filter(
          (cmd) =>
            cmd.name.toLowerCase().includes(query.toLowerCase()) ||
            cmd.description.toLowerCase().includes(query.toLowerCase()) ||
            cmd.aliases?.some((a) => a.toLowerCase().includes(query.toLowerCase()))
        )
        .slice(0, 6)
    : [];

  const hasResults = matchedCategories.length > 0 || matchedCommands.length > 0;

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  return (
    <div ref={containerRef} className="relative">

      <div className="relative">
        <div className="absolute inset-0 backdrop-blur-xl bg-[#0b0a10]/50 rounded-md border border-white/10" />
        <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/50 pointer-events-none z-10" />
        <input
          ref={inputRef}
          placeholder="Search commands..."
          className="relative w-full bg-transparent pl-10 pr-4 py-3 text-sm text-white placeholder:text-white/40 focus:outline-none z-10 rounded-md"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
        />
      </div>


      {open && hasResults && (
        <div className="absolute top-full left-0 right-0 mt-1 z-50 rounded-xl bg-[#111]/90 backdrop-blur-xl border border-white/10 shadow-2xl overflow-hidden">

          {matchedCategories.length > 0 && (
            <div className="px-3 pt-3 pb-1">
              <p className="text-[11px] font-medium text-white/40 uppercase tracking-widest mb-1.5 px-1">
                Categories
              </p>
              {matchedCategories.map((cat) => (
                <button
                  key={cat.name}
                  className="w-full text-left px-3 py-2 rounded-lg text-sm font-semibold text-white hover:bg-white/5 transition-colors"
                  onMouseDown={() => {
                    onSelectCategory(cat.name);
                    setQuery("");
                    setOpen(false);
                  }}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          )}

          {matchedCommands.length > 0 && (
            <div className="px-3 pt-2 pb-3">
              <p className="text-[11px] font-medium text-white/40 uppercase tracking-widest mb-1.5 px-1">
                Commands
              </p>
              {matchedCommands.map((cmd) => (
                <button
                  key={cmd.name}
                  className="w-full text-left px-3 py-2.5 rounded-lg hover:bg-white/5 transition-colors group"
                  onMouseDown={() => {
                    onSelectCommand(cmd.name);
                    setQuery("");
                    setOpen(false);
                  }}
                >
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 text-white/30 shrink-0">
                      <MagnifyingGlassIcon className="w-3.5 h-3.5" />
                    </span>
                    <div>
                      <p className="text-xs text-white/40 mb-0.5">{cmd.cog?.toLowerCase()}</p>
                      <p className="text-sm font-semibold text-white">{cmd.name}</p>
                      <p className="text-xs text-white/50 mt-0.5 line-clamp-1">{cmd.description}</p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
