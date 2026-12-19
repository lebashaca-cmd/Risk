"""A picture panel for the music player: what's playing, how far along it is, time left and the queue,
with buttons to control it. Works like the level card and updates itself while it's open."""
import asyncio
import io
import random
import time
from types import SimpleNamespace

import aiohttp
import discord
from discord.ext import commands

from cogs.music import LOOPS, NO_MENTIONS, clock
from utils.levelcard import HAVE_PIL, open_image
from utils.helpers import ModError

try:
    import pomice
except Exception:  # pragma: no cover - depends on the host
    pomice = None

if HAVE_PIL:
    from utils.musiccard import render

REFRESH_SECONDS = 15
PANEL_LIFETIME = None  # no time limit: the panel stays live until the music stops or the message is deleted


def sound_labels(state):
    """Short names for the effects that are on, for the panel's Sound tile."""
    labels = []
    if state.bass:
        labels.append(f"bass {state.bass}%")
    if any(state.eq):
        labels.append("eq")
    if state.speed != 1.0:
        labels.append(f"{state.speed:g}x speed")
    if state.pitch != 1.0:
        labels.append(f"{state.pitch:g}x pitch")
    if state.reverb:
        labels.append("reverb")
    for name, label in (("echo", "echo"), ("rotation", "8D"), ("karaoke", "karaoke"), ("tremolo", "tremolo"), ("vibrato", "vibrato"), ("muffled", "muffled"), ("mono", "mono")):
        if getattr(state, name, False):
            labels.append(label)
    return labels


class PanelView(discord.ui.View):
    def __init__(self, cog, guild_id):
        super().__init__(timeout=PANEL_LIFETIME)
        self.cog, self.guild_id = cog, guild_id
        self.message = None
        self.thumbs = {}  # a song's picture, so a refresh doesn't download it again
        self.started = time.monotonic()
        self.task = None

    def shim(self, interaction):
        """What the music commands expect from a command context, built from a button press."""
        return SimpleNamespace(author=interaction.user, guild=interaction.guild, clean_prefix="!")

    async def interaction_check(self, interaction):
        try:
            self.cog.music().need_player(self.shim(interaction))
        except ModError as error:
            await interaction.response.send_message(str(error), ephemeral=True)
            return False
        return True

    async def on_error(self, interaction, error, item):
        print(f"[music_panel] button failed ({type(error).__name__}: {error})")
        if not interaction.response.is_done():
            await interaction.response.send_message("That didn't work. Try again.", ephemeral=True)

    async def redraw(self, interaction=None):
        guild = self.message.guild if self.message else None
        if guild is None:
            return
        file, embed = await self.cog.picture(guild, self)
        if interaction is not None and not interaction.response.is_done():
            await interaction.response.defer()
        try:
            await self.message.edit(embed=embed, attachments=[file] if file else [], view=self)
        except discord.HTTPException:
            self.stop()

    async def keep_fresh(self):
        """Redraws the panel every few seconds until it times out, is deleted, or the music stops."""
        try:
            while not self.is_finished():
                await asyncio.sleep(REFRESH_SECONDS)
                if self.is_finished() or PANEL_LIFETIME is not None and time.monotonic() - self.started > PANEL_LIFETIME:
                    break
                guild = self.message.guild if self.message else None
                if guild is None or self.cog.music().state(guild.id).current is None and guild.voice_client is None:
                    break
                await self.redraw()
        except Exception as error:
            print(f"[music_panel] refresh stopped ({type(error).__name__})")
        finally:
            await self.finish()

    async def finish(self):
        for child in self.children:
            child.disabled = True
        self.stop()
        if self.message is not None:
            try:
                file, embed = await self.cog.picture(self.message.guild, self)
                await self.message.edit(embed=embed, attachments=[file] if file else [], view=self)
            except discord.HTTPException:
                pass

    async def on_timeout(self):
        await self.finish()

    @discord.ui.button(label="Pause / Resume", emoji="⏯️", style=discord.ButtonStyle.primary, row=0)
    async def pause(self, interaction, button):
        player = self.cog.music().player_of(self.shim(interaction))
        if player is None or not player.is_playing and not player.is_paused:
            await interaction.response.send_message("Nothing is playing.", ephemeral=True)
            return
        await player.set_pause(not player.is_paused)
        await self.redraw(interaction)

    @discord.ui.button(label="Skip", emoji="⏭️", style=discord.ButtonStyle.secondary, row=0)
    async def skip(self, interaction, button):
        music = self.cog.music()
        player = music.player_of(self.shim(interaction))
        state = music.state(interaction.guild.id)
        if player is None or state.current is None:
            await interaction.response.send_message("Nothing is playing.", ephemeral=True)
            return
        skipped = state.current
        if state.loop == "track":
            state.loop = "off"
        if state.loop == "queue":
            state.queue.append(skipped)
        await interaction.response.defer()
        await music.start_next(player)
        await asyncio.sleep(1.5)  # let the next song register before drawing
        await self.redraw()

    @discord.ui.button(label="Loop", emoji="🔁", style=discord.ButtonStyle.secondary, row=0)
    async def loop(self, interaction, button):
        state = self.cog.music().state(interaction.guild.id)
        state.loop = LOOPS[(LOOPS.index(state.loop) + 1) % len(LOOPS)]
        await self.redraw(interaction)

    @discord.ui.button(label="Shuffle", emoji="🔀", style=discord.ButtonStyle.secondary, row=0)
    async def shuffle(self, interaction, button):
        state = self.cog.music().state(interaction.guild.id)
        if len(state.queue) < 2:
            await interaction.response.send_message("There aren't enough songs in the queue to shuffle.", ephemeral=True)
            return
        random.shuffle(state.queue)
        await self.redraw(interaction)

    @discord.ui.button(label="Stop", emoji="⏹️", style=discord.ButtonStyle.danger, row=0)
    async def stop_button(self, interaction, button):
        music = self.cog.music()
        player = music.player_of(self.shim(interaction))
        if player is not None:
            await interaction.response.defer()
            await music.stop_all(interaction.guild, player)
        await self.finish()

    async def change_volume(self, interaction, step):
        music = self.cog.music()
        player = music.player_of(self.shim(interaction))
        state = music.state(interaction.guild.id)
        state.volume = max(1, min(150, state.volume + step))
        if player is not None:
            await player.set_volume(state.volume)
        await self.redraw(interaction)

    @discord.ui.button(label="Volume -", emoji="🔉", style=discord.ButtonStyle.secondary, row=1)
    async def volume_down(self, interaction, button):
        await self.change_volume(interaction, -10)

    @discord.ui.button(label="Volume +", emoji="🔊", style=discord.ButtonStyle.secondary, row=1)
    async def volume_up(self, interaction, button):
        await self.change_volume(interaction, 10)

    @discord.ui.button(label="Refresh", emoji="🔄", style=discord.ButtonStyle.secondary, row=1)
    async def refresh(self, interaction, button):
        await self.redraw(interaction)


class MusicPanel(commands.Cog):
    """A picture panel for the music player."""

    def __init__(self, bot):
        self.bot = bot

    def music(self):
        cog = self.bot.get_cog("Music")
        if cog is None:
            raise ModError("The music player isn't loaded.")
        return cog

    async def fetch_picture(self, url):
        if not url or not HAVE_PIL:
            return None
        try:
            timeout = aiohttp.ClientTimeout(total=6)
            async with aiohttp.ClientSession(timeout=timeout) as session:
                async with session.get(url) as response:
                    if response.status != 200:
                        return None
                    data = await response.read()  # the whole file; content.read(n) can return just the first chunk
                    return open_image(data) if len(data) <= 8_000_000 else None
        except Exception:
            return None

    async def snapshot(self, guild, view):
        music = self.music()
        state = music.state(guild.id)
        player = guild.voice_client if pomice is not None and isinstance(guild.voice_client, pomice.Player) else None
        track = state.current if player is not None else None
        settings = music.settings_for(guild.id)
        thumbnail = None
        if track is not None:
            key = getattr(track, "identifier", None) or track.title
            if key not in view.thumbs:
                view.thumbs.clear()
                view.thumbs[key] = await self.fetch_picture(getattr(track, "thumbnail", None))
            thumbnail = view.thumbs[key]
        queue = [(t.title, 0 if t.is_stream else t.length, getattr(getattr(t, "requester", None), "display_name", None)) for t in state.queue]
        autodj = ""
        if state.autodj:
            autodj = state.vibe[:18] if state.vibe else "On"
        requester = getattr(getattr(track, "requester", None), "display_name", None) if track is not None else None
        return {
            "title": track.title if track is not None else None,
            "author": getattr(track, "author", "") if track is not None else "",
            "length": track.length if track is not None else 0,
            "position": int(player.position) if track is not None else 0,
            "stream": bool(track.is_stream) if track is not None else False,
            "paused": bool(player.is_paused) if player is not None else False,
            "requester": requester,
            "thumbnail": thumbnail,
            "channel": player.channel.name if player is not None else "",
            "guild_name": guild.name,
            "speed": state.speed,
            "loop": state.loop,
            "volume": state.volume if player is not None else settings["volume"],
            "sound": sound_labels(state),
            "autodj": autodj,
            "queue": queue[:8],
            "queue_total": sum(length for _, length, _ in queue),
            "queue_count": len(queue),
        }

    async def picture(self, guild, view):
        """(a File, None) with the drawn panel, or (None, an Embed) when Pillow isn't installed or drawing failed."""
        data = await self.snapshot(guild, view)
        if HAVE_PIL:
            try:
                try:
                    icon = open_image(await guild.icon.replace(size=128, format="png").read()) if guild.icon else None
                except discord.HTTPException:
                    icon = None
                png = await asyncio.to_thread(render, data, icon)
                return discord.File(io.BytesIO(png), filename="music.png"), None
            except Exception as error:
                print(f"[music_panel] couldn't draw the panel ({type(error).__name__}: {error})")
        return None, self.fallback_embed(data)

    def fallback_embed(self, data):
        if data["title"] is None:
            return discord.Embed(title="Music", description="Nothing is playing right now.", color=discord.Color.blurple())
        embed = discord.Embed(title="Paused" if data["paused"] else "Now playing", description=data["title"][:200], color=discord.Color.blurple())
        if not data["stream"] and data["length"]:
            embed.add_field(name="Time", value=f"{clock(data['position'])} / {clock(data['length'])} ({clock(data['length'] - data['position'])} left)", inline=False)
        embed.add_field(name="In the queue", value=f"{data['queue_count']} songs", inline=True)
        embed.add_field(name="Volume", value=f"{data['volume']}%", inline=True)
        if data["queue"]:
            embed.add_field(name="Up next", value="\n".join(f"{i}. {t[:60]}" for i, (t, _, _) in enumerate(data["queue"][:5], start=1)), inline=False)
        return embed

    @commands.command(name="musicpanel", aliases=["panel", "player", "mp"])
    @commands.guild_only()
    @commands.cooldown(1, 5, commands.BucketType.guild)
    async def musicpanel(self, ctx):
        """Shows a music panel: what's playing, how far along it is, time left, the queue and buttons to control it. Updates itself while it's open. Usage: !musicpanel"""
        music = self.music()
        music.ready()
        view = PanelView(self, ctx.guild.id)
        async with ctx.typing():
            file, embed = await self.picture(ctx.guild, view)
        view.message = await ctx.reply(file=file, embed=embed, view=view, mention_author=False, allowed_mentions=NO_MENTIONS) if file else await ctx.reply(embed=embed, view=view, mention_author=False, allowed_mentions=NO_MENTIONS)
        view.task = asyncio.create_task(view.keep_fresh())


async def setup(bot):
    await bot.add_cog(MusicPanel(bot))
