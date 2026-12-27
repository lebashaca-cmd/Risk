"""Music from voice channels, through a Lavalink server with the Pomice library.

`!play <song or link>` joins your voice channel and plays it. YouTube, YouTube Music, SoundCloud, Spotify and Apple Music
links all work (Spotify needs SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET on the bot). Risk keeps the queue itself, so
loop, shuffle, remove and skip work the same for every source.

The bot owner needs a Lavalink server and these settings in the environment (.env):
    LAVALINK_HOST, LAVALINK_PORT (default 2333), LAVALINK_PASSWORD, LAVALINK_SECURE=true if it uses https/wss.
Without them the commands explain that music isn't set up instead of failing.
"""
import asyncio
import os
import random
import re
import time

import aiohttp
import discord
from discord.ext import commands

from utils.helpers import ModError, NO_MENTIONS, explain_error
from utils.store import JsonStore

try:
    import pomice
    HAVE_POMICE = True
except ImportError:  # the bot still starts without it
    pomice = None
    HAVE_POMICE = False


def _ignore_unknown_events():
    """Lavalink v4 plugins (SponsorBlock etc.) send events pomice has no class for,
    like SegmentsLoaded. Pomice crashes on them, so skip any event it can't handle."""
    if pomice is None:
        return
    from pomice import events as pomice_events
    from pomice.player import Player
    if getattr(Player._dispatch_event, "_risk_safe", False):
        return
    original = Player._dispatch_event

    async def safe(self, data):
        if not hasattr(pomice_events, str(data.get("type", ""))):
            return
        return await original(self, data)

    safe._risk_safe = True
    Player._dispatch_event = safe


_ignore_unknown_events()

MAX_QUEUE = 100
MAX_PLAYLIST = 50
IDLE_LEAVE = 180  # seconds with nothing playing before Risk leaves
LOOPS = ("off", "track", "queue")
BASS_PRESETS = {"off": 0, "low": 25, "medium": 50, "high": 75, "extreme": 100}
BASS_SHAPE = (1.0, 0.8, 0.55, 0.25, 0.1)  # how much of the boost each of the lowest five equalizer bands gets
BANDS = ("25", "40", "63", "100", "160", "250", "400", "630", "1k", "1.6k", "2.5k", "4k", "6.3k", "10k", "16k")  # Hz, Lavalink's 15 bands
EQ_MIN, EQ_MAX = -0.25, 1.0  # Lavalink's gain limits (-0.25 is silent, 0 is unchanged)
FLAT = [0.0] * 15
PRESETS = {
    "flat": FLAT,
    "bass boost": [0.3, 0.28, 0.24, 0.18, 0.1, 0.04, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    "treble boost": [0, 0, 0, 0, 0, 0, 0, 0.02, 0.05, 0.1, 0.15, 0.2, 0.25, 0.28, 0.3],
    "vocal": [-0.15, -0.12, -0.1, -0.05, 0, 0.05, 0.1, 0.15, 0.18, 0.18, 0.15, 0.08, 0, -0.05, -0.1],
    "rock": [0.2, 0.18, 0.12, 0.05, -0.05, -0.1, -0.05, 0.05, 0.12, 0.16, 0.18, 0.2, 0.2, 0.18, 0.15],
    "pop": [-0.05, 0.05, 0.12, 0.15, 0.15, 0.1, 0, -0.05, -0.05, 0, 0.08, 0.1, 0.12, 0.12, 0.1],
    "electronic": [0.25, 0.22, 0.12, 0, -0.08, -0.1, 0, 0.06, 0.1, 0.12, 0.1, 0.12, 0.18, 0.22, 0.2],
    "classical": [0, 0, 0, 0, 0, 0, 0, 0, -0.02, -0.05, -0.08, -0.1, -0.12, -0.15, -0.18],
    "acoustic": [0.12, 0.12, 0.1, 0.05, 0.1, 0.08, 0.05, 0.02, 0.05, 0.1, 0.12, 0.12, 0.1, 0.08, 0.05],
    "dance": [0.28, 0.24, 0.16, 0.05, 0, -0.05, -0.05, 0, 0.06, 0.1, 0.14, 0.16, 0.12, 0.08, 0.05],
    "hip hop": [0.3, 0.26, 0.18, 0.1, 0.12, 0.04, -0.04, 0, 0.04, 0.05, 0.06, 0.08, 0.1, 0.1, 0.08],
    "jazz": [0.1, 0.08, 0.05, 0.1, -0.06, -0.06, 0, 0.05, 0.1, 0.12, 0.12, 0.12, 0.1, 0.1, 0.1],
    "metal": [0.25, 0.22, 0.15, 0.05, -0.05, -0.1, -0.1, 0, 0.1, 0.18, 0.22, 0.25, 0.25, 0.2, 0.15],
    "piano": [-0.2, -0.18, -0.12, 0, 0.1, 0.12, 0.05, -0.1, -0.08, 0.05, 0.08, 0.2, 0.12, 0.05, 0],
    "soft": [-0.1, -0.08, -0.05, 0, 0.02, 0.04, 0.04, 0.02, 0, -0.04, -0.08, -0.12, -0.16, -0.2, -0.22],
    "spoken word": [-0.25, -0.25, -0.2, -0.1, 0, 0.1, 0.15, 0.2, 0.22, 0.2, 0.15, 0.08, 0, -0.1, -0.2],
    "loudness": [0.25, 0.2, 0.14, 0.05, 0, -0.04, -0.04, 0, 0, 0.04, 0.1, 0.16, 0.2, 0.22, 0.2],
}
MAX_SEARCH_LENGTH = 20 * 60 * 1000  # a name search prefers songs shorter than this (milliseconds)
TOGGLES = ("rotation", "karaoke", "tremolo", "vibrato", "muffled", "mono", "echo")  # effects that are simply on or off
DEFAULTS = {"volume": 60, "bass": 0, "announce": True, "status": True, "stay": False, "dj": None, "eq": FLAT, "speed": 1.0, "pitch": 1.0,
            "rotation": False, "karaoke": False, "tremolo": False, "vibrato": False, "muffled": False, "mono": False, "echo": False,
            "reverb": 0, "autodj": False, "vibe": ""}
# Sound modes: each one sets the whole sound (anything not listed goes back to normal).
MODES = {
    "normal": {},
    "nightcore": {"speed": 1.2, "pitch": 1.2},
    "vaporwave": {"speed": 0.8, "pitch": 0.8, "muffled": True},
    "slowed": {"speed": 0.85, "pitch": 0.85, "bass": 20},
    "daycore": {"speed": 0.8},
    "chipmunk": {"pitch": 1.6},
    "deep": {"pitch": 0.7},
    "lofi": {"speed": 0.92, "pitch": 0.96, "muffled": True, "bass": 25},
    "underwater": {"muffled": True, "vibrato": True, "pitch": 0.95},
    "telephone": {"mono": True, "eq": "vocal", "muffled": True},
    "radio": {"mono": True, "eq": "vocal"},
    "club": {"eq": "electronic", "bass": 60},
    "party": {"eq": "bass boost", "bass": 70, "tremolo": True},
    "concert": {"eq": "rock", "rotation": True},
    "8d": {"rotation": True},
    "karaoke": {"karaoke": True},
    "wobble": {"tremolo": True, "vibrato": True},
    "bassboosted": {"eq": "bass boost", "bass": 90},
    "cave": {"reverb": 90, "muffled": True, "pitch": 0.95},
    "stadium": {"reverb": 70, "eq": "loudness"},
    "bathroom": {"reverb": 55, "eq": "vocal"},
    "dreamy": {"reverb": 60, "speed": 0.95, "vibrato": True},
    "nightdrive": {"reverb": 45, "speed": 0.88, "pitch": 0.9, "bass": 45},
    "gym": {"eq": "electronic", "bass": 80, "speed": 1.05},
    "study": {"eq": "soft", "speed": 0.95, "muffled": True},
    "sleep": {"eq": "classical", "speed": 0.85, "muffled": True, "reverb": 30},
    "anime": {"speed": 1.15, "pitch": 1.15, "eq": "treble boost"},
    "cinema": {"eq": "bass boost", "reverb": 40, "bass": 35},
    "acoustic": {"eq": "acoustic", "reverb": 25},
    "robot": {"vibrato": True, "tremolo": True, "mono": True, "pitch": 0.85},
    "echo chamber": {"echo": True},
    "spaced out": {"reverb": 80, "vibrato": True, "pitch": 0.9, "speed": 0.9},
}
MAX_HISTORY = 25
MAX_CUSTOM_PRESETS = 15
DJ_MIN, DJ_MAX = 60_000, 10 * 60_000  # the bot's own picks stay between a minute and ten minutes long



def clean_eq(values):
    """15 gains clamped to Lavalink's range, or None if the list isn't usable."""
    if not isinstance(values, (list, tuple)) or len(values) != 15:
        return None
    out = []
    for v in values:
        if isinstance(v, bool) or not isinstance(v, (int, float)) or v != v:
            return None
        out.append(round(min(EQ_MAX, max(EQ_MIN, float(v))), 3))
    return out


def final_levels(eq, bass):
    """The EQ curve plus the bass boost, as (band, gain) pairs."""
    return [(i, round(min(EQ_MAX, max(EQ_MIN, g + (BASS_SHAPE[i] * bass / 100 if i < len(BASS_SHAPE) else 0))), 3)) for i, g in enumerate(eq)]
URL = re.compile(r"https?://\S+")


def clock(ms):
    seconds = int(ms // 1000)
    hours, rest = divmod(seconds, 3600)
    minutes, secs = divmod(rest, 60)
    return f"{hours}:{minutes:02d}:{secs:02d}" if hours else f"{minutes}:{secs:02d}"


def clean_fx(raw):
    """A whole sound (equalizer, bass, speed, pitch, reverb and the on/off effects) from untrusted data, or None if it isn't one."""
    if not isinstance(raw, dict):
        return None
    eq = clean_eq(raw.get("eq"))
    if eq is None:
        return None
    try:
        bass, reverb = int(raw.get("bass", 0)), int(raw.get("reverb", 0))
        speed, pitch = round(float(raw.get("speed", 1)), 2), round(float(raw.get("pitch", 1)), 2)
    except (TypeError, ValueError):
        return None
    if not (0 <= bass <= 100 and 0 <= reverb <= 100 and 0.5 <= speed <= 2 and 0.5 <= pitch <= 2):
        return None
    fx = {"eq": eq, "bass": bass, "reverb": reverb, "speed": speed, "pitch": pitch}
    for name in TOGGLES:
        value = raw.get(name, False)
        if not isinstance(value, bool):
            return None
        fx[name] = value
    return fx


if HAVE_POMICE:
    class PluginFilter(pomice.Filter):
        """A filter that comes from a Lavalink plugin (like LavaDSPX's echo) instead of Lavalink itself."""

        def __init__(self, *, tag, name, settings):
            super().__init__(tag=tag)
            self.payload = {"pluginFilters": {name: settings}}


class GuildMusic:
    """What Risk remembers about music in one server."""

    def __init__(self, volume=60, bass=0, saved=None):
        saved = saved or DEFAULTS
        self.bass = bass  # 0 to 100 percent
        self.retried = None  # the track already retried after an error
        self.status_channel = None  # the voice channel whose status Risk set, so it can clear it
        self.status_text = None
        self.eq = list(saved.get("eq") or FLAT)
        self.speed = saved.get("speed", 1.0)
        self.pitch = saved.get("pitch", 1.0)
        self.rotation = bool(saved.get("rotation"))
        self.karaoke = bool(saved.get("karaoke"))
        self.tremolo = bool(saved.get("tremolo"))
        self.vibrato = bool(saved.get("vibrato"))
        self.muffled = bool(saved.get("muffled"))
        self.mono = bool(saved.get("mono"))
        self.echo = bool(saved.get("echo"))
        self.reverb = int(saved.get("reverb") or 0)
        self.autodj = bool(saved.get("autodj"))
        self.vibe = str(saved.get("vibe") or "")
        self.dj_misses = 0  # picks in a row that found nothing
        self.history = []  # songs that already played, newest last
        self.queue = []  # tracks waiting, in order
        self.current = None
        self.loop = "off"
        self.channel_id = None  # where "now playing" messages go
        self.idle_task = None
        self.volume = volume


class Music(commands.Cog, name="Music"):
    """Play music in a voice channel: play, queue, skip, loop, volume and more."""

    def __init__(self, bot):
        self.bot = bot
        self.store = JsonStore("music")
        self.store.data.setdefault("settings", {})
        self.store.data.setdefault("presets", {})
        self.guilds = {}
        self.node_task = None
        self.node = None
        self.problem = None  # why music isn't available, shown to people

    # ------------------------------------------------------------------ setup
    async def cog_load(self):
        self.node_task = asyncio.create_task(self.connect_node())

    def cog_unload(self):
        if self.node_task:
            self.node_task.cancel()
        for state in self.guilds.values():
            if state.idle_task:
                state.idle_task.cancel()

    # Two Lavalink servers can be configured: "personal" (the LAVALINK_* settings) and "public" (set with ,scmd lavalink public ...).
    def profile(self, name):
        """The connection details for a server profile, or None if it isn't set up."""
        if name == "public":
            saved = self.store.data.get("public_node") or {}
            host = os.getenv("LAVALINK_PUBLIC_HOST", "").strip() or saved.get("host", "")
            password = os.getenv("LAVALINK_PUBLIC_PASSWORD", "") or saved.get("password", "")
            port = os.getenv("LAVALINK_PUBLIC_PORT") or saved.get("port") or 443
            secure = os.getenv("LAVALINK_PUBLIC_SECURE", "").lower() in ("1", "true", "yes") if os.getenv("LAVALINK_PUBLIC_HOST") else bool(saved.get("secure", True))
        else:
            host, password = os.getenv("LAVALINK_HOST", "").strip(), os.getenv("LAVALINK_PASSWORD", "")
            port = os.getenv("LAVALINK_PORT", "2333") or 2333
            secure = os.getenv("LAVALINK_SECURE", "").lower() in ("1", "true", "yes")
        if not host or not password:
            return None
        return {"host": host, "password": password, "port": int(port), "secure": secure}

    @property
    def node_version(self):
        """The connected Lavalink's version like "4.0.8", or None if unknown. Risk is built for Lavalink 4."""
        v = getattr(self.node, "_version", None)
        major = getattr(v, "major", 0)
        return f"{major}.{v.minor}.{v.fix}" if major else None

    @property
    def active_profile(self):
        return self.store.data.get("node_profile", "personal")

    async def connect_node(self):
        if not HAVE_POMICE:
            self.problem = "Music needs the `pomice` package. The bot owner can install it with `pip install pomice`."
            return
        name = self.active_profile
        details = self.profile(name)
        if details is None:
            self.problem = "Music isn't set up on this bot yet. The owner needs a Lavalink server and the `LAVALINK_HOST` and `LAVALINK_PASSWORD` settings."
            return
        await self.bot.wait_until_ready()
        delay = 5
        while True:
            try:
                self.node = await pomice.NodePool.create_node(
                    bot=self.bot, host=details["host"], port=details["port"], password=details["password"], identifier=f"risk-{name}",
                    secure=details["secure"],
                    spotify_client_id=os.getenv("SPOTIFY_CLIENT_ID") or None, spotify_client_secret=os.getenv("SPOTIFY_CLIENT_SECRET") or None,
                )
                self.problem = None
                version = self.node_version
                print(f"[music] connected to the {name} Lavalink" + (f" (v{version})" if version else ""))
                if version and not version.startswith("4"):
                    print("[music] WARNING: this Lavalink is older than v4. Risk works best on Lavalink 4: see lavalink/README.md")
                return
            except pomice.NodeCreationError:
                # The connection already exists: from an earlier attempt, or from before this cog was reloaded. Use it.
                self.node = pomice.NodePool._nodes.get(f"risk-{name}") or next(iter(pomice.NodePool._nodes.values()), None)
                self.problem = None if self.node else "I can't reach the music server right now. Try again in a minute."
                return
            except asyncio.CancelledError:
                raise
            except Exception as error:
                self.problem = "I can't reach the music server right now. Try again in a minute."
                print(f"[music] Lavalink connection failed ({type(error).__name__}), retrying in {delay}s")
                await asyncio.sleep(delay)
                delay = min(delay * 2, 120)

    async def switch_node(self, name):
        """Moves the bot to the other Lavalink server. Stops all music first. Returns text for the owner, raises ModError on a problem."""
        if name not in ("personal", "public"):
            raise ModError("Pick `personal` or `public`.")
        details = self.profile(name)
        if details is None:
            raise ModError(f"The **{name}** Lavalink isn't set up yet." + (" Use `scmd lavalink public set <host> <port> <password> [secure]`." if name == "public" else " Set `LAVALINK_HOST` and `LAVALINK_PASSWORD`."))
        if not HAVE_POMICE:
            raise ModError("The pomice package isn't installed.")
        stopped = 0
        for guild in self.bot.guilds:
            player = guild.voice_client if isinstance(guild.voice_client, pomice.Player) else None
            if player is not None:
                await self.stop_all(guild, player)
                stopped += 1
        if self.node_task:
            self.node_task.cancel()
        for node in list(pomice.NodePool._nodes.values()):
            try:
                await node.disconnect()
            except Exception as error:
                print(f"[music] couldn't cleanly close a node ({type(error).__name__})")
                pomice.NodePool._nodes.pop(getattr(node, "_identifier", None), None)
        self.node = None
        previous = self.active_profile
        self.store.data["node_profile"] = name
        self.store.save()
        self.problem = None
        self.node_task = asyncio.create_task(self.connect_node())
        try:
            await asyncio.wait_for(asyncio.shield(self.node_task), timeout=20)
        except asyncio.TimeoutError:
            pass
        if self.node is None:
            return f"Switched to **{name}**, but it hasn't connected yet. It keeps retrying; if it never does, use `scmd lavalink {previous}` to go back."
        return f"Switched to the **{name}** Lavalink." + (f" Stopped music in {stopped} server{'s' if stopped != 1 else ''}." if stopped else "")

    async def cog_command_error(self, ctx, error):
        original = getattr(error, "original", error)
        if HAVE_POMICE and isinstance(original, (pomice.NodeRestException, pomice.NodeConnectionFailure, pomice.NoNodesAvailable)):
            # the Lavalink node restarted or dropped us: say so instead of dumping a traceback
            print(f"[music] Lavalink node error: {type(original).__name__}: {original}")
            await ctx.send("I lost my connection to the music server. Try that again in a moment - if it keeps happening, the Lavalink server needs a restart.", allowed_mentions=NO_MENTIONS)
            return
        if isinstance(original, (aiohttp.ClientError, asyncio.TimeoutError, TimeoutError)):
            # the Lavalink server didn't answer in time (offline, overloaded, or a busy public one)
            print(f"[music] Lavalink didn't answer: {type(original).__name__}: {str(original)[:120]}")
            await self.leave_stuck(ctx)
            await ctx.send("The music server isn't answering right now, so I couldn't start that. Try again in a minute. If it keeps happening, the owner can switch servers with `scmd lavalink`.", allowed_mentions=NO_MENTIONS)
            return
        if not await explain_error(ctx, error):
            raise error

    async def leave_stuck(self, ctx):
        """After a timeout the voice connection is half-made: drop it so the next try starts clean."""
        try:
            player = ctx.guild.voice_client
            if player is not None:
                try:
                    await player.destroy()
                except Exception:
                    pass
                if ctx.guild.voice_client is not None:
                    await ctx.guild.voice_client.disconnect(force=True)
        except Exception:
            pass

    # ------------------------------------------------------------------ helpers
    def settings_for(self, guild_id):
        """This server's saved music settings (set in the dashboard), with defaults filled in."""
        return {**DEFAULTS, **self.store.data["settings"].get(str(guild_id), {})}

    def state(self, guild_id):
        if guild_id not in self.guilds:
            saved = self.settings_for(guild_id)
            self.guilds[guild_id] = GuildMusic(saved["volume"], saved["bass"], saved)
        return self.guilds[guild_id]

    def check_dj(self, ctx):
        """If the server picked a DJ role, only people with it (or Manage Server) control the music."""
        dj = self.settings_for(ctx.guild.id)["dj"]
        if not dj or ctx.author.guild_permissions.manage_guild:
            return
        if not any(r.id == dj for r in ctx.author.roles):
            role = ctx.guild.get_role(dj)
            raise ModError(f"You need the {role.name if role else 'DJ'} role to control the music. Anyone can still add songs with `{ctx.clean_prefix}play`.")

    def load_saved(self, state, saved):
        state.volume, state.bass = saved["volume"], saved["bass"]
        state.eq = list(clean_eq(saved["eq"]) or FLAT)
        state.speed, state.pitch = saved["speed"], saved["pitch"]
        for name in TOGGLES:
            setattr(state, name, bool(saved[name]))
        state.reverb = int(saved["reverb"])
        state.autodj, state.vibe = bool(saved["autodj"]), str(saved["vibe"] or "")

    async def apply_filters(self, player, state):
        """Sends the equalizer (with bass), speed/pitch, 8D and karaoke to Lavalink. Anything at its default is removed."""
        for tag in ("eq", "timescale", "rotation", "karaoke", "tremolo", "vibrato", "muffled", "mono"):
            if player.filters.has_filter(filter_tag=tag):
                await player.remove_filter(tag)
        levels = final_levels(state.eq, state.bass)
        if any(g for _, g in levels):
            await player.add_filter(pomice.Equalizer(tag="eq", levels=levels))
        if state.speed != 1.0 or state.pitch != 1.0:
            await player.add_filter(pomice.Timescale(tag="timescale", speed=state.speed, pitch=state.pitch))
        if state.rotation:
            await player.add_filter(pomice.Rotation(tag="rotation", rotation_hertz=0.2))
        if state.karaoke:
            await player.add_filter(pomice.Karaoke(tag="karaoke"))
        if state.tremolo:
            await player.add_filter(pomice.Tremolo(tag="tremolo", frequency=3.0, depth=0.5))
        if state.vibrato:
            await player.add_filter(pomice.Vibrato(tag="vibrato", frequency=3.0, depth=0.4))
        if state.muffled:
            await player.add_filter(pomice.LowPass(tag="muffled", smoothing=25))
        if state.mono:
            await player.add_filter(pomice.ChannelMix(tag="mono", left_to_left=0.5, right_to_right=0.5, left_to_right=0.5, right_to_left=0.5))
        return await self.apply_plugin_filters(player, state)

    def echo_settings(self, state):
        """The LavaDSPX echo that gives echo (long, repeating) or reverb (short, smeared), or None for neither."""
        if state.echo:
            return {"echoLength": 0.35, "decay": 0.5}
        if state.reverb:
            return {"echoLength": round(0.03 + state.reverb * 0.0014, 3), "decay": round(0.25 + state.reverb * 0.0045, 3)}
        return None

    async def apply_plugin_filters(self, player, state):
        """Reverb and echo come from the LavaDSPX plugin. Returns what had to be skipped because the music server doesn't have it."""
        if player.filters.has_filter(filter_tag="dspx"):
            await player.remove_filter("dspx")
        settings = self.echo_settings(state)
        if settings is None:
            return []
        try:
            await player.add_filter(PluginFilter(tag="dspx", name="echo", settings=settings))
        except Exception as error:
            print(f"[music] reverb/echo needs the LavaDSPX plugin on the Lavalink server ({type(error).__name__})")
            if player.filters.has_filter(filter_tag="dspx"):
                try:
                    await player.remove_filter("dspx")
                except Exception:
                    pass
            return ["echo" if state.echo else "reverb"]
        return []

    async def apply_to_guild(self, guild):
        """Pushes the saved settings to a song that's already playing (used by the dashboard)."""
        player = guild.voice_client
        if not (HAVE_POMICE and isinstance(player, pomice.Player)) or guild.id not in self.guilds:
            return
        state = self.guilds[guild.id]
        self.load_saved(state, self.settings_for(guild.id))
        try:
            await player.set_volume(state.volume)
            await self.apply_filters(player, state)
            if state.current is not None and self.settings_for(guild.id)["status"]:
                await self.set_status(guild, self.status_for(state.current))
            elif not self.settings_for(guild.id)["status"]:
                await self.set_status(guild, None)
        except Exception as error:
            print(f"[music] couldn't apply dashboard settings ({type(error).__name__})")

    async def refilter(self, ctx, label):
        player = self.need_player(ctx)
        try:
            skipped = await self.apply_filters(player, self.state(ctx.guild.id))
        except (pomice.FilterInvalidArgument, pomice.FilterTagInvalid, pomice.FilterTagAlreadyInUse):
            raise ModError("I couldn't change the sound just now. Try again.")
        await ctx.reply(label + self.plugin_note(skipped), mention_author=False)

    def plugin_note(self, skipped):
        if not skipped:
            return ""
        return f"\n⚠️ The **{skipped[0]}** part was skipped: the music server needs the LavaDSPX plugin for it. The owner can add it in Lavalink's `application.yml`."

    def ready(self):
        if self.problem:
            raise ModError(self.problem)
        if self.node is None:
            raise ModError("Music is still starting up. Try again in a few seconds.")

    def player_of(self, ctx):
        player = ctx.guild.voice_client
        return player if HAVE_POMICE and isinstance(player, pomice.Player) else None

    def need_player(self, ctx):
        """The running player, after checking the person is in the same voice channel."""
        self.ready()
        player = self.player_of(ctx)
        if player is None:
            raise ModError("I'm not playing anything. Start with `" + ctx.clean_prefix + "play <song>`.")
        if ctx.author.voice is None or ctx.author.voice.channel != player.channel:
            raise ModError(f"Join {player.channel.mention} to control the music.")
        self.check_dj(ctx)
        return player

    async def join(self, ctx):
        voice = ctx.author.voice
        if voice is None or voice.channel is None:
            raise ModError("Join a voice channel first.")
        mine = voice.channel.permissions_for(ctx.guild.me)
        if not (mine.connect and mine.speak):
            raise ModError(f"I need Connect and Speak in {voice.channel.mention}.")
        player = self.player_of(ctx)
        if player is not None:
            if player.channel != voice.channel:
                raise ModError(f"I'm already playing in {player.channel.mention}. Join that channel to add songs.")
            return player
        if ctx.guild.voice_client is not None:  # some other voice client is stuck
            await ctx.guild.voice_client.disconnect(force=True)
        saved = self.settings_for(ctx.guild.id)
        self.load_saved(self.state(ctx.guild.id), saved)
        player = await voice.channel.connect(cls=pomice.Player, self_deaf=True)
        try:
            await player.set_volume(self.state(ctx.guild.id).volume)
        except (pomice.NodeRestException, pomice.NodeConnectionFailure) as error:
            # the node restarted and forgot the voice session, so this player is dead: build a fresh one
            print(f"[music] stale voice session ({type(error).__name__}), rejoining")
            try:
                await player.destroy()
            except Exception:
                pass
            if ctx.guild.voice_client is not None:
                await ctx.guild.voice_client.disconnect(force=True)
            player = await voice.channel.connect(cls=pomice.Player, self_deaf=True)
            await player.set_volume(self.state(ctx.guild.id).volume)
        try:
            await self.apply_filters(player, self.state(ctx.guild.id))
        except Exception as error:
            print(f"[music] couldn't apply the default sound settings ({type(error).__name__})")
        return player

    def cancel_idle(self, state):
        if state.idle_task:
            state.idle_task.cancel()
            state.idle_task = None

    def schedule_idle(self, guild, player):
        state = self.state(guild.id)
        self.cancel_idle(state)
        if self.settings_for(guild.id)["stay"]:
            return  # 24/7 mode: stay in the channel

        async def leave_later():
            try:
                await asyncio.sleep(IDLE_LEAVE)
                if not player.is_playing and not state.queue:
                    await self.stop_all(guild, player)
            except asyncio.CancelledError:
                pass

        state.idle_task = asyncio.create_task(leave_later())

    async def stop_all(self, guild, player):
        state = self.state(guild.id)
        self.cancel_idle(state)
        state.queue.clear()
        state.current = None
        state.loop = "off"
        await self.set_status(guild, None)
        try:
            await player.destroy()
        except Exception:
            try:
                await guild.voice_client.disconnect(force=True)
            except Exception:
                pass

    def now_embed(self, track, state, title="Now playing"):
        embed = discord.Embed(title=title, description=f"[{track.title[:200]}]({track.uri})" if track.uri else track.title[:200], color=discord.Color.blurple())
        embed.add_field(name="By", value=(track.author or "Unknown")[:100])
        embed.add_field(name="Length", value="Live" if track.is_stream else clock(track.length))
        requester = getattr(track, "requester", None)
        if requester:
            embed.add_field(name="Requested by", value=requester.display_name)
        if state.loop != "off":
            embed.set_footer(text=f"Loop: {state.loop}")
        if track.thumbnail:
            embed.set_thumbnail(url=track.thumbnail)
        return embed

    async def set_status(self, guild, text):
        """Shows the song in the voice channel's status (the line under the channel name). None clears it, but only if Risk set it."""
        state = self.state(guild.id)
        player = guild.voice_client
        channel = player.channel if text is not None and player is not None else guild.get_channel(state.status_channel or 0)
        if channel is None or not isinstance(channel, discord.VoiceChannel):
            state.status_channel = state.status_text = None
            return
        if text is not None and not self.settings_for(guild.id)["status"]:
            return
        if (state.status_channel, state.status_text) == (channel.id, text) or (text is None and state.status_channel is None):
            return
        if not channel.permissions_for(guild.me).set_voice_channel_status:
            return
        try:
            await channel.edit(status=text, reason="Risk music")
        except (discord.Forbidden, discord.HTTPException, TypeError) as error:
            print(f"[music] couldn't set the voice channel status ({type(error).__name__})")
            return
        state.status_channel, state.status_text = (channel.id, text) if text is not None else (None, None)

    def now_playing(self, hidden=()):
        """What is playing right now, for the website's status page: one entry per server. The join link is only ever
        the server's public vanity invite; Risk never creates invites for this."""
        found = []
        for guild_id, state in self.guilds.items():
            track = state.current
            if track is None or str(guild_id) in hidden:
                continue
            guild = self.bot.get_guild(guild_id)
            player = guild.voice_client if guild else None
            if not isinstance(player, pomice.Player) or not (player.is_playing or player.is_paused):
                continue
            uri = str(track.uri or "")
            cover = str(track.thumbnail or "")
            if not cover.startswith("https://"):
                video = re.search(r"(?:youtube\.com/watch\?v=|youtu\.be/)([\w-]{11})", uri)
                cover = f"https://i.ytimg.com/vi/{video.group(1)}/hqdefault.jpg" if video else ""
            found.append({
                "title": str(track.title or "Unknown")[:120],
                "author": str(track.author or "")[:80],
                "url": uri if uri.startswith("https://") else None,
                "cover": cover or None,
                "paused": bool(player.is_paused),
                "server": str(guild.name)[:80],
                "serverIcon": guild.icon.replace(size=64, format="png").url if guild.icon else None,
                "join": guild.vanity_url if getattr(guild, "vanity_url_code", None) else None,
            })
        return found

    def status_for(self, track):
        title = track.title[:150]
        return f"🎵 {title}" + (f" - {track.author[:60]}" if track.author and track.author.lower() not in title.lower() else "")

    async def start_next(self, player, announce=True):
        """Plays the next waiting track, or goes quiet and waits to leave."""
        guild = player.guild
        state = self.state(guild.id)
        if state.current is not None:
            state.history.append(state.current)
            del state.history[:-MAX_HISTORY]
        if not state.queue and state.autodj:
            await self.dj_fill(player)
        if not state.queue:
            state.current = None
            if player.is_playing:  # skipped the last song: nothing follows it, so actually stop it
                try:
                    await player.stop()
                except Exception as error:
                    print(f"[music] couldn't stop the player ({type(error).__name__})")
            await self.set_status(guild, None)
            self.schedule_idle(guild, player)
            return
        track = state.queue.pop(0)
        state.current = track
        state.retried = None
        self.cancel_idle(state)
        try:
            await player.play(track)
        except Exception as error:
            print(f"[music] couldn't play a track: {type(error).__name__}")
            state.current = None
            await self.notify(state, f"I couldn't play **{track.title[:80]}**, skipping it.")
            return await self.start_next(player)
        await self.set_status(guild, self.status_for(track))
        if announce and self.settings_for(guild.id)["announce"]:
            channel = self.bot.get_channel(state.channel_id or 0)
            if channel is not None:
                try:
                    await channel.send(embed=self.now_embed(track, state), allowed_mentions=NO_MENTIONS)
                except discord.HTTPException:
                    pass

    async def notify(self, state, text):
        channel = self.bot.get_channel(state.channel_id or 0)
        if channel is not None:
            try:
                await channel.send(text, allowed_mentions=NO_MENTIONS)
            except discord.HTTPException:
                pass

    # ------------------------------------------------------------------ events from Lavalink
    @commands.Cog.listener()
    async def on_pomice_track_end(self, player, track, reason):
        state = self.state(player.guild.id)
        if str(reason).lower().replace("_", "") in ("replaced", "stopped", "cleanup", "loadfailed"):
            return  # we stopped it on purpose, or the error event below is already handling it
        if track is not None and state.loop == "track":
            state.queue.insert(0, track)
        elif track is not None and state.loop == "queue":
            state.queue.append(track)
        await self.start_next(player)

    async def retry_or_skip(self, player, track, why):
        """A track failed partway. Try the same song once from where it stopped, and only skip it if that fails too."""
        state = self.state(player.guild.id)
        key = getattr(track, "track_id", None) or getattr(track, "uri", None)
        if track is not None and state.current is track and state.retried != key:
            state.retried = key
            try:
                await asyncio.sleep(1)
                await player.play(track, start=max(0, int(player.position or 0)))
                return
            except Exception as error:
                print(f"[music] retry failed ({type(error).__name__})")
        title = getattr(track, "title", "that track")[:80]
        reason = f" ({why[:120]})" if why else ""
        await self.notify(state, f"Something went wrong playing **{title}**{reason}, skipping it.")
        await self.start_next(player)

    @commands.Cog.listener()
    async def on_pomice_track_stuck(self, player, track, threshold):
        print(f"[music] track stuck: {getattr(track, 'title', '?')}")
        await self.retry_or_skip(player, track, "it got stuck")

    @commands.Cog.listener()
    async def on_pomice_track_exception(self, player, track, error):
        print(f"[music] track exception: {getattr(track, 'title', '?')}: {error}")
        await self.retry_or_skip(player, track, str(error or ""))

    @commands.Cog.listener()
    async def on_voice_state_update(self, member, before, after):
        """Leave when everyone else has left the channel."""
        player = member.guild.voice_client
        if not (HAVE_POMICE and isinstance(player, pomice.Player)) or before.channel is None or before.channel != player.channel:
            return
        if member.id == self.bot.user.id:
            if after.channel is None:  # kicked or disconnected: forget the queue
                state = self.state(member.guild.id)
                self.cancel_idle(state)
                state.queue.clear()
                state.current = None
                if state.status_channel == before.channel.id:
                    await self.set_status(member.guild, None)
            return
        if not any(not m.bot for m in player.channel.members) and not self.settings_for(member.guild.id)["stay"]:
            await asyncio.sleep(60)
            if player.is_connected and not any(not m.bot for m in player.channel.members):
                await self.stop_all(member.guild, player)

    # ------------------------------------------------------------------ commands
    @commands.command(name="play", aliases=["p"])
    @commands.guild_only()
    @commands.cooldown(1, 2, commands.BucketType.user)
    async def play(self, ctx, *, query: str):
        """Plays a song or adds it to the queue. Takes a name or a YouTube, SoundCloud or Spotify link. Usage: !play never gonna give you up | !play https://youtu.be/..."""
        await self.enqueue(ctx, query)

    @commands.command(name="playnext", aliases=["pn", "playtop"])
    @commands.guild_only()
    @commands.cooldown(1, 2, commands.BucketType.user)
    async def playnext(self, ctx, *, query: str):
        """Adds a song to the front of the queue so it plays next. Usage: !playnext song name"""
        await self.enqueue(ctx, query, front=True)

    async def enqueue(self, ctx, query, front=False):
        self.ready()
        state = self.state(ctx.guild.id)
        if len(state.queue) >= MAX_QUEUE:
            raise ModError(f"The queue is full ({MAX_QUEUE} songs).")
        player = await self.join(ctx)
        state.channel_id = ctx.channel.id
        query = query.strip().strip("<>")
        async with ctx.typing():
            try:
                result = await player.get_tracks(query, ctx=ctx)
            except pomice.InvalidSpotifyClientAuthorization:
                raise ModError("Spotify links aren't set up on this bot. Try a YouTube or SoundCloud link, or the song's name.")
            except pomice.TrackLoadError:
                raise ModError("I couldn't load that. It may be private, age-restricted or blocked in the music server's region.")
            except pomice.NoNodesAvailable:
                raise ModError("The music server is down right now. Try again in a minute.")
            except Exception as error:
                print(f"[music] search failed ({type(error).__name__}: {error})")
                raise ModError("The search failed. Try different words or a direct link.")
        if not result:
            if not player.is_playing and not state.queue:
                await self.stop_all(ctx.guild, player)
            raise ModError("I found nothing for that. Try different words or a direct link.")
        if not isinstance(result, pomice.Playlist) and not re.match(r"https?://", query, re.I):
            # A name search: skip hours-long mixes and livestreams, which are the ones that cut out mid-song. Fall back to the first result if that's all there is.
            result = sorted(result, key=lambda t: bool(t.is_stream) or t.length > MAX_SEARCH_LENGTH)
        for track in (result.tracks if isinstance(result, pomice.Playlist) else result[:1]):
            track.requester = ctx.author
        if isinstance(result, pomice.Playlist):
            tracks = list(result.tracks)[:min(MAX_PLAYLIST, MAX_QUEUE - len(state.queue))]
            if not tracks:
                raise ModError("The queue is full.")
            at = 0 if front else len(state.queue)
            state.queue[at:at] = tracks
            summary = f"Added **{len(tracks)}** songs from **{result.name[:80]}**."
        else:
            track = result[0]
            state.queue.insert(0 if front else len(state.queue), track)
            summary = None
        if not player.is_playing and state.current is None:
            await self.start_next(player, announce=False)
            first = state.current
            if first is not None:
                await ctx.reply(summary or None, embed=self.now_embed(first, state), mention_author=False, allowed_mentions=NO_MENTIONS)
            return
        if summary is None:
            track = state.queue[0 if front else -1]
            embed = self.now_embed(track, state, title="Playing next" if front else f"Added to the queue (#{len(state.queue)})")
            await ctx.reply(embed=embed, mention_author=False, allowed_mentions=NO_MENTIONS)
        else:
            await ctx.reply(summary, mention_author=False, allowed_mentions=NO_MENTIONS)

    @commands.command(name="join", aliases=["summon"])
    @commands.guild_only()
    async def join_command(self, ctx):
        """Makes Risk join your voice channel. Usage: !join"""
        self.ready()
        player = await self.join(ctx)
        self.state(ctx.guild.id).channel_id = ctx.channel.id
        self.schedule_idle(ctx.guild, player) if not player.is_playing else None
        await ctx.reply(f"Joined {player.channel.mention}. Play something with `{ctx.clean_prefix}play <song>`.", mention_author=False)

    @commands.command(name="pause")
    @commands.guild_only()
    async def pause(self, ctx):
        """Pauses the music. Usage: !pause"""
        player = self.need_player(ctx)
        if not player.is_playing:
            raise ModError("Nothing is playing.")
        if player.is_paused:
            raise ModError("It's already paused.")
        await player.set_pause(True)
        await ctx.reply(f"Paused. Use `{ctx.clean_prefix}resume` to continue.", mention_author=False)

    @commands.command(name="resume", aliases=["unpause"])
    @commands.guild_only()
    async def resume(self, ctx):
        """Resumes paused music. Usage: !resume"""
        player = self.need_player(ctx)
        if not player.is_paused:
            raise ModError("The music isn't paused.")
        await player.set_pause(False)
        await ctx.reply("Resumed.", mention_author=False)

    @commands.command(name="skip", aliases=["s", "next"])
    @commands.guild_only()
    async def skip(self, ctx):
        """Skips the current song. Usage: !skip"""
        player = self.need_player(ctx)
        state = self.state(ctx.guild.id)
        if state.current is None:
            raise ModError("Nothing is playing.")
        skipped = state.current
        if state.loop == "track":
            state.loop = "off"  # skipping a looped song means moving on
        if state.loop == "queue":
            state.queue.append(skipped)
        await ctx.reply(f"Skipped **{skipped.title[:100]}**.", mention_author=False, allowed_mentions=NO_MENTIONS)
        await self.start_next(player)

    @commands.command(name="stop", aliases=["leave", "disconnect", "dc"])
    @commands.guild_only()
    async def stop(self, ctx):
        """Stops the music, clears the queue and leaves the voice channel. Usage: !stop"""
        player = self.need_player(ctx)
        await self.stop_all(ctx.guild, player)
        await ctx.reply("Stopped and left the voice channel.", mention_author=False)

    @commands.command(name="queue", aliases=["q"])
    @commands.guild_only()
    async def queue(self, ctx, page: int = 1):
        """Shows what is playing and what is coming up. Usage: !queue | !queue 2"""
        self.ready()
        state = self.state(ctx.guild.id)
        if state.current is None and not state.queue:
            raise ModError("The queue is empty. Add a song with `" + ctx.clean_prefix + "play <song>`.")
        per = 10
        pages = max(1, -(-len(state.queue) // per))
        page = max(1, min(page, pages))
        lines = [f"**Now:** {state.current.title[:80]} ({clock(state.current.length)})" if state.current else "Nothing playing right now."]
        for i, track in enumerate(state.queue[(page - 1) * per:page * per], (page - 1) * per + 1):
            lines.append(f"`{i}.` {track.title[:70]} ({'live' if track.is_stream else clock(track.length)})")
        total = sum(t.length for t in state.queue if not t.is_stream)
        embed = discord.Embed(title="Queue", description="\n".join(lines), color=discord.Color.blurple())
        embed.set_footer(text=f"Page {page}/{pages} • {len(state.queue)} waiting • {clock(total)} of music • Loop: {state.loop}")
        await ctx.reply(embed=embed, mention_author=False, allowed_mentions=NO_MENTIONS)

    @commands.command(name="nowplaying", aliases=["np", "current"])
    @commands.guild_only()
    async def nowplaying(self, ctx):
        """Shows the song that is playing, with a progress bar. Usage: !nowplaying"""
        self.ready()
        player = self.player_of(ctx)
        state = self.state(ctx.guild.id)
        if player is None or state.current is None:
            raise ModError("Nothing is playing.")
        embed = self.now_embed(state.current, state)
        if not state.current.is_stream and state.current.length:
            filled = min(20, int(20 * player.position / state.current.length))
            embed.add_field(name="Progress", value=f"`{'▬' * filled}\U0001F518{'▬' * (20 - filled)}` {clock(player.position)} / {clock(state.current.length)}", inline=False)
        if player.is_paused:
            embed.title = "Paused"
        await ctx.reply(embed=embed, mention_author=False, allowed_mentions=NO_MENTIONS)

    @commands.command(name="volume", aliases=["vol"])
    @commands.guild_only()
    async def volume(self, ctx, level: int = None):
        """Shows or sets the volume from 1 to 150. Usage: !volume | !volume 80"""
        state = self.state(ctx.guild.id)
        if level is None:
            await ctx.reply(f"The volume is **{state.volume}%**.", mention_author=False)
            return
        player = self.need_player(ctx)
        if not 1 <= level <= 150:
            raise ModError("Pick a volume from 1 to 150.")
        state.volume = level
        await player.set_volume(level)
        await ctx.reply(f"Volume set to **{level}%**." + (" Above 100 can sound distorted." if level > 100 else ""), mention_author=False)

    @commands.command(name="loop", aliases=["repeat"])
    @commands.guild_only()
    async def loop(self, ctx, mode: str = None):
        """Repeats the current song or the whole queue. Usage: !loop track | !loop queue | !loop off (no mode cycles through them)"""
        self.need_player(ctx)
        state = self.state(ctx.guild.id)
        if mode is None:
            mode = LOOPS[(LOOPS.index(state.loop) + 1) % 3]
        mode = {"song": "track", "one": "track", "current": "track", "all": "queue", "none": "off", "disable": "off"}.get(mode.lower(), mode.lower())
        if mode not in LOOPS:
            raise ModError("Use `track`, `queue` or `off`.")
        state.loop = mode
        await ctx.reply({"off": "Loop is off.", "track": "Looping the current song.", "queue": "Looping the whole queue."}[mode], mention_author=False)

    @commands.command(name="shufflequeue", aliases=["qshuffle", "shuffleq"])
    @commands.guild_only()
    async def shufflequeue(self, ctx):
        """Shuffles the songs waiting in the queue. Usage: !shufflequeue"""
        self.need_player(ctx)
        state = self.state(ctx.guild.id)
        if len(state.queue) < 2:
            raise ModError("There aren't enough songs in the queue to shuffle.")
        random.shuffle(state.queue)
        await ctx.reply(f"Shuffled {len(state.queue)} songs.", mention_author=False)

    @commands.command(name="remove", aliases=["qremove"])
    @commands.guild_only()
    async def remove(self, ctx, number: int):
        """Removes a song from the queue by its number in `!queue`. Usage: !remove 3"""
        self.need_player(ctx)
        state = self.state(ctx.guild.id)
        if not 1 <= number <= len(state.queue):
            raise ModError(f"Pick a number from 1 to {len(state.queue)}." if state.queue else "The queue is empty.")
        track = state.queue.pop(number - 1)
        await ctx.reply(f"Removed **{track.title[:100]}**.", mention_author=False, allowed_mentions=NO_MENTIONS)

    @commands.command(name="queueclear", aliases=["qclear", "clearqueue"])
    @commands.guild_only()
    async def queueclear(self, ctx):
        """Clears the queue but keeps the current song playing. Usage: !queueclear"""
        self.need_player(ctx)
        state = self.state(ctx.guild.id)
        count = len(state.queue)
        state.queue.clear()
        await ctx.reply(f"Cleared {count} song{'s' if count != 1 else ''} from the queue.", mention_author=False)

    @commands.command(name="bass", aliases=["bassboost"])
    @commands.guild_only()
    async def bass(self, ctx, level: str = None):
        """Changes the bass boost. Use off, low, medium, high, extreme or a number from 0 to 100. Usage: !bass high | !bass 40 | !bass off (no level shows the current one)"""
        self.ready()
        state = self.state(ctx.guild.id)
        if level is None:
            label = next((n for n, v in BASS_PRESETS.items() if v == state.bass), None)
            await ctx.reply(f"Bass boost is **{state.bass}%**" + (f" ({label})" if label else "") + f". Change it with `{ctx.clean_prefix}bass <off|low|medium|high|extreme|0-100>`.", mention_author=False)
            return
        player = self.need_player(ctx)
        word = level.lower().rstrip("%")
        if word in BASS_PRESETS:
            percent = BASS_PRESETS[word]
        elif word.isdigit() and 0 <= int(word) <= 100:
            percent = int(word)
        else:
            raise ModError("Use `off`, `low`, `medium`, `high`, `extreme` or a number from 0 to 100.")
        state = self.state(ctx.guild.id)
        previous, state.bass = state.bass, percent
        try:
            await self.apply_filters(player, state)
        except (pomice.FilterInvalidArgument, pomice.FilterTagInvalid, pomice.FilterTagAlreadyInUse):
            state.bass = previous
            raise ModError("I couldn't change the bass just now. Try again.")
        await ctx.reply("Bass boost is off." if percent == 0 else f"Bass boost set to **{percent}%**." + (" That's a lot, so it can sound distorted on loud songs." if percent >= 90 else ""), mention_author=False)

    @commands.command(name="equalizer", aliases=["eqset", "fx"])
    @commands.guild_only()
    async def equalizer(self, ctx, *, preset: str = None):
        """Applies an equalizer preset. Presets: flat, bass boost, treble boost, vocal, rock, pop, electronic, classical, loudness. Usage: !equalizer rock | !equalizer reset (the dashboard has sliders for every band)"""
        self.ready()
        state = self.state(ctx.guild.id)
        if preset is None:
            await ctx.reply("Presets: " + ", ".join(f"`{n}`" for n in PRESETS) + f". Use `{ctx.clean_prefix}equalizer <preset>`. The website dashboard has a slider for every band.", mention_author=False)
            return
        name = preset.lower().strip()
        name = "flat" if name in ("reset", "off") else name
        if name not in PRESETS:
            raise ModError("I don't know that preset. Try " + ", ".join(f"`{n}`" for n in PRESETS) + ".")
        player = self.need_player(ctx)
        previous, state.eq = state.eq, list(PRESETS[name])
        try:
            await self.apply_filters(player, state)
        except (pomice.FilterInvalidArgument, pomice.FilterTagInvalid, pomice.FilterTagAlreadyInUse):
            state.eq = previous
            raise ModError("I couldn't change the equalizer just now. Try again.")
        await ctx.reply(f"Equalizer set to **{name}**.", mention_author=False)

    @commands.command(name="speed")
    @commands.guild_only()
    async def speed(self, ctx, amount: float):
        """Changes playback speed from 0.5 to 2 (1 is normal). Usage: !speed 1.25"""
        if not 0.5 <= amount <= 2:
            raise ModError("Speed has to be between 0.5 and 2.")
        state = self.state(ctx.guild.id)
        self.need_player(ctx)
        state.speed = round(amount, 2)
        await self.refilter(ctx, f"Speed set to **{state.speed}x**.")

    @commands.command(name="pitch")
    @commands.guild_only()
    async def pitch(self, ctx, amount: float):
        """Changes pitch from 0.5 to 2 (1 is normal). Usage: !pitch 1.2"""
        if not 0.5 <= amount <= 2:
            raise ModError("Pitch has to be between 0.5 and 2.")
        state = self.state(ctx.guild.id)
        self.need_player(ctx)
        state.pitch = round(amount, 2)
        await self.refilter(ctx, f"Pitch set to **{state.pitch}x**.")

    @commands.command(name="nightcore")
    @commands.guild_only()
    async def nightcore(self, ctx):
        """Toggles nightcore (faster and higher). Usage: !nightcore"""
        state = self.state(ctx.guild.id)
        self.need_player(ctx)
        on = not (state.speed == 1.2 and state.pitch == 1.2)
        state.speed = state.pitch = 1.2 if on else 1.0
        await self.refilter(ctx, "Nightcore is **on**." if on else "Nightcore is **off**.")

    @commands.command(name="8d", aliases=["rotate"])
    @commands.guild_only()
    async def eight_d(self, ctx):
        """Toggles 8D audio, where the sound circles your head. Use headphones. Usage: !8d"""
        state = self.state(ctx.guild.id)
        self.need_player(ctx)
        state.rotation = not state.rotation
        await self.refilter(ctx, "8D audio is **on**. It sounds best in headphones." if state.rotation else "8D audio is **off**.")

    @commands.command(name="karaoke")
    @commands.guild_only()
    async def karaoke(self, ctx):
        """Toggles karaoke mode, which tries to remove the singer's voice. Usage: !karaoke"""
        state = self.state(ctx.guild.id)
        self.need_player(ctx)
        state.karaoke = not state.karaoke
        await self.refilter(ctx, "Karaoke is **on**." if state.karaoke else "Karaoke is **off**.")

    @commands.command(name="resetfx", aliases=["resetfilters"])
    @commands.guild_only()
    async def resetfx(self, ctx):
        """Clears the equalizer, bass, speed, pitch, 8D and karaoke. Usage: !resetfx"""
        state = self.state(ctx.guild.id)
        self.need_player(ctx)
        self.apply_mode(state, "normal")
        await self.refilter(ctx, "All sound effects are cleared.")

    @commands.command(name="soundmode", aliases=["sfx", "sound"])
    @commands.guild_only()
    async def mode(self, ctx, *, name: str = None):
        """Changes the whole sound at once. Modes: normal, nightcore, vaporwave, slowed, daycore, chipmunk, deep, lofi, underwater, telephone, radio, club, party, concert, 8d, karaoke, wobble. Usage: !soundmode nightcore"""
        if name is None:
            await ctx.reply("Sound modes: " + ", ".join(f"`{n}`" for n in MODES) + f".\nUse `{ctx.clean_prefix}soundmode <name>`. `{ctx.clean_prefix}soundmode normal` clears everything.", mention_author=False)
            return
        key = name.lower().strip()
        key = {"off": "normal", "reset": "normal", "clear": "normal", "slowedreverb": "slowed", "slowed reverb": "slowed", "8 d": "8d", "lo-fi": "lofi", "lo fi": "lofi"}.get(key, key)
        if key not in MODES:
            raise ModError("I don't know that mode. Try " + ", ".join(f"`{n}`" for n in MODES) + ".")
        player = self.need_player(ctx)
        state = self.state(ctx.guild.id)
        before = self.snapshot(state)
        self.apply_mode(state, key)
        try:
            skipped = await self.apply_filters(player, state)
        except (pomice.FilterInvalidArgument, pomice.FilterTagInvalid, pomice.FilterTagAlreadyInUse):
            self.restore(state, before)
            raise ModError("I couldn't change the sound just now. Try again.")
        await ctx.reply(("Sound is back to **normal**." if key == "normal" else f"Sound mode: **{key}**.") + self.plugin_note(skipped), mention_author=False)

    def snapshot(self, state):
        return {"eq": list(state.eq), "bass": state.bass, "reverb": state.reverb, "speed": state.speed, "pitch": state.pitch, **{n: getattr(state, n) for n in TOGGLES}}

    def restore(self, state, saved):
        state.eq, state.bass, state.speed, state.pitch = list(saved["eq"]), saved["bass"], saved["speed"], saved["pitch"]
        state.reverb = saved.get("reverb", 0)
        for n in TOGGLES:
            setattr(state, n, saved[n])

    def apply_mode(self, state, key):
        mode = MODES[key]
        state.eq = list(PRESETS[mode["eq"]]) if "eq" in mode else list(FLAT)
        state.bass, state.speed, state.pitch = mode.get("bass", 0), mode.get("speed", 1.0), mode.get("pitch", 1.0)
        state.reverb = mode.get("reverb", 0)
        for n in TOGGLES:
            setattr(state, n, bool(mode.get(n)))

    async def flip(self, ctx, attribute, label, hint=""):
        state = self.state(ctx.guild.id)
        self.need_player(ctx)
        setattr(state, attribute, not getattr(state, attribute))
        on = getattr(state, attribute)
        try:
            await self.refilter(ctx, f"{label} is **{'on' if on else 'off'}**.{hint if on else ''}")
        except ModError:
            setattr(state, attribute, not on)
            raise

    @commands.command(name="tremolo")
    @commands.guild_only()
    async def tremolo(self, ctx):
        """Toggles tremolo, where the volume pulses up and down. Usage: !tremolo"""
        await self.flip(ctx, "tremolo", "Tremolo")

    @commands.command(name="vibrato")
    @commands.guild_only()
    async def vibrato(self, ctx):
        """Toggles vibrato, where the pitch wobbles. Usage: !vibrato"""
        await self.flip(ctx, "vibrato", "Vibrato")

    @commands.command(name="muffle", aliases=["muffled", "lowpass"])
    @commands.guild_only()
    async def muffle(self, ctx):
        """Toggles a muffled, behind-a-wall sound that cuts the high notes. Usage: !muffle"""
        await self.flip(ctx, "muffled", "Muffled sound")

    @commands.command(name="mono")
    @commands.guild_only()
    async def mono(self, ctx):
        """Toggles mono, where both ears hear the same thing. Usage: !mono"""
        await self.flip(ctx, "mono", "Mono")

    @commands.command(name="skipto", aliases=["jump", "playat"])
    @commands.guild_only()
    async def skipto(self, ctx, number: int):
        """Skips ahead to a song in the queue by its number in `!queue`. Usage: !skipto 3"""
        player = self.need_player(ctx)
        state = self.state(ctx.guild.id)
        if not 1 <= number <= len(state.queue):
            raise ModError(f"Pick a number from 1 to {len(state.queue)}." if state.queue else "The queue is empty.")
        skipped = state.queue[:number - 1]
        del state.queue[:number - 1]
        if state.loop == "queue":
            state.queue.extend(skipped)  # a looping queue keeps what was skipped
        state.loop = "off" if state.loop == "track" else state.loop
        await ctx.reply(f"Skipped to **{state.queue[0].title[:100]}**.", mention_author=False, allowed_mentions=NO_MENTIONS)
        await self.start_next(player)

    @commands.command(name="back", aliases=["previous", "prev"])
    @commands.guild_only()
    async def back(self, ctx):
        """Goes back to the song that played before this one. Usage: !back"""
        player = self.need_player(ctx)
        state = self.state(ctx.guild.id)
        if not state.history:
            raise ModError("There's nothing before this song.")
        previous = state.history.pop()
        if state.current is not None:
            state.queue.insert(0, state.current)  # this song goes back to waiting
            state.current = None
        state.queue.insert(0, previous)
        state.loop = "off" if state.loop == "track" else state.loop
        await ctx.reply(f"Going back to **{previous.title[:100]}**.", mention_author=False, allowed_mentions=NO_MENTIONS)
        await self.start_next(player)

    @commands.command(name="replay", aliases=["restart"])
    @commands.guild_only()
    async def replay(self, ctx):
        """Starts the current song over. Usage: !replay"""
        player = self.need_player(ctx)
        state = self.state(ctx.guild.id)
        if state.current is None or not state.current.is_seekable:
            raise ModError("I can't restart this one.")
        await player.seek(0)
        await ctx.reply("Started over.", mention_author=False)

    async def jump_by(self, ctx, seconds):
        player = self.need_player(ctx)
        state = self.state(ctx.guild.id)
        if state.current is None or state.current.is_stream or not state.current.is_seekable:
            raise ModError("I can't seek in this one.")
        target = min(max(0, int(player.position) + seconds * 1000), max(0, state.current.length - 1000))
        await player.seek(target)
        await ctx.reply(f"{'Skipped forward' if seconds > 0 else 'Went back'} to {clock(target)}.", mention_author=False)

    @commands.command(name="forward", aliases=["ff", "fastforward"])
    @commands.guild_only()
    async def forward(self, ctx, seconds: int = 10):
        """Jumps forward in the song (10 seconds by default, up to 10 minutes). Usage: !forward 30"""
        await self.jump_by(ctx, min(max(1, seconds), 600))

    @commands.command(name="rewind", aliases=["rw"])
    @commands.guild_only()
    async def rewind(self, ctx, seconds: int = 10):
        """Jumps back in the song (10 seconds by default, up to 10 minutes). Usage: !rewind 30"""
        await self.jump_by(ctx, -min(max(1, seconds), 600))

    @commands.command(name="move", aliases=["qmove"])
    @commands.guild_only()
    async def move(self, ctx, source: int, destination: int):
        """Moves a song to another place in the queue. Usage: !move 5 1"""
        self.need_player(ctx)
        state = self.state(ctx.guild.id)
        size = len(state.queue)
        if not (1 <= source <= size and 1 <= destination <= size):
            raise ModError(f"Pick numbers from 1 to {size}." if size else "The queue is empty.")
        track = state.queue.pop(source - 1)
        state.queue.insert(destination - 1, track)
        await ctx.reply(f"Moved **{track.title[:100]}** to #{destination}.", mention_author=False, allowed_mentions=NO_MENTIONS)

    @commands.command(name="songhistory", aliases=["recent", "played"])
    @commands.guild_only()
    async def songhistory(self, ctx):
        """Shows the songs that played recently. Usage: !songhistory"""
        state = self.state(ctx.guild.id)
        if not state.history:
            raise ModError("Nothing has played yet.")
        lines = [f"{i}. {t.title[:70]}" for i, t in enumerate(reversed(state.history[-10:]), start=1)]
        await ctx.reply(embed=discord.Embed(title="Recently played", description="\n".join(lines), color=discord.Color.blurple()), mention_author=False, allowed_mentions=NO_MENTIONS)

    @commands.command(name="savesong", aliases=["grab", "save"])
    @commands.guild_only()
    async def savesong(self, ctx):
        """Sends you the song that's playing in a DM so you can find it later. Usage: !savesong"""
        state = self.state(ctx.guild.id)
        if state.current is None:
            raise ModError("Nothing is playing.")
        try:
            await ctx.author.send(embed=self.now_embed(state.current, state, title="Saved song"))
        except discord.HTTPException:
            raise ModError("I couldn't DM you. Open your DMs for this server and try again.")
        await ctx.reply("Sent it to your DMs.", mention_author=False)

    @commands.command(name="stay", aliases=["247", "24/7"])
    @commands.guild_only()
    @commands.has_guild_permissions(manage_guild=True)
    async def stay(self, ctx):
        """Toggles 24/7 mode, where Risk stays in the voice channel instead of leaving when it's quiet. Usage: !stay"""
        saved = self.store.data["settings"].setdefault(str(ctx.guild.id), {})
        saved["stay"] = not self.settings_for(ctx.guild.id)["stay"]
        self.store.save()
        player = self.player_of(ctx)
        if saved["stay"]:
            self.cancel_idle(self.state(ctx.guild.id))
        elif player is not None and not player.is_playing and not self.state(ctx.guild.id).queue:
            self.schedule_idle(ctx.guild, player)
        await ctx.reply("24/7 mode is **on**. I'll stay in the voice channel." if saved["stay"] else "24/7 mode is **off**. I'll leave when it's quiet.", mention_author=False)

    # ------------------------------------------------------------------ auto DJ
    def recent_ids(self, state):
        tracks = list(state.history) + list(state.queue) + ([state.current] if state.current is not None else [])
        return {getattr(t, "identifier", None) for t in tracks}

    async def dj_fill(self, player):
        """Auto DJ: when the queue runs dry, Risk picks the next song itself (from the vibe the server set, or from what was just playing)."""
        guild = player.guild
        state = self.state(guild.id)
        seed = state.history[-1] if state.history else None
        queries = []
        if state.vibe:
            queries = [f"{state.vibe} songs", f"{state.vibe} music", f"best {state.vibe}"]
            random.shuffle(queries)
        elif seed is not None:
            if seed.uri and "youtube.com" in seed.uri and getattr(seed, "identifier", None):
                queries.append(f"https://www.youtube.com/watch?v={seed.identifier}&list=RD{seed.identifier}")  # YouTube's own radio mix for that song
            if seed.author:
                queries.append(f"{seed.author} songs")
            queries.append(f"songs like {seed.title}")
        else:
            return False
        seen = self.recent_ids(state)
        for query in queries:
            try:
                result = await player.get_tracks(query)
            except Exception as error:
                print(f"[music] auto DJ search failed ({type(error).__name__})")
                continue
            candidates = list(result.tracks) if isinstance(result, pomice.Playlist) else list(result or [])
            good = [t for t in candidates if not t.is_stream and DJ_MIN <= t.length <= DJ_MAX and getattr(t, "identifier", None) not in seen]
            if not good:
                continue
            pick = random.choice(good[:8])
            pick.requester = guild.me
            state.queue.append(pick)
            state.dj_misses = 0
            if self.settings_for(guild.id)["announce"]:
                await self.notify(state, f"🎧 Auto DJ picked **{pick.title[:100]}**.")
            return True
        state.dj_misses += 1
        if state.dj_misses >= 3:
            state.autodj = False
            await self.notify(state, "Auto DJ couldn't find anything new three times in a row, so it turned itself off.")
        return False

    @commands.command(name="autodj", aliases=["djmode", "autoplay"])
    @commands.guild_only()
    async def autodj(self, ctx, *, vibe: str = None):
        """Auto DJ: when the queue runs out, Risk picks more songs. Optionally give it a vibe. Usage: !autodj on | !autodj lofi hip hop | !autodj any | !autodj off"""
        self.ready()
        state = self.state(ctx.guild.id)
        player = self.player_of(ctx)
        if player is not None:
            self.need_player(ctx)
        if vibe is None:
            now = f"**on**{f' with the vibe **{state.vibe}**' if state.vibe else ' (picks songs like what just played)'}" if state.autodj else "**off**"
            await ctx.reply(f"Auto DJ is {now}. Use `{ctx.clean_prefix}autodj on`, `{ctx.clean_prefix}autodj <vibe>` like `lofi` or `90s rock`, or `{ctx.clean_prefix}autodj off`.", mention_author=False)
            return
        text = vibe.strip()
        lowered = text.lower()
        if lowered in ("off", "stop", "disable"):
            state.autodj = False
            await ctx.reply("Auto DJ is **off**. I'll leave when the queue ends.", mention_author=False)
            return
        if lowered in ("on", "start", "enable"):
            pass
        elif lowered in ("any", "auto", "none", "clear"):
            state.vibe = ""
        else:
            state.vibe = text[:60]
        state.autodj, state.dj_misses = True, 0
        state.channel_id = ctx.channel.id
        description = f"Auto DJ is **on** with the vibe **{state.vibe}**." if state.vibe else "Auto DJ is **on**. I'll pick songs like what just played."
        if player is None or (not player.is_playing and state.current is None):
            player = await self.join(ctx)
            async with ctx.typing():
                if not state.history and not state.vibe:
                    raise ModError("Give me a vibe to start from, like `" + ctx.clean_prefix + "autodj lofi`, or play a song first.")
                found = await self.dj_fill(player)
            if not found:
                if not player.is_playing and not state.queue:
                    await self.stop_all(ctx.guild, player)
                raise ModError("I couldn't find songs for that. Try different words.")
            await self.start_next(player, announce=False)
            if state.current is not None:
                await ctx.reply(description, embed=self.now_embed(state.current, state), mention_author=False, allowed_mentions=NO_MENTIONS)
            return
        await ctx.reply(description, mention_author=False)

    # ------------------------------------------------------------------ saved sound presets
    def presets_of(self, guild_id):
        return self.store.data.setdefault("presets", {}).setdefault(str(guild_id), {})

    @commands.group(name="fxpreset", aliases=["soundpreset", "fxpresets"], invoke_without_command=True)
    @commands.guild_only()
    async def fxpreset(self, ctx):
        """Saved sound presets for this server: your own mix of equalizer, bass, speed, pitch and effects. Usage: !fxpreset list | save <name> | load <name> | delete <name>"""
        await self.fxpreset_list(ctx)

    @fxpreset.command(name="list")
    async def fxpreset_list(self, ctx):
        """Lists this server's saved sound presets. Usage: !fxpreset list"""
        saved = self.presets_of(ctx.guild.id)
        if not saved:
            await ctx.reply(f"No saved presets yet. Set the sound you like, then `{ctx.clean_prefix}fxpreset save <name>` (needs Manage Server).", mention_author=False)
            return
        await ctx.reply("Saved presets: " + ", ".join(f"`{n}`" for n in sorted(saved)) + f"\nLoad one with `{ctx.clean_prefix}fxpreset load <name>`.", mention_author=False)

    @fxpreset.command(name="save")
    @commands.has_guild_permissions(manage_guild=True)
    async def fxpreset_save(self, ctx, *, name: str):
        """Saves the sound that's playing right now as a preset. Usage: !fxpreset save late night"""
        name = re.sub(r"\s+", " ", name.lower()).strip()[:24]
        if not name:
            raise ModError("Give the preset a name.")
        saved = self.presets_of(ctx.guild.id)
        if name not in saved and len(saved) >= MAX_CUSTOM_PRESETS:
            raise ModError(f"You can save up to {MAX_CUSTOM_PRESETS} presets. Delete one first with `{ctx.clean_prefix}fxpreset delete <name>`.")
        saved[name] = clean_fx(self.snapshot(self.state(ctx.guild.id)))
        self.store.save()
        await ctx.reply(f"Saved the current sound as **{name}**.", mention_author=False, allowed_mentions=NO_MENTIONS)

    @fxpreset.command(name="load", aliases=["use", "apply"])
    async def fxpreset_load(self, ctx, *, name: str):
        """Applies a saved preset to the music. Usage: !fxpreset load late night"""
        name = re.sub(r"\s+", " ", name.lower()).strip()
        fx = self.presets_of(ctx.guild.id).get(name)
        if fx is None:
            raise ModError("I don't have a preset with that name. See `" + ctx.clean_prefix + "fxpreset list`.")
        player = self.need_player(ctx)
        state = self.state(ctx.guild.id)
        before = self.snapshot(state)
        self.restore(state, fx)
        try:
            skipped = await self.apply_filters(player, state)
        except (pomice.FilterInvalidArgument, pomice.FilterTagInvalid, pomice.FilterTagAlreadyInUse):
            self.restore(state, before)
            raise ModError("I couldn't change the sound just now. Try again.")
        await ctx.reply(f"Loaded **{name}**." + self.plugin_note(skipped), mention_author=False, allowed_mentions=NO_MENTIONS)

    @fxpreset.command(name="delete", aliases=["remove"])
    @commands.has_guild_permissions(manage_guild=True)
    async def fxpreset_delete(self, ctx, *, name: str):
        """Deletes a saved preset. Usage: !fxpreset delete late night"""
        name = re.sub(r"\s+", " ", name.lower()).strip()
        if self.presets_of(ctx.guild.id).pop(name, None) is None:
            raise ModError("I don't have a preset with that name.")
        self.store.save()
        await ctx.reply(f"Deleted **{name}**.", mention_author=False, allowed_mentions=NO_MENTIONS)

    @commands.command(name="seek")
    @commands.guild_only()
    async def seek(self, ctx, position: str):
        """Jumps to a time in the current song. Usage: !seek 1:30 | !seek 90"""
        player = self.need_player(ctx)
        state = self.state(ctx.guild.id)
        if state.current is None or state.current.is_stream or not state.current.is_seekable:
            raise ModError("I can't seek in this one.")
        parts = position.split(":")
        if not 1 <= len(parts) <= 3 or not all(p.isdigit() for p in parts):
            raise ModError("Give a time like `90` (seconds) or `1:30`.")
        seconds = 0
        for part in parts:
            seconds = seconds * 60 + int(part)
        if seconds * 1000 >= state.current.length:
            raise ModError(f"That's past the end ({clock(state.current.length)}).")
        await player.seek(seconds * 1000)
        await ctx.reply(f"Jumped to {clock(seconds * 1000)}.", mention_author=False)


async def setup(bot):
    await bot.add_cog(Music(bot))
