"""Gives every command the same clean card look.

Commands keep sending ordinary embeds; this cog quietly turns the simple ones into cards (see utils/ui.py).
Anything that can't be a card (it has files, buttons of its own, or too much text) stays a normal embed, with a
neutral color so it still blends in. If a card is refused, the original embed is sent instead."""
import os

import discord
from discord.ext import commands

from utils import ui

# Commands whose messages other code reads or edits as embeds, or whose embed is the point.
KEEP_EMBED = {"embed", "embededit", "announce", "say", "poll", "embedbuilder"}
SIMPLE_KEYS = {"embed", "embeds", "content", "allowed_mentions", "mention_author", "delete_after", "reference", "silent"}

_original_send = commands.Context.send
_original_reply = commands.Context.reply
_original_edit = discord.Message.edit
STATE = {"on": os.getenv("RISK_CARDS", "1") != "0"}


def _text_card(content):
    """Plain text replies become a card too. Links stay plain text so Discord can still preview them."""
    if not isinstance(content, str) or not content.strip() or len(content) > 1800:
        return None
    if "http://" in content or "https://" in content:
        return None
    return ui.Card().text(content).build()


def _convertible(ctx, kwargs):
    if not (STATE["on"] and ui.HAVE_V2):
        return None
    if getattr(ctx, "interaction", None) is not None:
        return None
    command = getattr(ctx, "command", None)
    names = {command.qualified_name, command.name, *command.aliases} if command else set()
    root = command.root_parent.name if command is not None and command.root_parent is not None else None
    if names & KEEP_EMBED or root in KEEP_EMBED:
        return None
    if set(kwargs) - SIMPLE_KEYS:
        return None
    embed = kwargs.get("embed")
    embeds = kwargs.get("embeds")
    if embed is None and not embeds:
        return _text_card(kwargs.get("content"))
    if embeds:
        if len(embeds) != 1 or embed is not None:
            return None
        embed = embeds[0]
    if embed is None:
        return None
    content = kwargs.get("content")
    return ui.embed_to_view(embed, content)


def _card_kwargs(kwargs, view):
    out = {k: v for k, v in kwargs.items() if k in ("allowed_mentions", "mention_author", "delete_after", "reference", "silent")}
    out["view"] = view
    return out


async def send(self, content=None, **kwargs):
    if content is not None:
        kwargs["content"] = content
    view = None
    try:
        view = _convertible(self, kwargs)
    except Exception as error:
        print(f"[ui_theme] couldn't build a card ({type(error).__name__}: {error})")
    if view is not None:
        try:
            return await _original_send(self, **_card_kwargs(kwargs, view))
        except discord.HTTPException as error:
            print(f"[ui_theme] card refused, sending the embed ({error.status})")
    return await _original_send(self, **_normal(kwargs))


async def reply(self, content=None, **kwargs):
    if content is not None:
        kwargs["content"] = content
    view = None
    try:
        view = _convertible(self, kwargs)
    except Exception as error:
        print(f"[ui_theme] couldn't build a card ({type(error).__name__}: {error})")
    if view is not None:
        try:
            return await _original_reply(self, **_card_kwargs(kwargs, view))
        except discord.HTTPException as error:
            print(f"[ui_theme] card refused, sending the embed ({error.status})")
    return await _original_reply(self, **_normal(kwargs))


def _normal(kwargs):
    """The original arguments, with neutral embed colors so a classic embed has no stray colored edge."""
    if not STATE["on"]:
        return kwargs
    out = dict(kwargs)
    try:
        if out.get("embed") is not None:
            out["embed"] = ui.restyle_embed(out["embed"])
        if out.get("embeds"):
            out["embeds"] = [ui.restyle_embed(e) for e in out["embeds"]]
    except Exception:
        return kwargs
    return out


async def edit(self, **kwargs):
    """Editing a card message (one that is a layout) with an embed: turn the embed into a card too, since cards can't hold embeds."""
    if STATE["on"] and ui.HAVE_V2 and self.flags.components_v2 and "view" not in kwargs and (kwargs.get("embed") or kwargs.get("content")):
        view = ui.embed_to_view(kwargs.get("embed"), kwargs.get("content")) if kwargs.get("embed") else _text_card(kwargs.get("content"))
        if view is not None:
            kwargs = {k: v for k, v in kwargs.items() if k not in ("embed", "embeds", "content")}
            kwargs["view"] = view
    return await _original_edit(self, **kwargs)


class UITheme(commands.Cog):
    """The look of Risk's messages."""

    def __init__(self, bot):
        self.bot = bot

    @commands.command(name="ui")
    @commands.is_owner()
    async def ui_switch(self, ctx, mode: str = None):
        """Owner only: switches message cards on or off. Usage: !ui cards | !ui classic"""
        if mode not in ("cards", "classic"):
            state = "cards" if STATE["on"] and ui.HAVE_V2 else "classic"
            await ctx.reply(f"Messages are using the **{state}** look. Use `{ctx.clean_prefix}ui cards` or `{ctx.clean_prefix}ui classic`.", mention_author=False)
            return
        if mode == "cards" and not ui.HAVE_V2:
            await ctx.reply("This host's discord.py is too old for cards. Run `pip install -U \"discord.py>=2.6\"` and restart.", mention_author=False)
            return
        STATE["on"] = mode == "cards"
        await ctx.reply(f"Switched to the **{mode}** look. This lasts until the bot restarts; set `RISK_CARDS=0` in the environment to keep classic.", mention_author=False)


async def setup(bot):
    commands.Context.send = send
    commands.Context.reply = reply
    discord.Message.edit = edit
    await bot.add_cog(UITheme(bot))


async def teardown(bot):
    commands.Context.send = _original_send
    commands.Context.reply = _original_reply
    discord.Message.edit = _original_edit
