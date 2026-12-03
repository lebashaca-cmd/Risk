"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Command } from "@/types/commands";
import { CommandDetails } from "./CommandDetails";
import { cn } from "@/lib/utils";
import { Lock, Settings, Copy } from "lucide-react";
import { toast } from "sonner";

interface CommandCardProps {
  command?: Command;
  isLoading?: boolean;
  prefix?: string;
}

function humanizePermission(permission: string) {
  return permission.replace(/([a-z])([A-Z])/g, "$1 $2");
}

export function CommandCard({ command, isLoading, prefix = "," }: CommandCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const validParameters =
    command?.parameters?.filter(
      (param) => param.name.toLowerCase() !== "none"
    ) || [];

  const hasExpandableContent = Boolean(
    validParameters.length > 0 ||
      command?.usage ||
      (command?.aliases && command.aliases.length > 2)
  );

  if (isLoading) {
    return (
      <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
        <div className="space-y-3">
          <div className="h-4 w-28 rounded bg-white/10 animate-pulse" />
          <div className="h-3 w-full rounded bg-white/[0.06] animate-pulse" />
          <div className="h-3 w-2/3 rounded bg-white/[0.06] animate-pulse" />
          <div className="h-3 w-24 rounded bg-white/[0.04] animate-pulse" />
        </div>
      </div>
    );
  }

  if (!command) return null;

  const permission = command.permissions?.[0];

  const copyCommand = async (event: React.MouseEvent) => {
    event.stopPropagation();
    try {
      await navigator.clipboard.writeText(`${prefix}${command.name}`);
      toast.success("Command copied");
    } catch {
      toast.error("Failed to copy");
    }
  };

  return (
    <div
      className={cn(
        "group overflow-hidden rounded-xl border border-white/[0.06] bg-white/[0.02] transition-colors duration-150",
        hasExpandableContent && "cursor-pointer hover:border-white/15 hover:bg-white/[0.04]",
        isExpanded && "border-white/15 bg-white/[0.04]"
      )}
      onClick={() => hasExpandableContent && setIsExpanded(!isExpanded)}
    >
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 truncate text-sm">
            <span className="text-white/30">{prefix}</span>
            <span className="ml-0.5 font-medium text-white/85">{command.name}</span>
          </p>
          <button
            onClick={copyCommand}
            aria-label="Copy command"
            className="shrink-0 rounded-md p-1 text-white/20 opacity-0 transition-all duration-150 hover:bg-white/5 hover:text-white/60 group-hover:opacity-100"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
        </div>

        <p className="mt-2.5 line-clamp-2 break-words text-sm leading-relaxed text-white/40">
          {command.description}
        </p>

        <div className="mt-3 flex items-center justify-between gap-2 text-[11px] text-white/30">
          <span className="flex min-w-0 items-center gap-1.5">
            <Settings className="h-3 w-3 shrink-0" />
            <span className="truncate">{command.cog}</span>
          </span>
          {permission && (
            <span className="flex shrink-0 items-center gap-1.5">
              <Lock className="h-3 w-3" />
              <span className="truncate">{humanizePermission(permission)}</span>
            </span>
          )}
        </div>
      </div>

      <AnimatePresence>
        {isExpanded && hasExpandableContent && (
          <motion.div
            initial={{ height: 0 }}
            animate={{ height: "auto" }}
            exit={{ height: 0 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <CommandDetails command={command} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
