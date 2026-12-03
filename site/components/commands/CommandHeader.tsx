"use client";

import { CopyIcon, ChevronDownIcon } from "@radix-ui/react-icons";
import { toast } from "sonner";
import { Command } from "@/types/commands";
import { cn } from "@/lib/utils";

interface CommandHeaderProps {
  command: Command;
  isExpanded: boolean;
  hasContent: boolean;
}

export function CommandHeader({
  command,
  isExpanded,
  hasContent,
}: CommandHeaderProps) {
  const formattedName = `,${command.name}`;

  const copyCommand = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const textToCopy = `,${command.name}`;

    try {
      await navigator.clipboard.writeText(textToCopy);
      toast.success("Command copied");
    } catch {
      toast.error("Failed to copy");
    }
  };

  return (
    <div className="flex items-start justify-between gap-2 sm:gap-3">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1 sm:gap-2 flex-wrap">
          <h3 className="text-sm sm:text-base font-medium truncate">
            {formattedName}
          </h3>

          {command.donor && (
            <span className="px-1.5 sm:px-2 py-0.5 rounded-full text-xs font-medium bg-[#c7a9c7]/12 text-[#c7a9c7] border border-[#c7a9c7]/20 shrink-0">
              Donor
            </span>
          )}

          <button
            onClick={copyCommand}
            className="p-1 rounded-md transition-colors duration-150 hover:bg-[#c7a9c7]/10 shrink-0"
            aria-label="Copy command"
          >
            <CopyIcon className="w-3 h-3 text-[#c7a9c7]/60 transition-colors duration-150" />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
        {command.aliases && command.aliases.length > 0 && (
          <div className="hidden sm:flex items-center flex-nowrap gap-1 max-w-44 min-w-0 overflow-hidden">
            {command.aliases.slice(0, 2).map((alias) => (
              <span
                key={alias}
                className="px-1.5 py-0.5 rounded text-xs font-medium bg-[#c7a9c7]/8 text-[#c7a9c7]/80 max-w-20 truncate shrink min-w-0"
              >
                {alias}
              </span>
            ))}
            {command.aliases.length > 2 && (
              <span className="text-xs text-muted-foreground/60 shrink-0">
                +{command.aliases.length - 2}
              </span>
            )}
          </div>
        )}

        {hasContent && (
          <ChevronDownIcon
            className={cn(
              "w-4 h-4 text-[#c7a9c7]/50 transition-transform duration-150 shrink-0",
              isExpanded && "rotate-180"
            )}
          />
        )}
      </div>
    </div>
  );
}
