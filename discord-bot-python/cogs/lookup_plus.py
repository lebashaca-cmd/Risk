"""activity (what someone is doing in Discord), anime (look one up or find it from a screenshot) and search (a web search).

`activity` needs the presence intent: set PRESENCE_INTENT=1 in the bot's environment and turn on "Presence Intent" in the
Discord developer portal. `anime` uses the free Jikan (MyAnimeList) and trace.moe services; `search` uses DuckDuckGo."""
import html
import re
from datetime import timedelta
from urllib.parse import parse_qs, quote_plus, urlparse

import aiohttp
import discord
from discord.ext import commands

from utils.helpers import ModError, human_duration
from utils.ui import Card, clip, deliver, role_color

AGENT = {"User-Agent": "Mozilla/5.0 (compatible; RiskBot/1.0; +https://risk-site.xyz)"}
TIMEOUT = aiohttp.ClientTimeout(total=15)
IMAGE_EXT = (".png", ".jpg", ".jpeg", ".gif", ".webp")


def clock(seconds):
    seconds = max(0, int(seconds))
    m, s = divmod(seconds, 60)
    h, m = divmod(m, 60)
    return f"{h}:{m:02d}:{s:02d}" if h else f"{m}:{s:02d}"


def bar(done, total, width=14):
    if not total:
        return ""
    filled = max(0, min(width, round(width * done / total)))
    return "▰" * filled + "▱" * (width - filled)


class LookupPlus(commands.Cog):
    """Activity, anime and web search."""

    def __init__(self, bot):
        self.bot = bot

    # ------------------------------------------------------------------ activity
    @commands.command(name="activity", aliases=["act", "presence", "playing"])
    @commands.guild_only()
    async def activity(self, ctx, member: discord.Member = None):
        """Shows what someone is doing right now: the game, song, stream or status. Usage: !activity @user"""
        member = member or ctx.author
        if not getattr(self.bot.intents, "presences", False):
            raise ModError("I can't see activities yet. The bot owner needs to set `PRESENCE_INTENT=1` and turn on the Presence Intent in the Discord developer portal.")
        card = Card(accent=role_color(member))
        card.head(member.display_name, f"@{member.name}", member.display_avatar.replace(size=256).url)
        devices = [name for name, status in (("Desktop", member.desktop_status), ("Mobile", member.mobile_status), ("Web", member.web_status)) if str(status) != "offline"]
        status = {"online": "Online", "idle": "Idle", "dnd": "Do not disturb", "offline": "Offline", "invisible": "Offline"}.get(str(member.status), str(member.status).title())
        card.facts([("Status", status), ("On", ", ".join(devices))])
        if not member.activities:
            card.sep()
            card.text("Not doing anything Discord can see right now.")
        links = []
        image = None
        for act in member.activities:
            card.sep()
            if isinstance(act, discord.CustomActivity):
                text = " ".join(x for x in (str(act.emoji) if act.emoji else "", act.name or "") if x)
                card.text(f"**Custom status**\n{text or 'None'}")
            elif isinstance(act, discord.Spotify):
                lines = [f"**Listening to Spotify**", f"**{clip(act.title, 100)}**", f"by {clip(', '.join(act.artists), 120)}", f"on {clip(act.album, 100)}"]
                elapsed = (discord.utils.utcnow() - act.start).total_seconds()
                total = act.duration.total_seconds()
                lines.append(f"`{clock(elapsed)}` {bar(elapsed, total)} `{clock(total)}`")
                card.text("\n".join(lines))
                image = image or act.album_cover_url
                links.append(("Open on Spotify", act.track_url))
            elif isinstance(act, discord.Streaming):
                lines = [f"**Streaming on {act.platform or 'a platform'}**", f"**{clip(act.name, 100)}**"]
                if act.game:
                    lines.append(f"Playing {act.game}")
                card.text("\n".join(lines))
                links.append(("Watch the stream", act.url))
            else:
                kind = {discord.ActivityType.playing: "Playing", discord.ActivityType.listening: "Listening to",
                        discord.ActivityType.watching: "Watching", discord.ActivityType.competing: "Competing in"}.get(act.type, "Doing")
                lines = [f"**{kind} {clip(act.name, 100)}**"]
                for extra in (getattr(act, "details", None), getattr(act, "state", None)):
                    if extra:
                        lines.append(clip(extra, 150))
                start = getattr(act, "start", None)
                if start:
                    lines.append(f"For {human_duration(int((discord.utils.utcnow() - start).total_seconds()))}")
                card.text("\n".join(lines))
                image = image or getattr(act, "large_image_url", None)
        if image:
            card.gallery(image)
        card.links(*links[:3])
        fallback = discord.Embed(title=f"{member.display_name}'s activity", description=", ".join(a.name for a in member.activities if getattr(a, "name", None)) or "Nothing right now.")
        await deliver(ctx, card, fallback, reply=True)

    # ------------------------------------------------------------------ anime
    @staticmethod
    def image_from(ctx, text):
        for attachment in ctx.message.attachments:
            if (attachment.content_type or "").startswith("image") or attachment.filename.lower().endswith(IMAGE_EXT):
                return attachment.url
        ref = ctx.message.reference
        resolved = ref.resolved if ref and isinstance(ref.resolved, discord.Message) else None
        if resolved:
            for attachment in resolved.attachments:
                if (attachment.content_type or "").startswith("image") or attachment.filename.lower().endswith(IMAGE_EXT):
                    return attachment.url
            for embed in resolved.embeds:
                if embed.image and embed.image.url:
                    return embed.image.url
                if embed.thumbnail and embed.thumbnail.url:
                    return embed.thumbnail.url
        match = re.search(r"https?://\S+", text or "")
        if match and (match.group(0).lower().split("?")[0].endswith(IMAGE_EXT) or "cdn.discordapp" in match.group(0) or "media.discordapp" in match.group(0)):
            return match.group(0)
        return None

    @commands.command(name="anime", aliases=["animesearch", "whatanime"])
    @commands.cooldown(1, 6, commands.BucketType.user)
    async def anime(self, ctx, *, query: str = None):
        """Looks up an anime by name, or finds which anime a screenshot is from. Usage: !anime Frieren, or attach or reply to a screenshot"""
        image = self.image_from(ctx, query)
        if image:
            async with ctx.typing():
                await self.identify(ctx, image)
            return
        if not query:
            raise ModError(f"Give me an anime name, or attach (or reply to) a screenshot. Example: `{ctx.clean_prefix}anime Cowboy Bebop`")
        async with ctx.typing():
            await self.lookup(ctx, query)

    async def jikan(self, session, query):
        async with session.get("https://api.jikan.moe/v4/anime", params={"q": query, "limit": 1, "sfw": "true"}) as response:
            if response.status != 200:
                raise aiohttp.ClientError(f"jikan {response.status}")
            items = (await response.json()).get("data") or []
        if not items:
            return None
        a = items[0]
        title = a.get("title_english") or a.get("title")
        return {
            "title": title, "alt": a.get("title") if a.get("title") != title else None, "kind": a.get("type"), "year": a.get("year"),
            "synopsis": (a.get("synopsis") or "").replace("[Written by MAL Rewrite]", "").strip(),
            "image": ((a.get("images") or {}).get("jpg") or {}).get("large_image_url"),
            "score": a.get("score"), "votes": a.get("scored_by"), "rank": a.get("rank"), "popularity": a.get("popularity"),
            "episodes": a.get("episodes"), "status": a.get("status"), "aired": (a.get("aired") or {}).get("string"),
            "studios": ", ".join(x["name"] for x in a.get("studios", [])), "source": a.get("source"), "rating": a.get("rating"),
            "genres": ", ".join(g["name"] for g in a.get("genres", []) + a.get("themes", [])),
            "url": a.get("url"), "trailer": (a.get("trailer") or {}).get("url"), "credit": "MyAnimeList",
        }

    async def anilist(self, session, query):
        graphql = """query ($q: String) { Media(search: $q, type: ANIME, isAdult: false, sort: SEARCH_MATCH) {
            title { romaji english } format seasonYear description(asHtml: false) coverImage { large } averageScore popularity episodes status source
            startDate { year month day } endDate { year month day } genres studios(isMain: true) { nodes { name } } siteUrl trailer { id site } } }"""
        async with session.post("https://graphql.anilist.co", json={"query": graphql, "variables": {"q": query}}) as response:
            if response.status == 404:
                return None
            if response.status != 200:
                raise aiohttp.ClientError(f"anilist {response.status}")
            media = ((await response.json()).get("data") or {}).get("Media")
        if not media:
            return None
        names = media.get("title") or {}
        title = names.get("english") or names.get("romaji")

        def day(d):
            return f"{d['year']}-{d['month'] or 1:02d}-{d['day'] or 1:02d}" if d and d.get("year") else None
        start, end = day(media.get("startDate")), day(media.get("endDate"))
        trailer = media.get("trailer") or {}
        return {
            "title": title, "alt": names.get("romaji") if names.get("romaji") != title else None, "kind": media.get("format"), "year": media.get("seasonYear"),
            "synopsis": re.sub(r"<[^>]+>", "", (media.get("description") or "").replace("<br>", "\n")).strip(),
            "image": (media.get("coverImage") or {}).get("large"),
            "score": (media["averageScore"] / 10) if media.get("averageScore") else None, "votes": None, "rank": None, "popularity": media.get("popularity"),
            "episodes": media.get("episodes"), "status": (media.get("status") or "").replace("_", " ").title() or None,
            "aired": f"{start} to {end}" if start and end else start, "studios": ", ".join(n["name"] for n in (media.get("studios") or {}).get("nodes", [])),
            "source": (media.get("source") or "").replace("_", " ").title() or None, "rating": None, "genres": ", ".join(media.get("genres") or []),
            "url": media.get("siteUrl"), "trailer": f"https://www.youtube.com/watch?v={trailer['id']}" if trailer.get("site") == "youtube" and trailer.get("id") else None,
            "credit": "AniList",
        }

    async def lookup(self, ctx, query):
        found, reached = None, False
        async with aiohttp.ClientSession(headers=AGENT, timeout=aiohttp.ClientTimeout(total=10)) as session:
            for source in (self.jikan, self.anilist):  # if one is blocked or slow on this host, try the other
                try:
                    found = await source(session, query)
                    reached = True
                except (aiohttp.ClientError, TimeoutError):
                    continue
                if found:
                    break
        if not reached:
            raise ModError("I couldn't reach any anime database from here. Try again later.")
        if not found:
            raise ModError(f"I couldn't find an anime called **{clip(query, 60)}**.")
        a = found
        sub = " · ".join(x for x in (a["alt"], a["kind"], a["year"] and str(a["year"])) if x)
        card = Card(accent=role_color(ctx.guild.me) if ctx.guild else None)
        card.head(a["title"], sub or None, a["image"])
        card.sep()
        score = a["score"]
        card.facts([
            ("Score", (f"{score:g}/10" + (f" ({a['votes']:,} votes)" if a["votes"] else "")) if score else None),
            ("Rank", f"#{a['rank']:,}" if a["rank"] else None),
            ("Popularity", f"#{a['popularity']:,}" if a["popularity"] else None),
            ("Episodes", a["episodes"] or "Unknown"),
            ("Status", a["status"]), ("Aired", a["aired"]), ("Studio", a["studios"]), ("Source", a["source"]), ("Rating", a["rating"]), ("Genres", a["genres"]),
        ])
        card.sep()
        card.text(clip(a["synopsis"] or "No synopsis yet.", 900))
        card.foot(f"From {a['credit']}")
        card.links((a["credit"], a["url"]), ("Trailer", a["trailer"]))
        fallback = discord.Embed(title=a["title"], url=a["url"], description=clip(a["synopsis"] or "No synopsis yet.", 800))
        if a["image"]:
            fallback.set_thumbnail(url=a["image"])
        await deliver(ctx, card, fallback, reply=True)

    async def identify(self, ctx, image_url):
        try:
            async with aiohttp.ClientSession(headers=AGENT, timeout=aiohttp.ClientTimeout(total=30)) as session:
                async with session.get("https://api.trace.moe/search", params={"anilistInfo": "1", "cutBorders": "1", "url": image_url}) as response:
                    if response.status == 429:
                        raise ModError("The screenshot finder is busy. Try again in a minute.")
                    if response.status != 200:
                        raise ModError("The screenshot finder couldn't read that image.")
                    data = await response.json()
        except (aiohttp.ClientError, TimeoutError):
            raise ModError("I couldn't reach the screenshot finder from here. Try again later.")
        results = data.get("result") or []
        if not results:
            raise ModError("I couldn't match that image to any anime.")
        best = results[0]
        info = best.get("anilist") or {}
        names = info.get("title") or {}
        title = names.get("english") or names.get("romaji") or best.get("filename") or "Unknown anime"
        similarity = best.get("similarity", 0) * 100
        sure = similarity >= 90
        card = Card(accent=role_color(ctx.guild.me) if ctx.guild else None)
        card.head(title, (names.get("romaji") if names.get("romaji") != title else None) or "Best match for your screenshot", None)
        if best.get("image"):
            card.gallery(best["image"] + "&size=l" if "?" in best["image"] else best["image"])
        card.sep()
        card.facts([
            ("Match", f"{similarity:.1f}%" + ("" if sure else " (low, so it may be wrong)")),
            ("Episode", best.get("episode") if best.get("episode") is not None else None),
            ("Scene at", clock(best["from"]) if best.get("from") is not None else None),
            ("Adult", "Yes" if info.get("isAdult") else None),
        ])
        links = []
        if info.get("id"):
            links.append(("AniList", f"https://anilist.co/anime/{info['id']}"))
            if info.get("idMal"):
                links.append(("MyAnimeList", f"https://myanimelist.net/anime/{info['idMal']}"))
        if best.get("video"):
            links.append(("Preview clip", best["video"] + ("&size=l" if "?" in best["video"] else "")))
        card.links(*links)
        card.foot("Found with trace.moe")
        fallback = discord.Embed(title=title, description=f"Match {similarity:.1f}%, episode {best.get('episode')}")
        await deliver(ctx, card, fallback, reply=True)

    # ------------------------------------------------------------------ search
    @commands.command(name="search", aliases=["google", "g", "web", "ddg"])
    @commands.cooldown(1, 5, commands.BucketType.user)
    async def search(self, ctx, *, query: str):
        """Searches the web and shows the top results. Usage: !search how do volcanoes form"""
        query = query.strip()
        if not query or len(query) > 200:
            raise ModError("Search for something up to 200 characters long.")
        safe = not (isinstance(ctx.channel, discord.TextChannel) and ctx.channel.is_nsfw())
        async with ctx.typing():
            results = await self.web(query, safe)
        google = f"https://www.google.com/search?q={quote_plus(query)}"
        duck = f"https://duckduckgo.com/?q={quote_plus(query)}"
        card = Card(accent=role_color(ctx.guild.me) if ctx.guild else None)
        card.head(clip(query, 120), "Web search" + (" · safe search on" if safe else ""))
        card.sep()
        if results:
            for title, url, snippet in results[:5]:
                host = urlparse(url).netloc.removeprefix("www.")
                card.text(f"**[{clip(title, 90)}]({url})**\n-# {host}\n{clip(snippet, 200)}" if snippet else f"**[{clip(title, 90)}]({url})**\n-# {host}")
        else:
            card.text("No results from here. Try the buttons below to search in your browser.")
        card.links(("Google", google), ("DuckDuckGo", duck))
        fallback = discord.Embed(title=f"Search: {clip(query, 200)}", description="\n".join(f"[{t}]({u})" for t, u, _ in results[:5]) or f"[Google]({google})")
        await deliver(ctx, card, fallback, reply=True)

    async def web(self, query, safe):
        """Top results from DuckDuckGo as (title, url, snippet). Returns an empty list if it can't be reached."""
        try:
            async with aiohttp.ClientSession(headers=AGENT, timeout=TIMEOUT) as session:
                async with session.post("https://html.duckduckgo.com/html/", data={"q": query, "kp": "1" if safe else "-2"}) as response:
                    if response.status != 200:
                        return []
                    page = await response.text()
        except (aiohttp.ClientError, TimeoutError):
            return []
        results = []
        for block in re.split(r'<div class="result[ "]', page)[1:]:
            link = re.search(r'class="result__a"[^>]*href="([^"]+)"[^>]*>(.*?)</a>', block, re.S)
            if not link:
                continue
            url = html.unescape(link.group(1))
            if url.startswith("//"):
                url = "https:" + url
            if "uddg=" in url:
                url = parse_qs(urlparse(url).query).get("uddg", [url])[0]
            if "duckduckgo.com/y.js" in url or not url.startswith("http"):
                continue  # ads
            title = html.unescape(re.sub(r"<[^>]+>", "", link.group(2))).strip()
            snippet = re.search(r'class="result__snippet"[^>]*>(.*?)</a>', block, re.S)
            text = html.unescape(re.sub(r"<[^>]+>", "", snippet.group(1))).strip() if snippet else ""
            results.append((title, url, text))
            if len(results) >= 5:
                break
        return results


async def setup(bot):
    await bot.add_cog(LookupPlus(bot))
