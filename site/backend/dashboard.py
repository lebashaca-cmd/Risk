"""Discord sign-in and the proxy that lets server managers change Risk's settings.

Flow: /api/auth/login sends the visitor to Discord, /api/auth/callback trades the code for a token,
reads who they are and which servers they manage, then throws the token away. After that the
browser only holds a random session cookie. Settings calls are forwarded to the bot with a shared
key, and the bot checks the person's permissions in that server again.
"""
import asyncio
import hmac
import json
import re
import secrets
import time
from urllib.parse import quote, urlencode, urlsplit

import aiohttp
from aiohttp import web

SESSION_TTL = 6 * 3600
OAUTH_TTL = 600
MAX_SESSIONS = 2000
MANAGE_GUILD = 0x20
ADMINISTRATOR = 0x8
SECTIONS = {"general", "welcome", "logs", "levels", "automod", "community", "commands", "responders", "customcmds", "announcements", "music", "vip"}
PROFILE_MAX = 7_500_000
SESSION_COOKIE = "risk_session"
NEXT_COOKIE = "risk_next"
STAFF_BODY_MAX = 100_000
STATE_COOKIE = "risk_oauth"
PRESENCE_TTL = 20
PRICES_TTL = 30
ACCOUNT_TTL = 30
BADGES = (
    (1, "Discord Staff"), (2, "Partnered Server Owner"), (4, "HypeSquad Events"), (8, "Bug Hunter"),
    (64, "HypeSquad Bravery"), (128, "HypeSquad Brilliance"), (256, "HypeSquad Balance"), (512, "Early Supporter"),
    (16384, "Bug Hunter Gold"), (131072, "Early Verified Bot Developer"), (262144, "Moderator Programs Alumni"), (4194304, "Active Developer"),
)
LOGIN_REASONS = {"denied", "secret", "redirect", "expired", "busy", "blocked", "unreachable", "helper", "failed"}
USER_AGENT = {"User-Agent": "DiscordBot (https://github.com/lebashaca-cmd/Risk, 1.0)"}


class Session:
    __slots__ = ("user", "guilds", "expires", "account", "owner")

    def __init__(self, user, guilds):
        self.user = user
        self.guilds = guilds
        self.account = None
        self.owner = None  # None: not asked yet, True/False once the bot has said
        self.expires = time.time() + SESSION_TTL


class Dashboard:
    def __init__(self, settings, env):
        self.settings = settings
        self.sessions = {}
        self.presence = {}
        self.prices = None
        self.page_cache = None
        self.client_secret = env("DISCORD_CLIENT_SECRET")
        self.key = env("DASHBOARD_KEY")
        self.site_url = env("SITE_URL").rstrip("/")
        self.discord_api = env("DISCORD_API", "https://discord.com/api/v10").rstrip("/")
        explicit = env("BOT_API_URL").rstrip("/")
        if explicit:
            self.bot_api = explicit
        else:
            parts = urlsplit(settings.status_url)
            self.bot_api = f"{parts.scheme}://{parts.netloc}" if parts.scheme and parts.netloc else ""

    @property
    def enabled(self):
        return bool(self.settings.client_id.isdigit() and len(self.key) >= 16 and self.bot_api)

    # Helpers
    def origin(self, request):
        if self.settings.dashboard_host:
            if self.settings.trust_proxy or request.scheme == "https":
                return f"https://{self.settings.dashboard_host}"
            return f"http://{request.host}"
        if self.site_url:
            return self.site_url
        proto = request.headers.get("X-Forwarded-Proto", "").split(",")[0].strip() if self.settings.trust_proxy else ""
        host = request.headers.get("X-Forwarded-Host", "").split(",")[0].strip() if self.settings.trust_proxy else ""
        return f"{proto or request.scheme}://{host or request.host}"

    def on_dashboard_host(self, request):
        host = request.headers.get("X-Forwarded-Host", "") if self.settings.trust_proxy else ""
        return (host.split(",")[0].strip() or request.host).split(":")[0].lower() == self.settings.dashboard_host

    def secure(self, request):
        return self.origin(request).startswith("https://")

    def purge(self):
        now = time.time()
        for sid in [s for s, v in self.sessions.items() if v.expires < now]:
            self.sessions.pop(sid, None)
        while len(self.sessions) >= MAX_SESSIONS:
            self.sessions.pop(next(iter(self.sessions)))

    def current(self, request):
        sid = request.cookies.get(SESSION_COOKIE, "")
        session = self.sessions.get(sid)
        if session is None or session.expires < time.time():
            self.sessions.pop(sid, None)
            return None, None
        return sid, session

    def require(self, request):
        if not self.enabled:
            raise web.HTTPServiceUnavailable(reason="The dashboard isn't set up on this site yet.")
        sid, session = self.current(request)
        if session is None:
            raise web.HTTPUnauthorized(reason="Sign in with Discord to continue.")
        return sid, session

    def check_write(self, request):
        """Blocks cross-site form posts: a custom header plus a matching Origin."""
        if request.headers.get("X-Requested-With") != "risk":
            raise web.HTTPForbidden(reason="Missing request header.")
        origin = request.headers.get("Origin")
        if origin and origin.rstrip("/") != self.origin(request):
            raise web.HTTPForbidden(reason="Request came from another site.")

    @staticmethod
    def reply(payload, status=200):
        return web.json_response(payload, status=status, headers={"Cache-Control": "no-store"})

    def set_cookie(self, request, response, name, value, max_age):
        response.set_cookie(name, value, max_age=max_age, httponly=True, secure=self.secure(request), samesite="Lax", path="/")

    # Sign in
    async def login(self, request):
        if not self.enabled:
            raise web.HTTPServiceUnavailable(reason="The dashboard isn't set up on this site yet.")
        host = self.settings.dashboard_host
        staff = request.query.get("next") == "/staff"
        if host and not self.on_dashboard_host(request):
            raise web.HTTPFound(f"https://{host}/api/auth/login" + ("?next=%2Fstaff" if staff else ""))
        state = secrets.token_urlsafe(24)
        query = urlencode({
            "client_id": self.settings.client_id,
            "redirect_uri": f"{self.origin(request)}/api/auth/callback",
            "response_type": "code",
            "scope": "identify guilds",
            "state": state,
        })
        response = web.HTTPFound(f"https://discord.com/oauth2/authorize?{query}")
        self.set_cookie(request, response, STATE_COOKIE, state, OAUTH_TTL)
        if staff:
            self.set_cookie(request, response, NEXT_COOKIE, "staff", OAUTH_TTL)
        else:
            response.del_cookie(NEXT_COOKIE, path="/")
        return response

    async def callback(self, request):
        if not self.enabled:
            raise web.HTTPServiceUnavailable(reason="The dashboard isn't set up on this site yet.")
        expected = request.cookies.get(STATE_COOKIE, "")
        given = request.query.get("state", "")
        code = request.query.get("code", "")
        if request.query.get("error") or not code or not expected or not hmac.compare_digest(expected, given):
            return self.back(request, "denied")
        redirect_uri = f"{self.origin(request)}/api/auth/callback"
        user, guilds, reason = await self.lookup_via_bot(request, code, redirect_uri)
        if reason == "helper" and self.client_secret:
            user, guilds, reason = await self.lookup_directly(request, code, redirect_uri)
        if reason:
            return self.back(request, reason)
        if not isinstance(user, dict) or not isinstance(guilds, list) or not str(user.get("id", "")).isdigit():
            print("[dashboard] Discord's profile or server list had an unexpected shape", flush=True)
            return self.back(request, "failed")

        manageable = {}
        for guild in guilds:
            try:
                perms = int(guild.get("permissions", 0))
            except (TypeError, ValueError):
                continue
            if guild.get("owner") or perms & (ADMINISTRATOR | MANAGE_GUILD):
                gid = str(guild.get("id", ""))
                if gid.isdigit():
                    icon = guild.get("icon")
                    manageable[gid] = {"id": gid, "name": str(guild.get("name", ""))[:100], "icon": f"https://cdn.discordapp.com/icons/{gid}/{icon}.png?size=128" if isinstance(icon, str) and icon.replace("_", "").isalnum() else None}
        avatar = user.get("avatar")
        profile = {
            "id": user["id"],
            "name": str(user.get("global_name") or user.get("username") or "Member")[:60],
            "avatar": f"https://cdn.discordapp.com/avatars/{user['id']}/{avatar}.png?size=64" if isinstance(avatar, str) and avatar.replace("_", "").isalnum() else None,
            **self.extras(user, avatar),
        }
        self.purge()
        sid = secrets.token_urlsafe(32)
        self.sessions[sid] = Session(profile, manageable)
        response = web.HTTPFound("/staff" if request.cookies.get(NEXT_COOKIE) == "staff" else self.home())
        self.set_cookie(request, response, SESSION_COOKIE, sid, SESSION_TTL)
        response.del_cookie(STATE_COOKIE, path="/")
        response.del_cookie(NEXT_COOKIE, path="/")
        return response

    async def lookup_via_bot(self, request, code, redirect_uri):
        """Lets the bot's host talk to Discord, in case this host's address is blocked by Discord's firewall."""
        status, payload = await self.ask_bot(request, "POST", "oauth", body={"code": code, "redirect_uri": redirect_uri})
        if status != 200:
            print(f"[dashboard] Bot sign-in helper answered {status}: {str(payload.get('error'))[:200]}", flush=True)
            return None, None, "helper" if status in (401, 503) else "unreachable" if status == 502 else "failed"
        if payload.get("ok") is not True:
            reason = payload.get("reason")
            return None, None, reason if reason in LOGIN_REASONS else "failed"
        return payload.get("user"), payload.get("guilds"), None

    async def lookup_directly(self, request, code, redirect_uri):
        session = request.app["session"]
        token = None
        user = guilds = None
        try:
            async with session.post(
                f"{self.discord_api}/oauth2/token",
                data={"client_id": self.settings.client_id, "client_secret": self.client_secret, "grant_type": "authorization_code", "code": code, "redirect_uri": redirect_uri},
                headers=USER_AGENT,
                timeout=aiohttp.ClientTimeout(total=10),
            ) as resp:
                if resp.status != 200:
                    return None, None, await self.explain(resp, "token exchange")
                token = (await resp.json(content_type=None)).get("access_token")
            if not isinstance(token, str):
                print("[dashboard] Discord's token answer had no access_token", flush=True)
                return None, None, "failed"
            headers = {"Authorization": f"Bearer {token}", **USER_AGENT}
            async with session.get(f"{self.discord_api}/users/@me", headers=headers, timeout=aiohttp.ClientTimeout(total=10)) as resp:
                if resp.status != 200:
                    return None, None, await self.explain(resp, "profile lookup")
                user = await resp.json(content_type=None)
            async with session.get(f"{self.discord_api}/users/@me/guilds", headers=headers, timeout=aiohttp.ClientTimeout(total=10)) as resp:
                if resp.status != 200:
                    return None, None, await self.explain(resp, "server list lookup")
                guilds = await resp.json(content_type=None)
        except (aiohttp.ClientError, asyncio.TimeoutError, ValueError) as error:
            print(f"[dashboard] Couldn't reach Discord: {type(error).__name__}: {str(error)[:200]}", flush=True)
            return None, None, "unreachable"
        finally:
            if token:
                asyncio.create_task(self.revoke(session, token))
        return user, guilds, None

    async def explain(self, resp, step):
        """Logs what Discord answered (never secrets) and turns it into a short reason code for the page."""
        try:
            raw = (await resp.text())[:300]
        except (aiohttp.ClientError, asyncio.TimeoutError):
            raw = ""
        print(f"[dashboard] Discord {step} answered {resp.status}: {raw!r}", flush=True)
        try:
            body = json.loads(raw)
        except ValueError:
            body = None
        error = body.get("error") if isinstance(body, dict) else None
        detail = str(body.get("error_description", "")) if isinstance(body, dict) else ""
        if body is None and resp.status in (403, 429, 503):
            return "blocked"
        if resp.status == 429:
            return "busy"
        if step == "token exchange":
            if resp.status == 401 or error == "invalid_client":
                return "secret"
            if error == "invalid_grant":
                return "redirect" if "redirect_uri" in detail else "expired"
        return "failed"

    def home(self):
        return "/" if self.settings.dashboard_host else "/dashboard"

    def back(self, request, reason):
        base = "/staff" if request.cookies.get(NEXT_COOKIE) == "staff" else self.home()
        response = web.HTTPFound(f"{base}?login={reason}")
        response.del_cookie(STATE_COOKIE, path="/")
        response.del_cookie(NEXT_COOKIE, path="/")
        return response

    async def revoke(self, session, token):
        try:
            await session.post(
                f"{self.discord_api}/oauth2/token/revoke",
                data={"client_id": self.settings.client_id, "client_secret": self.client_secret, "token": token},
                headers=USER_AGENT,
                timeout=aiohttp.ClientTimeout(total=10),
            )
        except (aiohttp.ClientError, asyncio.TimeoutError):
            pass

    @staticmethod
    def extras(user, avatar):
        """Optional profile details for the account bar. Everything is checked because it comes from outside."""
        def token(value):
            return value if isinstance(value, str) and value.replace("_", "").isalnum() and len(value) <= 64 else None
        uid = str(user["id"])
        banner = token(user.get("banner"))
        accent = user.get("accent_color")
        tag = None
        guild = user.get("primary_guild")
        if isinstance(guild, dict) and guild.get("identity_enabled") is not False and isinstance(guild.get("tag"), str) and guild["tag"].strip():
            gid, badge = guild.get("identity_guild_id"), token(guild.get("badge"))
            tag = {
                "text": guild["tag"].strip()[:4],
                "badge": f"https://cdn.discordapp.com/guild-tag-badges/{gid}/{badge}.png?size=32" if badge and isinstance(gid, str) and gid.isdigit() else None,
            }
        flags = user.get("public_flags")
        flags = flags if isinstance(flags, int) and not isinstance(flags, bool) else 0
        badges = [label for bit, label in BADGES if flags & bit]
        nitro = {1: "Nitro Classic", 2: "Nitro", 3: "Nitro Basic"}.get(user.get("premium_type"))
        username = user.get("username")
        return {
            "banner": f"https://cdn.discordapp.com/banners/{uid}/{banner}.png?size=600" if banner else None,
            "accent": f"#{accent:06x}" if isinstance(accent, int) and not isinstance(accent, bool) and 0 <= accent <= 0xFFFFFF else None,
            "username": str(username)[:40] if username else None,
            "tag": tag,
            "badges": badges,
            "nitro": nitro,
            "created": ((int(uid) >> 22) + 1420070400000) // 1000 if uid.isdigit() else None,
        }

    async def account(self, request):
        _, session = self.require(request)
        cached = session.account
        if cached and time.monotonic() - cached[0] < ACCOUNT_TTL:
            return self.reply(cached[1])
        status, payload = await self.ask_bot(request, "GET", "account", session.user["id"])
        if status == 200:
            session.account = (time.monotonic(), payload)
        return self.reply(payload, status)

    async def staff(self, request):
        """Carries the staff panel's requests to the bot. The bot decides who may do what: this only passes
        along who is signed in, so a person can never claim to be someone else."""
        method = request.method
        if method not in ("GET", "PUT", "POST"):
            raise web.HTTPMethodNotAllowed(method, ["GET", "PUT", "POST"])
        if method != "GET":
            self.check_write(request)
        _, session = self.require(request)
        action = request.match_info["action"]
        if method == "GET" and action not in ("me", "overview", "owner", "control"):
            raise web.HTTPNotFound(reason="Unknown staff request.")
        if method != "GET" and action not in ("prices", "vip", "ban", "unban", "roles", "control-commands", "control-blocked", "control-maintenance", "control-buttons", "control-notice", "control-incident-add", "control-incident-resolve", "control-incident-remove"):
            raise web.HTTPNotFound(reason="Unknown staff request.")
        body = None
        if method != "GET":
            if request.content_length is not None and request.content_length > STAFF_BODY_MAX:
                raise web.HTTPRequestEntityTooLarge(max_size=STAFF_BODY_MAX, actual_size=request.content_length)
            try:
                body = await request.json()
            except ValueError:
                raise web.HTTPBadRequest(reason="The request wasn't valid JSON.")
            if not isinstance(body, dict):
                raise web.HTTPBadRequest(reason="The request must be a JSON object.")
        status, payload = await self.ask_bot(request, method, f"staff/{action}", session.user["id"], body)
        return self.reply(payload, status)

    async def vip_prices(self, request):
        """Prices and checkout links the owners set in the staff panel (cached for a short while)."""
        cached = self.prices
        if cached and time.monotonic() - cached[0] < PRICES_TTL:
            return cached[1]
        if not self.enabled:
            return {}
        status, payload = await self.ask_bot(request, "GET", "prices", timeout=3)
        found = payload.get("prices") if status == 200 and isinstance(payload.get("prices"), dict) else {}
        clean = {}
        for plan, entry in found.items():
            if plan in ("basic", "lifetime", "white", "supreme") and isinstance(entry, dict):
                price, url = entry.get("price"), entry.get("url")
                clean[plan] = {
                    "price": price[:20] if isinstance(price, str) and price.strip() else None,
                    "url": url if isinstance(url, str) and url.startswith("https://") and len(url) <= 500 else None,
                }
        self.prices = (time.monotonic(), clean)
        return clean

    async def status_page(self, request):
        """The status page's own data from the bot, cleaned, cached for 20 seconds and kept as the last known copy."""
        cached = self.page_cache
        if cached and time.monotonic() - cached[0] < 20:
            return cached[1]
        empty = {"buttons": None, "notice": {"on": False, "level": "info", "text": ""}, "incidents": [], "usage": None, "uptime": None, "sinceSeconds": None}
        if not self.enabled:
            return empty
        status, payload = await self.ask_bot(request, "GET", "status-page", timeout=4)
        if status != 200 or not isinstance(payload, dict):
            return cached[1] if cached else empty
        clean = dict(empty)
        buttons = payload.get("buttons")
        if isinstance(buttons, list):
            clean["buttons"] = [
                {"label": str(b.get("label", ""))[:30], "url": b["url"], "style": b.get("style") if b.get("style") in ("primary", "quiet") else "quiet"}
                for b in buttons[:8]
                if isinstance(b, dict) and isinstance(b.get("url"), str) and re.fullmatch(r"https://\S{1,490}|/(?!/)\S{0,490}|\{(invite|site|docs|dashboard|vip|status)\}(/\S*)?", b["url"]) and str(b.get("label", "")).strip()
            ]
        notice = payload.get("notice")
        if isinstance(notice, dict) and notice.get("on") is True and isinstance(notice.get("text"), str):
            clean["notice"] = {"on": True, "level": notice.get("level") if notice.get("level") in ("info", "good", "warn", "bad") else "info", "text": notice["text"][:300]}
        incidents = payload.get("incidents")
        if isinstance(incidents, list):
            clean["incidents"] = [
                {"id": str(i.get("id", ""))[:20], "title": str(i.get("title", ""))[:80], "text": str(i.get("text", ""))[:500], "level": i.get("level") if i.get("level") in ("info", "good", "warn", "bad") else "info", "at": i.get("at") if isinstance(i.get("at"), int) else None, "resolved_at": i.get("resolved_at") if isinstance(i.get("resolved_at"), int) else None}
                for i in incidents[:10] if isinstance(i, dict)
            ]
        for key in ("usage", "uptime"):
            if isinstance(payload.get(key), dict):
                clean[key] = payload[key]
        if isinstance(payload.get("sinceSeconds"), int):
            clean["sinceSeconds"] = payload["sinceSeconds"]
        self.page_cache = (time.monotonic(), clean)
        return clean

    async def logout(self, request):
        self.check_write(request)
        sid, _ = self.current(request)
        self.sessions.pop(sid, None)
        response = self.reply({"ok": True})
        response.del_cookie(SESSION_COOKIE, path="/")
        return response

    # Bot calls
    async def ask_bot(self, request, method, path, user_id=None, body=None, timeout=10):
        headers = {"X-Dashboard-Key": self.key}
        if user_id:
            headers["X-Dashboard-User"] = user_id
        try:
            async with request.app["session"].request(method, f"{self.bot_api}/dash/{path}", headers=headers, json=body, allow_redirects=False, timeout=aiohttp.ClientTimeout(total=timeout)) as resp:
                try:
                    payload = await resp.json(content_type=None)
                except ValueError:
                    payload = None
                if not isinstance(payload, dict):
                    print(f"[dashboard] Bot answered {resp.status} with something that wasn't JSON", flush=True)
                    if resp.status == 404:
                        text = "The bot host doesn't have the dashboard yet. Upload the latest bot files (main.py and cogs/dashboard.py) and restart the bot."
                    elif resp.status >= 500:
                        text = "The bot hit an error. Check the bot's console for details."
                    else:
                        text = f"The bot sent an unexpected answer (status {resp.status})."
                    return 502, {"error": text}
                return resp.status, payload
        except (aiohttp.ClientError, asyncio.TimeoutError):
            return 502, {"error": "The bot is offline or restarting. Try again in a minute."}

    async def present_ids(self, request, ids):
        """Which of these server ids the bot is in, cached briefly."""
        key = tuple(sorted(ids))
        cached = self.presence.get(key)
        if cached and time.monotonic() - cached[0] < PRESENCE_TTL:
            return cached[1]
        status, payload = await self.ask_bot(request, "POST", "present", body={"ids": list(ids)})
        if status != 200:
            return None
        found = {g["id"] for g in payload.get("guilds", []) if isinstance(g, dict) and isinstance(g.get("id"), str)}
        if len(self.presence) > 200:
            self.presence.clear()
        self.presence[key] = (time.monotonic(), found)
        return found

    async def can_open(self, request, session, gid):
        """Managers open their own servers; the bot's owner opens any server the bot is in."""
        if gid in session.guilds:
            return True
        if session.owner is None:
            status, _ = await self.ask_bot(request, "GET", "owner/guilds", session.user["id"])
            if status == 200:
                session.owner = True
            elif status == 403:
                session.owner = False
        return session.owner is True

    def invite_for(self, guild_id):
        base = self.settings.invite()
        if not base:
            return None
        return f"{base}&guild_id={guild_id}&disable_guild_select=true" if "discord.com/oauth2/authorize" in base else base

    async def me(self, request):
        if not self.enabled:
            return self.reply({"enabled": False, "user": None, "guilds": []})
        _, session = self.current(request)
        if session is None:
            return self.reply({"enabled": True, "user": None, "guilds": []})
        ids = list(session.guilds)[:200]
        present = await self.present_ids(request, ids) if ids else set()
        guilds = []
        for gid in ids:
            info = session.guilds[gid]
            guilds.append({**info, "botPresent": None if present is None else gid in present, "invite": None if present is not None and gid in present else self.invite_for(gid)})
        guilds.sort(key=lambda g: (g["botPresent"] is not True, g["name"].lower()))
        payload = {"enabled": True, "user": session.user, "guilds": guilds, "botReachable": present is not None}
        if session.owner is not False:
            status, owned = await self.ask_bot(request, "GET", "owner/guilds", session.user["id"])
            if status == 200:
                session.owner = True
                mine = set(session.guilds)
                payload["botGuilds"] = [
                    {"id": g["id"], "name": g.get("name", ""), "icon": g.get("icon"), "members": g.get("members"), "botPresent": True, "invite": None}
                    for g in owned.get("guilds", []) if isinstance(g, dict) and isinstance(g.get("id"), str) and g["id"] not in mine
                ]
            elif status == 403:
                session.owner = False
        return self.reply(payload)

    async def guild_settings(self, request):
        _, session = self.require(request)
        gid = request.match_info["gid"]
        if not await self.can_open(request, session, gid):
            raise web.HTTPForbidden(reason="You don't manage that server.")
        status, payload = await self.ask_bot(request, "GET", f"guild/{gid}", session.user["id"])
        return self.reply(payload, status)

    async def save_section(self, request):
        self.check_write(request)
        _, session = self.require(request)
        gid, section = request.match_info["gid"], request.match_info["section"]
        if not await self.can_open(request, session, gid):
            raise web.HTTPForbidden(reason="You don't manage that server.")
        if section not in SECTIONS:
            raise web.HTTPNotFound(reason="Unknown settings section.")
        if request.content_length is not None and request.content_length > 1_000_000:
            raise web.HTTPRequestEntityTooLarge(max_size=1_000_000, actual_size=request.content_length)
        try:
            body = await request.json()
        except ValueError:
            raise web.HTTPBadRequest(reason="The request wasn't valid JSON.")
        if not isinstance(body, dict):
            raise web.HTTPBadRequest(reason="The request must be a JSON object.")
        status, payload = await self.ask_bot(request, "PUT", f"guild/{gid}/{quote(section)}", session.user["id"], body)
        return self.reply(payload, status)

    async def save_profile(self, request):
        self.check_write(request)
        _, session = self.require(request)
        gid = request.match_info["gid"]
        if not await self.can_open(request, session, gid):
            raise web.HTTPForbidden(reason="You don't manage that server.")
        if request.content_length is not None and request.content_length > PROFILE_MAX:
            raise web.HTTPRequestEntityTooLarge(max_size=PROFILE_MAX, actual_size=request.content_length)
        try:
            body = await request.json()
        except ValueError:
            raise web.HTTPBadRequest(reason="The request wasn't valid JSON.")
        if not isinstance(body, dict):
            raise web.HTTPBadRequest(reason="The request must be a JSON object.")
        status, payload = await self.ask_bot(request, "PUT", f"guild/{gid}/profile", session.user["id"], body, timeout=30)
        return self.reply(payload, status)

    def add_routes(self, app):
        app.router.add_put("/api/dash/guild/{gid:\\d+}/profile", self.save_profile)
        app.router.add_get("/api/auth/login", self.login)
        app.router.add_get("/api/auth/callback", self.callback)
        app.router.add_get("/api/auth/me", self.me)
        app.router.add_get("/api/dash/account", self.account)
        app.router.add_route("*", "/api/staff/{action}", self.staff)
        app.router.add_post("/api/auth/logout", self.logout)
        app.router.add_get("/api/dash/guild/{gid:\\d+}", self.guild_settings)
        app.router.add_put("/api/dash/guild/{gid:\\d+}/{section}", self.save_section)
