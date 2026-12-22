interface CommandAliasesProps {
  aliases: string[];
}

export function CommandAliases({ aliases }: CommandAliasesProps) {
  return (
    <div>
      <h4 className="text-xs font-medium text-[#b9a0ff]/80 mb-2">
        Aliases:
      </h4>
      <div className="flex flex-wrap gap-1.5">
        {aliases.map((alias) => (
          <span
            key={alias}
            className="px-2 py-1 rounded-md text-xs font-medium bg-[#b9a0ff]/8 text-[#b9a0ff] border border-[#b9a0ff]/15 truncate"
          >
            {alias}
          </span>
        ))}
      </div>
    </div>
  );
}
