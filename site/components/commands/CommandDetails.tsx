import { Command } from "@/types/commands";
import { CommandUsage } from "./CommandUsage";
import { CommandParameters } from "./CommandParameters";
import { CommandAliases } from "./CommandAliases";

interface CommandDetailsProps {
  command: Command;
}

export function CommandDetails({ command }: CommandDetailsProps) {
  const validParameters =
    command.parameters?.filter(
      (param) => param.name.toLowerCase() !== "none"
    ) || [];

  return (
    <div className="px-3 sm:px-4 pb-4 border-t border-[#b9a0ff]/8 pt-4 space-y-4">
      {command.usage && <CommandUsage command={command} />}

      {validParameters.length > 0 && (
        <CommandParameters
          parameters={command.parameters}
          commandName={command.name}
        />
      )}

      {command.aliases && command.aliases.length > 2 && (
        <CommandAliases aliases={command.aliases} />
      )}
    </div>
  );
}
