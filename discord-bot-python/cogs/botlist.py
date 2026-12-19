"""Posts Risk's command list to Discord Bot List (https://docs.discordbotlist.com/commands-list).

Set DISCORDBOTLIST_TOKEN (the token from your bot's page on discordbotlist.com). The list is sent when the bot
starts and every 12 hours after, so it follows new commands. The owner can push it right away with `!botlist`.
Only public commands are sent: hidden and owner-only commands are left out.
"""
import os
import re

import aiohttp
import discord
from discord.ext import commands, tasks

from cogs.commands_list import HIDDEN_PREFIX_COMMANDS, ORDER, category_of
from utils.helpers import ModError, explain_error

URL = "https://discordbotlist.com/api/v1/bots/{id}/commands"
NAME = re.compile(r"^[a-z0-9_-]{1,32}$")
PRIVATE_COGS = {"SpecialCmd", "OwnerControl", "BotList"}
SAFE_COUNT = 100  # if the site refuses a long list, this many commands are tried instead


def token():
    value = (os.getenv("DISCORDBOTLIST_TOKEN") or os.getenv("DBL_TOKEN") or "").strip()
    return value if len(value) >= 8 else ""


def owner_only_command(cmd):
    return any("is_owner" in getattr(check, "__qualname__", "") or "owner_only" in getattr(check, "__qualname__", "") for check in cmd.checks)


def describe(cmd):
    text = (cmd.help or cmd.brief or cmd.short_doc or "").strip()
    text = re.split(r"\s*Usage:", text, maxsplit=1)[0].strip().replace("\n", " ")
    text = re.sub(r"\s+", " ", text)
    if not text:
        text = f"Risk's {cmd.name} command"
    return text[:97] + "..." if len(text) > 100 else text


class BotList(commands.Cog, name="BotList"):
    """Keeps Risk's page on Discord Bot List up to date."""

    def __init__(self, bot):
        self.bot = bot
        self.last = None

    async def cog_load(self):
        self.refresh.start()

    def cog_unload(self):
        self.refresh.cancel()

    async def cog_command_error(self, ctx, error):
        if not await explain_error(ctx, error):
            raise error

    def collect(self):
        """Public commands in Discord's slash-command shape, grouped by category so a short list keeps the main ones."""
        seen, found = set(), []
        for cmd in self.bot.commands:
            name = cmd.name.lower()
            if cmd.hidden or name in HIDDEN_PREFIX_COMMANDS or cmd.cog_name in PRIVATE_COGS or owner_only_command(cmd) or not NAME.match(name) or name in seen:
                continue
            seen.add(name)
            category = category_of(cmd.cog_name)
            found.append((ORDER.index(category) if category in ORDER else len(ORDER), name, {"name": name, "description": describe(cmd), "type": 1}))
        return [item for _, _, item in sorted(found, key=lambda x: (x[0], x[1]))]

    async def push(self):
        """Sends the list. Returns a one-line result for the owner."""
        key = token()
        if not key:
            return "Set `DISCORDBOTLIST_TOKEN` first (your bot's token from discordbotlist.com), then restart."
        if self.bot.user is None:
            return "The bot isn't ready yet."
        commands_list = self.collect()
        headers = {"Authorization": key if key.lower().startswith("bot ") else f"Bot {key}", "Content-Type": "application/json"}
        url = URL.format(id=self.bot.user.id)
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=20)) as session:
            for attempt, batch in enumerate((commands_list, commands_list[:SAFE_COUNT])):
                if attempt and len(commands_list) <= SAFE_COUNT:
                    break
                try:
                    async with session.post(url, json=batch, headers=headers) as response:
                        status = response.status
                        body = (await response.text())[:150]
                except (aiohttp.ClientError, TimeoutError) as error:
                    return f"Couldn't reach Discord Bot List ({type(error).__name__})."
                if 200 <= status < 300:
                    self.last = len(batch)
                    note = f" (the site refused the full list of {len(commands_list)}, so I sent the first {SAFE_COUNT})" if attempt else ""
                    return f"Sent {len(batch)} commands to Discord Bot List{note}."
                if status in (401, 403):
                    return f"Discord Bot List refused the token ({status}). Check `DISCORDBOTLIST_TOKEN`."
                if status == 404:
                    return "Discord Bot List says this bot isn't listed there (404). Add it on discordbotlist.com first."
                if status not in (400, 413, 422):
                    return f"Discord Bot List answered {status}: {body}"
        return f"Discord Bot List refused the list ({status}): {body}"

    @tasks.loop(hours=12)
    async def refresh(self):
        if not token():
            return
        print(f"[botlist] {await self.push()}")

    @refresh.before_loop
    async def before_refresh(self):
        await self.bot.wait_until_ready()

    @commands.command(name="botlist", hidden=True)
    @commands.is_owner()
    async def botlist(self, ctx):
        """Owner only: sends the command list to Discord Bot List now."""
        await ctx.reply(await self.push(), mention_author=False)


async def setup(bot):
    await bot.add_cog(BotList(bot))
