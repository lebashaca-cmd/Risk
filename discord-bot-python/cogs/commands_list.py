import discord
from discord import app_commands
from discord.ext import commands

CATEGORY_BY_COG = {
    "CommandsList": "Info",
    "Uptime": "Info",
    "Website": "Info",
    "TOS": "Info",
    "Privacy": "Info",
    "BotTime": "Info",
    "Utility": "Utility",
    "UtilityTools": "Utility",
    "UtilityExtra": "Utility",
    "UtilityMore": "Utility",
    "Moderation": "Moderation",
    "ModerationTools": "Moderation",
    "ModerationMore": "Moderation",
    "AutoMod": "Moderation",
    "GiveRole": "Moderation",
    "Fun": "Fun",
    "FunExtra": "Fun",
    "FunMore": "Fun",
    "Economy": "Economy",
    "EconomyExtra": "Economy",
    "EconomyMore": "Economy",
    "Levels": "Levels",
    "Stats": "Levels",
    "Community": "Community",
    "CommunityExtra": "Community",
    "Dashboard": "Info",
    "VIP": "VIP",
    "VIPPlus": "VIP",
    "Staff": "Utility",
    "Streams": "Community",
    "Giveaway": "Community",
    "Tickets": "Tickets",
    "TicketTools": "Tickets",
    "ServerLogs": "Server logs",
    "LogTools": "Server logs",
    "Welcome": "Welcome",
    "AIChat": "AI",
    "Nerve": "Lookups",
    "Sticky": "Community",
    "Rep": "Community",
    "FunPlus": "Fun",
    "CommunityPlus": "Community",
    "UtilityPlus": "Utility",
    "VIPExtra": "VIP", "VIPMore": "VIP", "GamesMore": "Fun", "GifsMore": "Fun", "Music": "Music", "MusicPanel": "Music",
    "AITools": "AI", "DataRequests": "Info", "AIMore": "AI", "FunMore": "Fun", "UtilityMore": "Utility", "CommunityMore": "Community",
}
ORDER = ["Info", "Utility", "Moderation", "Fun", "Music", "Economy", "Levels", "Community", "Tickets", "Server logs", "Welcome", "AI", "Lookups"]
HIDDEN_PREFIX_COMMANDS = {"help"}
EXTRA_SUFFIXES = ("Extra", "More", "Plus", "Tools", "Pro", "Lite")


def category_of(cog_name):
    """A cog's category. A cog that isn't listed (a new FooMore or FooPlus) joins the category of Foo, so extras never get their own heading."""
    name = cog_name or ""
    if name in CATEGORY_BY_COG:
        return CATEGORY_BY_COG[name]
    for suffix in EXTRA_SUFFIXES:
        if name.endswith(suffix) and len(name) > len(suffix):
            base = name[:-len(suffix)]
            return CATEGORY_BY_COG.get(base, base)
    return name or "Info"


def chunk(lines, limit=1000):
    pages, current = [], ""
    for line in lines:
        if current and len(current) + len(line) + 1 > limit:
            pages.append(current)
            current = ""
        current += ("\n" if current else "") + line
    if current:
        pages.append(current)
    return pages


class CategorySelect(discord.ui.Select):
    def __init__(self, cog, categories):
        options = [discord.SelectOption(label="Overview", value="Overview", description="All categories", emoji="📜")]
        options += [discord.SelectOption(label=name, value=name, description=f"{len(items)} commands") for name, items in categories.items()]
        super().__init__(placeholder="Pick a category", options=options[:25])
        self.cog = cog
        self.categories = categories

    async def callback(self, interaction):
        view = self.view
        if interaction.user.id != view.author_id:
            await interaction.response.send_message("Run `!commands` to get your own.", ephemeral=True)
            return
        choice = self.values[0]
        if choice == "Overview":
            view.pages = [self.cog.overview(view.prefix, self.categories)]
        else:
            view.pages = self.cog.category_embeds(view.prefix, choice, self.categories[choice])
        view.index = 0
        view.refresh()
        await interaction.response.edit_message(embed=view.pages[0], view=view)


class CommandsView(discord.ui.View):
    def __init__(self, cog, author_id, prefix, categories):
        super().__init__(timeout=None)
        self.author_id, self.prefix = author_id, prefix
        self.message = None
        self.interaction = None  # set when this panel is a private (only-you-can-see-it) reply
        self.pages = []
        self.index = 0
        self.add_item(CategorySelect(cog, categories))
        self.refresh()

    def refresh(self):
        many = len(self.pages) > 1
        self.previous.disabled = not many or self.index == 0
        self.next.disabled = not many or self.index >= len(self.pages) - 1

    async def interaction_check(self, interaction):
        if interaction.user.id != self.author_id:
            await interaction.response.send_message("Run `!commands` to get your own.", ephemeral=True)
            return False
        return True

    @discord.ui.button(label="Previous", style=discord.ButtonStyle.secondary, row=1)
    async def previous(self, interaction, button):
        self.index = max(0, self.index - 1)
        self.refresh()
        await interaction.response.edit_message(embed=self.pages[self.index], view=self)

    @discord.ui.button(label="Next", style=discord.ButtonStyle.secondary, row=1)
    async def next(self, interaction, button):
        self.index = min(len(self.pages) - 1, self.index + 1)
        self.refresh()
        await interaction.response.edit_message(embed=self.pages[self.index], view=self)

    async def on_timeout(self):
        for child in self.children:
            child.disabled = True
        try:
            if self.interaction is not None:
                await self.interaction.edit_original_response(view=self)
            elif self.message:
                await self.message.edit(view=self)
        except discord.HTTPException:
            pass


class OpenPrivateView(discord.ui.View):
    """One button under the !cmd message. Pressing it opens the command browser privately, then the button message goes away."""

    def __init__(self, cog, author_id, prefix, category):
        super().__init__(timeout=None)
        self.cog, self.author_id, self.prefix, self.category = cog, author_id, prefix, category
        self.message = None

    async def interaction_check(self, interaction):
        if interaction.user.id != self.author_id:
            await interaction.response.send_message(f"Run `{self.prefix}cmd` to get your own.", ephemeral=True)
            return False
        return True

    @discord.ui.button(label="Show my commands", emoji="📜", style=discord.ButtonStyle.primary)
    async def show(self, interaction, button):
        await self.cog.send_private(interaction, self.prefix, self.category)
        self.stop()
        if self.message is not None:
            try:
                await self.message.delete()
            except discord.HTTPException:
                pass

    async def on_timeout(self):
        if self.message is not None:
            try:
                await self.message.delete()
            except discord.HTTPException:
                pass


class CommandsList(commands.Cog):
    def __init__(self, bot):
        self.bot = bot

    def prefixes(self):
        value = self.bot.command_prefix
        if callable(value):
            return ['!', '?', ',']
        return list(value) if isinstance(value, (list, tuple)) else [value]

    def gather(self):
        groups = {}
        for cmd in self.bot.commands:
            if cmd.hidden or cmd.name in HIDDEN_PREFIX_COMMANDS:
                continue
            label = category_of(cmd.cog_name)
            groups.setdefault(label, []).append(cmd)
        ordered = {}
        for name in sorted(groups, key=lambda n: (ORDER.index(n) if n in ORDER else len(ORDER), n)):
            ordered[name] = sorted(groups[name], key=lambda c: c.name)
        return ordered

    def overview(self, prefix, categories):
        total = sum(len(v) for v in categories.values())
        embed = discord.Embed(
            title="Commands",
            description=f"{total} commands. Prefixes: {' '.join(f'`{p}`' for p in self.prefixes())}\nPick a category below.",
            color=discord.Color.light_grey(),
        )
        for name, items in categories.items():
            sample = ", ".join(f"`{c.name}`" for c in items[:6]) + (" ..." if len(items) > 6 else "")
            embed.add_field(name=f"{name} ({len(items)})", value=sample[:1000], inline=False)
        return embed

    def category_embeds(self, prefix, name, items):
        """Splits a category into embeds that each stay well under Discord's 6000 character limit."""
        lines = []
        for cmd in items:
            alias = f" (also {', '.join(f'`{a}`' for a in cmd.aliases)})" if cmd.aliases else ""
            lines.append(f"`{prefix}{cmd.name}`{alias}: {cmd.short_doc or 'No description.'}")
        embeds, fields, size = [], [], 0
        for page in chunk(lines):
            if fields and size + len(page) > 4200:
                embeds.append(fields)
                fields, size = [], 0
            fields.append(page)
            size += len(page)
        embeds.append(fields)
        total = len(embeds)
        result = []
        for number, group in enumerate(embeds, start=1):
            embed = discord.Embed(title=f"{name} commands", color=discord.Color.light_grey())
            for index, page in enumerate(group):
                embed.add_field(name=f"{len(items)} commands" if number == 1 and index == 0 else "\u200b", value=page, inline=False)
            if total > 1:
                embed.set_footer(text=f"Page {number} of {total}")
            result.append(embed)
        return result

    def category_embed(self, prefix, name, items):
        return self.category_embeds(prefix, name, items)[0]

    @commands.command(name="commands", aliases=["cmd", "command", "cmds"])
    async def commands_list(self, ctx, *, category: str = None):
        """Shows the commands in a message only you can see (press the button it posts). Usage: !cmd | !cmd music | !cmd vip"""
        categories = self.gather()
        match = None
        if category:
            match = self.find_category(category, categories)
            if match is None:
                names = ", ".join(f"`{n}`" for n in categories)
                await ctx.reply(f"I don't have a category called `{category.strip()[:30]}`. Categories: {names}.", mention_author=False, allowed_mentions=discord.AllowedMentions.none())
                return
        # A text message can't be private by itself, but pressing a button can open a reply that only the presser sees.
        view = OpenPrivateView(self, ctx.author.id, ctx.prefix or "!", match)
        view.message = await ctx.reply(f"{ctx.author.mention} press the button and your commands show up in a message only you can see.", view=view, mention_author=False, allowed_mentions=discord.AllowedMentions(users=[ctx.author]))

    async def send_private(self, interaction, prefix, category=None):
        """Opens the command browser as a reply only the person who asked can see."""
        categories = self.gather()
        view = CommandsView(self, interaction.user.id, prefix, categories)
        view.pages = self.category_embeds(prefix, category, categories[category]) if category else [self.overview(prefix, categories)]
        view.refresh()
        view.interaction = interaction
        await interaction.response.send_message(embed=view.pages[0], view=view, ephemeral=True)

    async def category_choices(self, interaction: discord.Interaction, current: str):
        names = list(self.gather())
        return [app_commands.Choice(name=n, value=n) for n in names if current.lower() in n.lower()][:25]

    @app_commands.command(name="cmd", description="See every command. Only you can see the answer.")
    @app_commands.describe(category="Jump to one category, like Music or VIP")
    @app_commands.autocomplete(category=category_choices)
    async def slash_cmd(self, interaction: discord.Interaction, category: str = None):
        await self.slash_commands(interaction, category)

    @app_commands.command(name="commands", description="See every command. Only you can see the answer.")
    @app_commands.describe(category="Jump to one category, like Music or VIP")
    @app_commands.autocomplete(category=category_choices)
    async def slash_commands_alias(self, interaction: discord.Interaction, category: str = None):
        await self.slash_commands(interaction, category)

    async def slash_commands(self, interaction, category):
        categories = self.gather()
        match = self.find_category(category, categories) if category else None
        if category and match is None:
            await interaction.response.send_message("I don't have that category. Categories: " + ", ".join(f"`{n}`" for n in categories) + ".", ephemeral=True)
            return
        await self.send_private(interaction, "!", match)

    @staticmethod
    def find_category(text, categories):
        """A category by name: exact, then the start of a name (mod -> Moderation), then any part of one (logs -> Server logs)."""
        wanted = " ".join(text.lower().split())
        names = list(categories)
        for test in (lambda n: n.lower() == wanted, lambda n: n.lower().startswith(wanted), lambda n: wanted in n.lower()):
            found = [n for n in names if test(n)]
            if found:
                return found[0]
        return None

    async def open_commands(self, ctx, category=None):
        categories = self.gather()
        prefix = ctx.prefix or "!"
        view = CommandsView(self, ctx.author.id, prefix, categories)
        view.pages = self.category_embeds(prefix, category, categories[category]) if category else [self.overview(prefix, categories)]
        view.refresh()
        view.message = await ctx.send(embed=view.pages[0], view=view)

    def command_embed(self, prefix, cmd):
        """Details for one command: what it does, how to use it, its other names and subcommands."""
        label = CATEGORY_BY_COG.get(cmd.cog_name or "", cmd.cog_name or "Info")
        text = (cmd.help or "No description.").strip()
        embed = discord.Embed(title=f"{prefix}{cmd.qualified_name}", description=text[:1500], color=discord.Color.light_grey())
        usage = f"{prefix}{cmd.qualified_name} {cmd.signature}".strip()
        embed.add_field(name="Usage", value=f"`{usage}`"[:1000], inline=False)
        if cmd.aliases:
            embed.add_field(name="Also works as", value=", ".join(f"`{prefix}{a}`" for a in cmd.aliases)[:1000], inline=False)
        if isinstance(cmd, commands.Group):
            subs = [c for c in sorted(cmd.commands, key=lambda c: c.name) if not c.hidden]
            if subs:
                lines = "\n".join(f"`{c.name}`: {c.short_doc or 'No description.'}" for c in subs[:15])
                embed.add_field(name=f"Subcommands ({len(subs)})", value=lines[:1000], inline=False)
        embed.set_footer(text=f"Category: {label}. Run {prefix}commands to browse everything.")
        return embed

    @commands.command(name="help")
    async def help_command(self, ctx, *, name: str = None):
        """Browse every command, or look up one. Usage: !help or !help balance"""
        if not name:
            await self.open_commands(ctx)
            return
        cmd = self.bot.get_command(name.strip().lstrip("!?,").lower())
        if cmd is None or cmd.hidden:
            await ctx.reply(f"I don't have a command called `{name.strip()[:40]}`. Run `{ctx.prefix or '!'}help` to browse them all.", mention_author=False, allowed_mentions=discord.AllowedMentions.none())
            return
        await ctx.reply(embed=self.command_embed(ctx.prefix or "!", cmd), mention_author=False)

async def setup(bot):
    bot.help_command = None  # discord.py's plain-text help gives way to the embed one in this cog
    await bot.add_cog(CommandsList(bot))
