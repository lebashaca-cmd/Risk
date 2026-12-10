"""Secret owner commands: `scmd` (special commands). Hidden from the command list and silent for everyone but the owner."""
import time

import discord
from discord.ext import commands

from cogs.staff import env_ids
from utils.helpers import ModError, Silent
from utils.ui import Card, deliver


async def owner_only(ctx):
    if ctx.author.id in env_ids("OWNER_IDS") or await ctx.bot.is_owner(ctx.author):
        return True
    raise Silent()  # strangers get no reply at all, so the command isn't discoverable


class SpecialCmd(commands.Cog):
    """Owner-only management commands."""

    def __init__(self, bot):
        self.bot = bot
        self.started = time.time()

    def music(self):
        cog = self.bot.get_cog("Music")
        if cog is None:
            raise ModError("The music cog isn't loaded.")
        return cog

    @commands.group(name="scmd", aliases=["specialcmd"], hidden=True, invoke_without_command=True)
    @commands.check(owner_only)
    async def scmd(self, ctx):
        """Owner only: special management commands."""
        p = ctx.clean_prefix
        card = Card()
        card.head("Special commands", "Only you can run these")
        card.sep()
        card.text(
            f"**{p}scmd lavalink** shows which music server is in use\n"
            f"**{p}scmd lavalink personal** / **public** switches to that one\n"
            f"**{p}scmd lavalink public set <host> <port> <password> [secure]** saves the public server\n"
            f"**{p}scmd status** shows how the bot is doing\n"
            f"**{p}scmd servers** lists the servers it is in\n"
            f"**{p}scmd leave <server id>** leaves a server\n"
            f"**{p}scmd reload <cog>** reloads one cog (like `music`)"
        )
        await deliver(ctx, card, discord.Embed(title="Special commands", description="lavalink, status, servers, leave, reload"), reply=True)

    @scmd.group(name="lavalink", aliases=["node", "ll"], invoke_without_command=True)
    @commands.check(owner_only)
    async def lavalink(self, ctx, which: str = None):
        """Owner only: shows or switches the Lavalink music server (personal or public)."""
        music = self.music()
        if which is not None:
            which = which.lower()
            async with ctx.typing():
                text = await music.switch_node(which)
            await ctx.reply(text, mention_author=False)
            return
        lines = []
        for name in ("personal", "public"):
            details = music.profile(name)
            mark = "  (in use)" if music.active_profile == name else ""
            where = f"{details['host']}:{details['port']}" + (" (secure)" if details["secure"] else "") if details else "not set up"
            lines.append(f"**{name.title()}**{mark}: {where}")
        version = music.node_version
        state = "not connected" if music.node is None else f"connected, Lavalink v{version}" if version else "connected"
        card = Card()
        card.head("Lavalink", f"Currently {state}")
        card.sep()
        card.text("\n".join(lines))
        if version and not version.startswith("4"):
            card.text("This server is older than Lavalink 4. Music still works, but upgrade it (see lavalink/README.md) for YouTube fixes and plugins.")
        card.foot(f"Switch with {ctx.clean_prefix}scmd lavalink personal or public")
        await deliver(ctx, card, discord.Embed(title="Lavalink", description=f"{state}\n" + "\n".join(lines)), reply=True)

    @lavalink.command(name="set")
    @commands.check(owner_only)
    async def lavalink_set(self, ctx, *args):
        """Owner only: saves the public server. Usage: scmd lavalink public set <host> <port> <password> [secure]"""
        # accepts "public set host port password" and just "set host port password"
        args = list(args)
        if args and args[0].lower() == "public":
            args = args[1:]
        try:
            await ctx.message.delete()  # it contains a password
        except discord.HTTPException:
            pass
        if len(args) < 3 or not args[1].isdigit():
            raise ModError("Usage: `scmd lavalink public set <host> <port> <password> [secure true/false]`")
        host, port, password = args[0], int(args[1]), args[2]
        secure = args[3].lower() in ("1", "true", "yes", "secure") if len(args) > 3 else port == 443
        music = self.music()
        music.store.data["public_node"] = {"host": host, "port": port, "password": password, "secure": secure}
        music.store.save()
        await ctx.send(f"Saved the public server (`{host}:{port}`). Switch to it with `{ctx.clean_prefix}scmd lavalink public`.")

    @scmd.command(name="status")
    @commands.check(owner_only)
    async def status(self, ctx):
        """Owner only: how the bot is doing."""
        music = self.music() if self.bot.get_cog("Music") else None
        up = int(time.time() - self.started)
        days, rest = divmod(up, 86400)
        hours, rest = divmod(rest, 3600)
        card = Card()
        card.head(str(self.bot.user), "Status", self.bot.user.display_avatar.replace(size=128).url)
        card.sep()
        card.facts([
            ("Uptime", f"{days}d {hours}h {rest // 60}m"),
            ("Latency", f"{round(self.bot.latency * 1000)}ms"),
            ("Servers", f"{len(self.bot.guilds):,}"),
            ("Cogs", len(self.bot.cogs)),
            ("Commands", len(self.bot.commands)),
            ("Music server", f"{music.active_profile}, {'connected' if music.node is not None else 'not connected'}" if music else None),
            ("Voice connections", len(self.bot.voice_clients)),
        ])
        await deliver(ctx, card, discord.Embed(title="Status", description=f"{len(self.bot.guilds)} servers, {round(self.bot.latency * 1000)}ms"), reply=True)

    @scmd.command(name="servers", aliases=["guilds"])
    @commands.check(owner_only)
    async def servers(self, ctx):
        """Owner only: lists the servers the bot is in."""
        guilds = sorted(self.bot.guilds, key=lambda g: g.member_count or 0, reverse=True)
        lines = [f"**{g.name[:40]}** `{g.id}` · {g.member_count or 0:,}" for g in guilds[:25]]
        if len(guilds) > 25:
            lines.append(f"-# and {len(guilds) - 25} more")
        card = Card()
        card.head(f"{len(guilds)} servers")
        card.sep()
        card.text("\n".join(lines) or "None")
        await deliver(ctx, card, discord.Embed(title=f"{len(guilds)} servers", description="\n".join(lines)[:4000]), reply=True)

    @scmd.command(name="leave")
    @commands.check(owner_only)
    async def leave(self, ctx, guild_id: int):
        """Owner only: makes the bot leave a server."""
        guild = self.bot.get_guild(guild_id)
        if guild is None:
            raise ModError("I'm not in a server with that ID.")
        name = guild.name
        await guild.leave()
        await ctx.reply(f"Left **{name}**.", mention_author=False)

    @scmd.command(name="reload")
    @commands.check(owner_only)
    async def reload(self, ctx, cog: str):
        """Owner only: reloads a cog file."""
        name = cog.lower().removeprefix("cogs.")
        try:
            await self.bot.reload_extension(f"cogs.{name}")
        except commands.ExtensionNotLoaded:
            raise ModError("That cog isn't loaded.")
        except Exception as error:
            raise ModError(f"It didn't reload: {type(error).__name__}: {str(error)[:200]}")
        await ctx.reply(f"Reloaded `{name}`.", mention_author=False)


async def setup(bot):
    await bot.add_cog(SpecialCmd(bot))
