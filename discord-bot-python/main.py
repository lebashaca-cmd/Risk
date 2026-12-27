import asyncio
import discord
import os
import math
import time
import traceback
from aiohttp import web
from discord.ext import commands
from dotenv import load_dotenv

from utils.helpers import Silent, explain_error
from utils import buttons as quiet_buttons

quiet_buttons.install()  # grey buttons everywhere except tickets and red ones

try:
    import pomice
except ImportError:  # the bot still starts without the music library
    pomice = None

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
COGS_DIR = os.path.join(BASE_DIR, 'cogs')

load_dotenv()
TOKEN = os.getenv('DISCORD_TOKEN')
STATUS_PORT = int(os.getenv('SERVER_PORT', 25239))

intents = discord.Intents.default()
intents.message_content = True
intents.members = True

intents.presences = os.getenv('STREAM_PRESENCE') == '1' or os.getenv('PRESENCE_INTENT') == '1'

DEFAULT_PREFIXES = ('!', '?', ',')


async def get_prefix(bot, message):
    dashboard = bot.get_cog('Dashboard')
    return dashboard.prefixes_for(message) if dashboard else list(DEFAULT_PREFIXES)


bot = commands.Bot(command_prefix=get_prefix, intents=intents, help_command=None)


def public_servers():
    hidden = {s.strip() for s in os.getenv("HIDE_SERVER_IDS", "").split(",") if s.strip()}
    guilds = [g for g in bot.guilds if str(g.id) not in hidden]
    guilds.sort(key=lambda g: g.member_count or 0, reverse=True)
    return [
        {
            "name": g.name,
            "icon": g.icon.replace(size=128, format="png").url if g.icon else None,
            "members": g.member_count,
        }
        for g in guilds[:30]
    ]


def bot_profile():
    """Risk's public Discord profile, for the website's navbar, footer and cards."""
    me = bot.user
    if me is None:
        return None
    return {
        "id": str(me.id),
        "name": me.display_name,
        "username": me.name,
        "avatar": me.display_avatar.replace(size=256, format="png").url,
        "banner": me.banner.replace(size=1024).url if me.banner else None,
        "created": me.created_at.isoformat(),
        "commands": len({c.qualified_name for c in bot.walk_commands() if not c.hidden}),
        "prefixes": ["!", "?", ","],
    }


def music_status():
    """How many servers are playing music, and what (song, server name and the public vanity invite if the server has one)."""
    cog = bot.get_cog("Music")
    if cog is None or not hasattr(cog, "now_playing"):
        return {"servers": 0, "tracks": []}
    hidden = {s.strip() for s in os.getenv("HIDE_SERVER_IDS", "").split(",") if s.strip()}
    try:
        tracks = cog.now_playing(hidden)
    except Exception as e:  # the status page must never break because of music
        print(f"[status] music info failed: {e}")
        return {"servers": 0, "tracks": []}
    return {"servers": len(tracks), "tracks": tracks[:12]}


async def status_handler(request):
    latency = bot.latency
    online = bot.is_ready() and not math.isnan(latency) and not math.isinf(latency)
    data = {
        "online": online,
        "name": bot.user.name if bot.user else None,
        "latency_ms": round(latency * 1000) if online else None,
        "guilds": len(bot.guilds) if online else 0,
        "servers": public_servers() if online else [],
        "users": sum(g.member_count or 0 for g in bot.guilds) if online else 0,
        "profile": bot_profile(),
        "music": music_status() if online else {"servers": 0, "tracks": []},
    }
    return web.json_response(data, headers={"Access-Control-Allow-Origin": "*"})


async def dashboard_handler(request):
    dashboard = bot.get_cog('Dashboard')
    if dashboard is None:
        return web.json_response({"error": "The dashboard isn't loaded yet."}, status=503)
    return await dashboard.handle(request)


async def owner_handler(request):
    control = bot.get_cog('OwnerControl')
    if control is None:
        return web.json_response({"error": "The owner API isn't loaded yet."}, status=503)
    return await control.handle(request)


async def shoppex_handler(request):
    keys = bot.get_cog('VIPKeys')
    if keys is None:
        return web.json_response({"error": "VIP keys aren't loaded yet."}, status=503)
    return await keys.handle_webhook(request)


async def shoppex_ping(request):
    return web.json_response({"ok": True, "service": "Risk VIP keys"})


async def shoppex_deliver_handler(request):
    keys = bot.get_cog('VIPKeys')
    if keys is None:
        return web.json_response({"error": "VIP keys aren't loaded yet."}, status=503)
    return await keys.handle_deliver(request)


async def start_status_server():
    app = web.Application(client_max_size=8 * 1024 * 1024)
    app.router.add_route('*', '/dash/{tail:.*}', dashboard_handler)
    app.router.add_route('*', '/owner/{tail:.*}', owner_handler)
    app.router.add_post('/shoppex/webhook', shoppex_handler)
    app.router.add_post('/shoppex/deliver', shoppex_deliver_handler)
    # A plain GET/HEAD answers "ok" so Shoppex's URL check (and a browser) can see the address is alive.
    app.router.add_get('/shoppex/deliver', shoppex_ping)
    app.router.add_get('/shoppex/webhook', shoppex_ping)
    app.router.add_get('/', status_handler)
    app.router.add_get('/status', status_handler)
    runner = web.AppRunner(app)
    await runner.setup()
    await web.TCPSite(runner, '0.0.0.0', STATUS_PORT).start()
    print(f'Status page listening on 0.0.0.0:{STATUS_PORT}')


_last_node_warning = 0.0


def quiet_node_errors(loop, context):
    """Pomice retries a dropped Lavalink node in a background task that nothing awaits,
    so every failed attempt ends in a 'Task exception was never retrieved' traceback.
    Report those once a minute instead of letting them flood the console."""
    global _last_node_warning
    error = context.get("exception")
    if pomice is not None and isinstance(
        error, (pomice.NodeConnectionFailure, pomice.NodeRestException, pomice.NoNodesAvailable)
    ):
        now = time.monotonic()
        if now - _last_node_warning > 60:
            _last_node_warning = now
            print(f"[lavalink] node dropped ({error}) - pomice retries it in the background")
        return
    loop.default_exception_handler(context)


@bot.event
async def setup_hook():
    # the node retry tasks have no awaiting caller, so catch them here
    asyncio.get_running_loop().set_exception_handler(quiet_node_errors)
    await start_status_server()


bot.load_errors = {}


@bot.command(name='cogstatus', aliases=['loaded'])
@commands.is_owner()
async def cogstatus(ctx):
    files = sorted(f[:-3] for f in os.listdir(COGS_DIR) if f.endswith('.py')) if os.path.isdir(COGS_DIR) else []
    loaded = [f for f in files if f'cogs.{f}' in bot.extensions]
    missing = [f for f in files if f not in loaded]
    lines = [f'{len(loaded)} of {len(files)} cog files loaded, {len(bot.commands)} commands.']
    for name in missing:
        lines.append(f'Not loaded: {name} - {bot.load_errors.get(name + ".py", "no error recorded")}')
    for name in ('streams', 'vip', 'vip_plus', 'staff', 'owner_control', 'status_page', 'dashboard'):
        if name not in files:
            lines.append(f'Missing file: cogs/{name}.py was not uploaded to this host.')
    await ctx.reply('\n'.join(lines)[:1900], mention_author=False)


@bot.event
async def on_ready():
    print(f'Logged in as {bot.user.name} (ID: {bot.user.id})')
    print('------')

    if not os.path.isdir(COGS_DIR):
        print(f'No cogs directory at {COGS_DIR}, skipping extension loading')
        return

    for filename in sorted(os.listdir(COGS_DIR)):
        if filename.endswith('.py'):
            ext = f'cogs.{filename[:-3]}'
            if ext in bot.extensions:
                continue
            try:
                await bot.load_extension(ext)
                print(f'Loaded extension: {filename}')
            except Exception as e:
                bot.load_errors[filename] = f'{type(e).__name__}: {e}'
                print(f'Failed to load extension {filename}: {e}')

    if not getattr(bot, 'commands_synced', False):
        bot.commands_synced = True
        try:
            synced = await bot.tree.sync()
            print(f'Synced {len(synced)} slash command(s)')
        except Exception as e:
            print(f'Slash command sync failed: {e}')


@bot.event
async def on_command_error(ctx, error):
    if isinstance(error, (commands.CommandNotFound, Silent)):
        return
    if ctx.command is not None and ctx.command.has_error_handler():
        return
    if ctx.cog is not None and ctx.cog.has_error_handler():
        return
    if await explain_error(ctx, error):
        return
    traceback.print_exception(type(error), error, error.__traceback__)


@bot.command()
async def ping(ctx):
    """Check the bot's latency."""
    await ctx.send(f'Pong! 🏓 {round(bot.latency * 1000)}ms')


if __name__ == "__main__":
    bot.run(TOKEN)
