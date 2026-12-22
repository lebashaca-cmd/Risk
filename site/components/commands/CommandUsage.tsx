import { Command } from "@/types/commands";

interface CommandUsageProps {
  command: Command;
}

export function CommandUsage({ command }: CommandUsageProps) {
  const usageDisplay = command.usage.startsWith(",")
    ? command.usage
    : command.usage.toLowerCase().startsWith(command.name.toLowerCase())
    ? `,${command.usage}`
    : `,${command.name} ${command.usage}`.trim();
  return (
    <div>
      <h4 className="text-xs font-medium text-[#b9a0ff]/80 mb-2">Usage:</h4>
      <div className="p-3 rounded-lg bg-[#b9a0ff]/[0.02] border border-[#b9a0ff]/10">
        <code className="text-sm font-mono text-white/80 break-all">
          {usageDisplay}
        </code>
      </div>
    </div>
  );
}
