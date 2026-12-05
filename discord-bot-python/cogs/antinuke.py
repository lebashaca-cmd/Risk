"""Anti-nuke, quarantine and raid mode.

Anti-nuke watches the audit log. If one person (or bot) bans, kicks or deletes too much in a short time, Risk punishes
them and says so in a log channel. The server owner, Risk itself and anyone on the whitelist are never touched.
Risk needs View Audit Log, Manage Roles, Kick Members and Ban Members, and its role must sit above the people it may have to stop."""
import time
from collections import defaultdict, deque
from datetime import timedelta

import discord
from discord.ext import commands

from utils.helpers import NO_MENTIONS, Duration, ModError, human_duration
from utils.store import JsonStore
from utils.ui import Card, deliver

A = discord.AuditLogAction
WATCHED = {
    A.ban: "ban",
    A.kick: "kick",
    A.channel_delete: "channel_delete",
    A.channel_create: "channel_create",
    A.role_delete: "role_delete",
    A.role_create: "role_create",
    A.webhook_create: "webhook",
}
LABELS = {
    "ban": "Bans", "kick": "Kicks", "channel_delete": "Channel deletes", "channel_create": "Channel creates",
    "role_delete": "Role deletes", "role_create": "Role creates", "webhook": "Webhooks created",
}
DEFAULT_LIMITS = {"ban": 3, "kick": 3, "channel_delete": 2, "channel_create": 4, "role_delete": 2, "role_create": 4, "webhook": 3}
DANGEROUS = ("administrator", "manage_guild", "manage_roles", "manage_channels", "ban_members", "kick_members", "manage_webhooks", "mention_everyone")
WINDOW = 60  # seconds in which the actions are counted
PUNISHMENTS = {"strip": "Remove their dangerous roles and time them out for a day", "kick": "Kick them", "ban": "Ban them"}


def default_config():
    return {"enabled": False, "punish": "strip", "limits": dict(DEFAULT_LIMITS), "whitelist": [], "log": None}


class AntiNuke(commands.Cog):
    """Anti-nuke, quarantine and raid mode."""

    def __init__(self, bot):
        self.bot = bot
        self.store = JsonStore("antinuke", {"guilds": {}})
        self.quarantined = JsonStore("quarantine", {"guilds": {}})
        self.raid = JsonStore("raidmode", {"guilds": {}})
        self.counts = defaultdict(deque)
        self.recent_punish = {}

    # ---- config helpers
    def config(self, guild_id, create=False):
        guilds = self.store.data.setdefault("guilds", {})
        key = str(guild_id)
        if key not in guilds:
            if not create:
                return default_config()
            guilds[key] = default_config()
        cfg = guilds[key]
        for k, v in default_config().items():
            cfg.setdefault(k, v)
        for k, v in DEFAULT_LIMITS.items():
            cfg["limits"].setdefault(k, v)
        return cfg

    def trusted(self, guild, user_id, cfg):
        return user_id == guild.owner_id or user_id == self.bot.user.id or user_id in cfg["whitelist"]

    async def owner_only(self, ctx):
        if ctx.author.id != ctx.guild.owner_id and not await self.bot.is_owner(ctx.author):
            raise ModError("Only the server owner can change anti-nuke.")

    # ---- the watcher
    @commands.Cog.listener()
    async def on_audit_log_entry_create(self, entry):
        guild = entry.guild
        cfg = self.config(guild.id)
        if not cfg["enabled"]:
            return
        actor_id = entry.user_id
        if actor_id is None or self.trusted(guild, actor_id, cfg):
            return

        if entry.action == A.bot_add:
            target = entry.target
            await self.punish(guild, actor_id, cfg, f"added the bot {getattr(target, 'name', 'unknown')} without being on the whitelist", extra_bot=getattr(target, "id", None))
            return

        key = WATCHED.get(entry.action)
        if key is None:
            return
        limit = cfg["limits"].get(key, 0)
        if limit <= 0:
            return
        bucket = self.counts[(guild.id, actor_id, key)]
        now = time.monotonic()
        bucket.append(now)
        while bucket and now - bucket[0] > WINDOW:
            bucket.popleft()
        if len(bucket) >= limit:
            bucket.clear()
            await self.punish(guild, actor_id, cfg, f"did {limit} or more of: {LABELS[key].lower()} within {WINDOW} seconds")

    async def punish(self, guild, actor_id, cfg, why, extra_bot=None):
        marker = (guild.id, actor_id)
        if time.monotonic() - self.recent_punish.get(marker, -999) < 30:
            return
        self.recent_punish[marker] = time.monotonic()
        member = guild.get_member(actor_id)
        outcome = []
        reason = f"Anti-nuke: {why}"
        if extra_bot:
            bot_member = guild.get_member(extra_bot)
            if bot_member:
                try:
                    await bot_member.kick(reason=reason)
                    outcome.append("kicked the new bot")
                except discord.HTTPException:
                    outcome.append("could not kick the new bot")
        if member is None:
            outcome.append("could not find the person in the server")
        else:
            mode = cfg["punish"]
            if mode == "ban":
                outcome.append(await self.try_(member.ban(reason=reason, delete_message_days=0), "banned them"))
            elif mode == "kick":
                outcome.append(await self.try_(member.kick(reason=reason), "kicked them"))
            else:
                risky = [r for r in member.roles if r.id != guild.id and not r.managed and any(getattr(r.permissions, p) for p in DANGEROUS)]
                if member.bot:
                    outcome.append(await self.try_(member.kick(reason=reason), "kicked the bot"))
                else:
                    if risky:
                        outcome.append(await self.try_(member.remove_roles(*risky, reason=reason), f"removed {len(risky)} dangerous role(s)"))
                    outcome.append(await self.try_(member.timeout(discord.utils.utcnow() + timedelta(days=1), reason=reason), "timed them out for a day"))
        await self.log(guild, cfg, actor_id, why, outcome)

    @staticmethod
    async def try_(coro, done):
        try:
            await coro
            return done
        except discord.Forbidden:
            return f"could not act ({done}: my role is too low or I lack the permission)"
        except discord.HTTPException as error:
            return f"failed ({error.status})"

    async def log(self, guild, cfg, actor_id, why, outcome):
        card = Card(accent=discord.Colour.red())
        card.head("Anti-nuke stopped someone", f"<@{actor_id}>")
        card.sep()
        card.facts([("Why", f"<@{actor_id}> {why}"), ("What I did", "; ".join(outcome) or "nothing")])
        card.foot("Anti-nuke")
        channel = guild.get_channel(cfg["log"]) if cfg["log"] else None
        targets = [channel] if channel else []
        for target in targets:
            try:
                await target.send(view=card.build(), allowed_mentions=NO_MENTIONS)
                return
            except discord.HTTPException:
                pass
        owner = guild.owner
        if owner:
            try:
                await owner.send(view=card.build())
            except discord.HTTPException:
                pass

    # ---- commands
    @commands.group(name="antinuke", aliases=["an"], invoke_without_command=True)
    @commands.guild_only()
    @commands.has_permissions(administrator=True)
    async def antinuke(self, ctx):
        """Shows the anti-nuke settings. Usage: !antinuke"""
        cfg = self.config(ctx.guild.id)
        card = Card(accent=discord.Colour.green() if cfg["enabled"] else None)
        card.head("Anti-nuke", "On" if cfg["enabled"] else "Off")
        card.sep()
        card.facts([
            ("Punishment", f"`{cfg['punish']}`: {PUNISHMENTS[cfg['punish']]}"),
            ("Log channel", f"<#{cfg['log']}>" if cfg["log"] else "None (the owner gets a DM)"),
            ("Whitelist", " ".join(f"<@{i}>" for i in cfg["whitelist"]) or "Nobody except the owner"),
        ])
        limits = "\n".join(f"{LABELS[k]}: **{v}** in {WINDOW}s" if v else f"{LABELS[k]}: off" for k, v in cfg["limits"].items())
        card.sep()
        card.text(f"**Limits**\n{limits}\nNew bots added by anyone not on the whitelist are always removed.")
        card.foot(f"{ctx.clean_prefix}antinuke on | off | punish | limit | whitelist | logs | reset")
        await deliver(ctx, card, discord.Embed(title="Anti-nuke", description="On" if cfg["enabled"] else "Off"), reply=True)

    @antinuke.command(name="on", aliases=["enable"])
    async def an_on(self, ctx):
        """Turns anti-nuke on."""
        await self.owner_only(ctx)
        me = ctx.guild.me
        missing = [n for n in ("view_audit_log", "manage_roles", "kick_members", "ban_members") if not getattr(me.guild_permissions, n)]
        cfg = self.config(ctx.guild.id, create=True)
        cfg["enabled"] = True
        self.store.save()
        note = f" I'm missing: {', '.join(m.replace('_', ' ').title() for m in missing)}." if missing else ""
        await ctx.reply(f"Anti-nuke is **on**.{note} Keep my role above anyone I might have to stop.", mention_author=False)

    @antinuke.command(name="off", aliases=["disable"])
    async def an_off(self, ctx):
        """Turns anti-nuke off."""
        await self.owner_only(ctx)
        cfg = self.config(ctx.guild.id, create=True)
        cfg["enabled"] = False
        self.store.save()
        await ctx.reply("Anti-nuke is **off**.", mention_author=False)

    @antinuke.command(name="punish", aliases=["punishment"])
    async def an_punish(self, ctx, mode: str):
        """Chooses the punishment: strip, kick or ban. Usage: !antinuke punish ban"""
        await self.owner_only(ctx)
        mode = mode.lower()
        if mode not in PUNISHMENTS:
            raise ModError("Choose `strip`, `kick` or `ban`.")
        cfg = self.config(ctx.guild.id, create=True)
        cfg["punish"] = mode
        self.store.save()
        await ctx.reply(f"Anyone who trips anti-nuke will now be punished like this: **{PUNISHMENTS[mode].lower()}**.", mention_author=False)

    @antinuke.command(name="limit")
    async def an_limit(self, ctx, action: str, amount: int):
        """Sets how many of an action is too many per minute (0 turns that check off). Usage: !antinuke limit ban 3"""
        await self.owner_only(ctx)
        action = action.lower().replace("-", "_")
        aliases = {"bans": "ban", "kicks": "kick", "channels": "channel_delete", "roles": "role_delete", "webhooks": "webhook"}
        action = aliases.get(action, action)
        if action not in DEFAULT_LIMITS:
            raise ModError("Actions: " + ", ".join(f"`{k}`" for k in DEFAULT_LIMITS))
        if not 0 <= amount <= 50:
            raise ModError("Use a number from 0 to 50.")
        cfg = self.config(ctx.guild.id, create=True)
        cfg["limits"][action] = amount
        self.store.save()
        await ctx.reply(f"{LABELS[action]}: " + (f"**{amount}** in {WINDOW} seconds is now too many." if amount else "check turned off."), mention_author=False)

    @antinuke.group(name="whitelist", aliases=["wl", "trust"], invoke_without_command=True)
    async def an_whitelist(self, ctx):
        """Shows the people anti-nuke never touches."""
        cfg = self.config(ctx.guild.id)
        text = " ".join(f"<@{i}>" for i in cfg["whitelist"]) or "Nobody yet. The server owner is always safe."
        await ctx.reply(f"**Whitelist**\n{text}", mention_author=False, allowed_mentions=NO_MENTIONS)

    @an_whitelist.command(name="add")
    async def wl_add(self, ctx, user: discord.User):
        """Adds someone (or a bot) to the whitelist. Usage: !antinuke whitelist add @user"""
        await self.owner_only(ctx)
        cfg = self.config(ctx.guild.id, create=True)
        if user.id not in cfg["whitelist"]:
            cfg["whitelist"].append(user.id)
            self.store.save()
        await ctx.reply(f"{user.mention} is now trusted by anti-nuke.", mention_author=False, allowed_mentions=NO_MENTIONS)

    @an_whitelist.command(name="remove", aliases=["del"])
    async def wl_remove(self, ctx, user: discord.User):
        """Removes someone from the whitelist."""
        await self.owner_only(ctx)
        cfg = self.config(ctx.guild.id, create=True)
        if user.id in cfg["whitelist"]:
            cfg["whitelist"].remove(user.id)
            self.store.save()
        await ctx.reply(f"{user.mention} is no longer on the whitelist.", mention_author=False, allowed_mentions=NO_MENTIONS)

    @antinuke.command(name="logs", aliases=["log"])
    async def an_logs(self, ctx, channel: discord.TextChannel = None):
        """Sets where anti-nuke reports go (leave empty to use owner DMs). Usage: !antinuke logs #security"""
        await self.owner_only(ctx)
        cfg = self.config(ctx.guild.id, create=True)
        cfg["log"] = channel.id if channel else None
        self.store.save()
        await ctx.reply(f"Reports go to {channel.mention}." if channel else "Reports go to the owner's DMs.", mention_author=False)

    @antinuke.command(name="reset")
    async def an_reset(self, ctx):
        """Puts every anti-nuke setting back to the default (turned off)."""
        await self.owner_only(ctx)
        self.store.data.setdefault("guilds", {})[str(ctx.guild.id)] = default_config()
        self.store.save()
        await ctx.reply("Anti-nuke is back to its defaults, and off.", mention_author=False)

    # ---- quarantine
    def check_target(self, ctx, member):
        if member.id == ctx.author.id or member.id == ctx.guild.owner_id or member.id == self.bot.user.id:
            raise ModError("I can't do that to this person.")
        if ctx.author.id != ctx.guild.owner_id and member.top_role >= ctx.author.top_role:
            raise ModError("That person's role is as high as yours or higher.")
        if member.top_role >= ctx.guild.me.top_role:
            raise ModError("That person's role is higher than mine.")

    async def quarantine_role(self, guild):
        role = discord.utils.get(guild.roles, name="Quarantined")
        if role:
            return role
        role = await guild.create_role(name="Quarantined", colour=discord.Colour.dark_grey(), permissions=discord.Permissions.none(), reason="Quarantine role")
        deny = discord.PermissionOverwrite(send_messages=False, send_messages_in_threads=False, create_public_threads=False, create_private_threads=False, add_reactions=False, speak=False, connect=False)
        for channel in guild.channels:
            try:
                await channel.set_permissions(role, overwrite=deny, reason="Quarantine role")
            except discord.HTTPException:
                continue
        return role

    @commands.command(name="quarantine", aliases=["isolate"])
    @commands.guild_only()
    @commands.has_permissions(manage_roles=True, moderate_members=True)
    @commands.bot_has_permissions(manage_roles=True)
    async def quarantine(self, ctx, member: discord.Member, *, reason: str = "No reason given"):
        """Takes away all of someone's roles and puts them in a no-talking role. Usage: !quarantine @user reason"""
        self.check_target(ctx, member)
        saved = self.quarantined.data.setdefault("guilds", {}).setdefault(str(ctx.guild.id), {})
        if str(member.id) in saved:
            raise ModError("That person is already quarantined.")
        async with ctx.typing():
            role = await self.quarantine_role(ctx.guild)
            keep = [r.id for r in member.roles if r.id != ctx.guild.id and not r.managed and r.id != role.id and r < ctx.guild.me.top_role]
            saved[str(member.id)] = keep
            self.quarantined.save()
            await member.remove_roles(*[ctx.guild.get_role(i) for i in keep if ctx.guild.get_role(i)], reason=f"Quarantine by {ctx.author}: {reason}")
            await member.add_roles(role, reason=f"Quarantine by {ctx.author}: {reason}")
        await ctx.reply(f"{member.mention} is quarantined ({len(keep)} role(s) saved). Undo with `{ctx.clean_prefix}unquarantine @user`.", mention_author=False, allowed_mentions=NO_MENTIONS)

    @commands.command(name="unquarantine", aliases=["unisolate"])
    @commands.guild_only()
    @commands.has_permissions(manage_roles=True, moderate_members=True)
    @commands.bot_has_permissions(manage_roles=True)
    async def unquarantine(self, ctx, member: discord.Member):
        """Gives a quarantined person their roles back. Usage: !unquarantine @user"""
        saved = self.quarantined.data.setdefault("guilds", {}).setdefault(str(ctx.guild.id), {})
        keep = saved.pop(str(member.id), None)
        if keep is None:
            raise ModError("That person isn't quarantined.")
        self.quarantined.save()
        role = discord.utils.get(ctx.guild.roles, name="Quarantined")
        if role and role in member.roles:
            await member.remove_roles(role, reason=f"Released by {ctx.author}")
        roles = [r for r in (ctx.guild.get_role(i) for i in keep) if r and r < ctx.guild.me.top_role]
        if roles:
            await member.add_roles(*roles, reason=f"Released by {ctx.author}")
        await ctx.reply(f"{member.mention} is free again, with {len(roles)} role(s) back.", mention_author=False, allowed_mentions=NO_MENTIONS)

    # ---- raid mode
    @commands.group(name="raidmode", aliases=["raid"], invoke_without_command=True)
    @commands.guild_only()
    @commands.has_permissions(manage_guild=True)
    async def raidmode(self, ctx):
        """Shows whether raid mode is on. Usage: !raidmode"""
        info = self.raid.data.setdefault("guilds", {}).get(str(ctx.guild.id))
        if info and info.get("until", 0) > time.time():
            left = human_duration(int(info["until"] - time.time()))
            await ctx.reply(f"Raid mode is **on** for another {left}. New members are **{info['action']}ed** as they join.", mention_author=False)
        else:
            await ctx.reply(f"Raid mode is **off**. Turn it on with `{ctx.clean_prefix}raidmode on 30m kick`.", mention_author=False)

    @raidmode.command(name="on", aliases=["enable"])
    @commands.bot_has_permissions(kick_members=True)
    async def raid_on(self, ctx, duration: Duration = None, action: str = "kick"):
        """Turns raid mode on for a while: everyone who joins is kicked, timed out or banned. Usage: !raidmode on 30m kick"""
        action = action.lower()
        if action not in ("kick", "ban", "timeout"):
            raise ModError("The action can be `kick`, `ban` or `timeout`.")
        duration = duration or timedelta(minutes=30)
        if duration > timedelta(hours=24):
            raise ModError("Raid mode can last up to 24 hours.")
        self.raid.data.setdefault("guilds", {})[str(ctx.guild.id)] = {"until": time.time() + duration.total_seconds(), "action": action}
        self.raid.save()
        verb = {"kick": "kicked", "ban": "banned", "timeout": "timed out for an hour"}[action]
        await ctx.reply(f"Raid mode is **on** for {human_duration(duration)}. Everyone who joins will be {verb}. Stop it early with `{ctx.clean_prefix}raidmode off`.", mention_author=False)

    @raidmode.command(name="off", aliases=["disable"])
    async def raid_off(self, ctx):
        """Turns raid mode off."""
        self.raid.data.setdefault("guilds", {}).pop(str(ctx.guild.id), None)
        self.raid.save()
        await ctx.reply("Raid mode is **off**.", mention_author=False)

    @commands.Cog.listener()
    async def on_member_join(self, member):
        info = self.raid.data.get("guilds", {}).get(str(member.guild.id))
        if not info:
            return
        if info.get("until", 0) <= time.time():
            self.raid.data["guilds"].pop(str(member.guild.id), None)
            self.raid.save()
            return
        if member.bot:
            return
        action = info.get("action", "kick")
        reason = "Raid mode"
        try:
            if action != "ban":
                try:
                    await member.send(f"**{member.guild.name}** is under a raid right now and isn't accepting new members for a bit. Try again later.")
                except discord.HTTPException:
                    pass
            if action == "ban":
                await member.ban(reason=reason, delete_message_days=0)
            elif action == "timeout":
                        await member.timeout(discord.utils.utcnow() + timedelta(hours=1), reason=reason)
            else:
                await member.kick(reason=reason)
        except discord.HTTPException:
            pass


async def setup(bot):
    await bot.add_cog(AntiNuke(bot))
