"""Makes Risk's buttons a quiet grey instead of Discord's bright blurple and green.

Tickets keep their colors, and red (danger) buttons stay red so a destructive confirm still stands out. Link buttons are
already grey. Call `install()` once, before the cogs are loaded: it wraps `discord.ui.button` (the decorator) and
`discord.ui.Button`, and looks at which module is asking, so a cog only gets grey buttons if it isn't a ticket file."""
import sys

import discord
from discord import ui

KEEP_COLORS_IN = ("ticket",)  # module names that contain one of these keep their button colors
_QUIET = {discord.ButtonStyle.primary, discord.ButtonStyle.success}
_state = {"done": False}


def _keeps(frame_depth):
    try:
        name = sys._getframe(frame_depth).f_globals.get("__name__", "")
    except ValueError:
        return True
    lowered = name.lower()
    # buttons built inside discord.py itself (the decorator creates them) were already decided when it was applied
    return lowered.startswith("discord.") or any(part in lowered for part in KEEP_COLORS_IN)


def _quiet(kwargs, keeps):
    style = kwargs.get("style", discord.ButtonStyle.secondary)
    if not keeps and style in _QUIET:
        kwargs["style"] = discord.ButtonStyle.secondary
    return kwargs


def install():
    if _state["done"]:
        return
    _state["done"] = True

    original_init = ui.Button.__init__

    def init(self, *args, **kwargs):
        if args:  # positional style is rare; leave those alone
            return original_init(self, *args, **kwargs)
        return original_init(self, **_quiet(dict(kwargs), _keeps(2)))

    ui.Button.__init__ = init

    original_button = ui.button

    def button(*args, **kwargs):
        return original_button(*args, **_quiet(dict(kwargs), _keeps(2)))

    ui.button = button
    discord.ui.button = button
