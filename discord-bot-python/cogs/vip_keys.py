"""VIP keys: a key is bought (Shoppex, DM or the website) and redeemed in a server with `!redeem`.

Keys are stored only as hashes, so a leaked data file can't be used to redeem anything. A key says which plan it
gives and for how many days (0 = lifetime). Redeeming it turns VIP on for that server through the VIP cog.

Shoppex: point a webhook at  https://<your bot address>/shoppex/webhook  and set SHOPPEX_WEBHOOK_SECRET.
  - Stock keys: make a batch with `!keygen`, paste them into Shoppex as the product's stock. When an order is paid,
    Shoppex sends the key it delivered and this cog marks it sold and (if it can tell who the buyer is) DMs it.
  - Auto keys: set SHOPPEX_PLANS="<product or variant id>=<plan>:<days>,..." and the bot makes the key itself.
"""
import hashlib
import hmac
import io
import json
import os
import re
import secrets
import time

import discord
from discord.ext import commands

from utils.helpers import ModError, explain_error
from utils.store import JsonStore

ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no 0/O/1/I so keys are easy to read out
DEFAULT_DAYS = {"basic": 30, "white": 30, "supreme": 30, "lifetime": 0}
PLAN_NAMES = {"basic": "Basic", "white": "VIP White", "supreme": "VIP Supreme", "lifetime": "Lifetime"}
MAX_BATCH = 500
FAIL_LIMIT = 5      # wrong keys allowed...
FAIL_WINDOW = 600   # ...in this many seconds


def make_key():
    groups = ["".join(secrets.choice(ALPHABET) for _ in range(4)) for _ in range(4)]
    return "RISK-" + "-".join(groups)


def clean(text):
    """Upper-cases a key and drops spaces and dashes so RISK-ABCD-... and riskabcd... match."""
    return re.sub(r"[^A-Z0-9]", "", str(text).upper())


def digest(text):
    return hashlib.sha256(clean(text).encode()).hexdigest()


def parse_plans(raw):
    """SHOPPEX_PLANS='abc123=white:30,def456=lifetime:0' -> {'abc123': ('white', 30)}"""
    plans = {}
    for part in (raw or "").split(","):
        left, _, right = part.strip().partition("=")
        tier, _, days = right.partition(":")
        tier = tier.strip().lower()
        if left.strip() and tier in PLAN_NAMES:
            days = int(days) if days.strip().isdigit() else DEFAULT_DAYS[tier]
            plans[left.strip()] = (tier, 0 if tier == "lifetime" else days)
    return plans


def find_discord_id(obj):
    """Looks through a Shoppex payload for a checkout field that holds the buyer's Discord ID."""
    if isinstance(obj, dict):
        label = " ".join(str(obj.get(k, "")) for k in ("name", "label", "key", "title", "field"))
        if "discord" in label.lower():
            for k in ("value", "answer", "response", "text"):
                found = re.fullmatch(r"\D*(\d{17,20})\D*", str(obj.get(k, "")))
                if found:
                    return int(found.group(1))
        for k, v in obj.items():
            if "discord" in str(k).lower() and re.fullmatch(r"\D*(\d{17,20})\D*", str(v)):
                return int(re.sub(r"\D", "", str(v)))
            found = find_discord_id(v)
            if found:
                return found
    elif isinstance(obj, list):
        for item in obj:
            found = find_discord_id(item)
            if found:
                return found
    return None


def mask_email(email):
    name, _, host = str(email or "").partition("@")
    return (name[:2] + "***@" + host) if host else "unknown"


class VIPKeys(commands.Cog, name="VIPKeys"):
    """Buy a key, redeem it in a server."""

    def __init__(self, bot):
        self.bot = bot
        self.store = JsonStore("vip_keys")
        self.store.data.setdefault("keys", {})    # sha256 -> info
        self.store.data.setdefault("orders", {})  # shoppex order id -> what was done
        self.fails = {}

    async def cog_command_error(self, ctx, error):
        if not await explain_error(ctx, error):
            raise error

    @property
    def vip(self):
        cog = self.bot.get_cog("VIP")
        if cog is None:
            raise ModError("VIP isn't loaded right now.")
        return cog

    # Keys
    def create(self, tier, days, note="", count=1):
        """Makes keys and returns the plain-text list. Only hashes are saved."""
        keys = []
        for _ in range(count):
            key = make_key()
            self.store.data["keys"][digest(key)] = {"tier": tier, "days": days, "hint": key[-4:], "made": int(time.time()), "note": note[:60]}
            keys.append(key)
        self.store.save()
        return keys

    def lookup(self, text):
        return self.store.data["keys"].get(digest(text))

    @staticmethod
    def describe(info):
        length = "never ends" if not info["days"] else f"{info['days']} days"
        return f"**{PLAN_NAMES[info['tier']]}** ({length})"

    def redeem(self, guild, user_id, text):
        info = self.lookup(text)
        if info is None:
            raise ModError("That key isn't valid. Check it for typos, it looks like `RISK-XXXX-XXXX-XXXX-XXXX`.")
        if info.get("revoked"):
            raise ModError("That key was cancelled. Contact support if you think that's a mistake.")
        if info.get("used"):
            raise ModError("That key has already been used.")
        vip = self.vip
        now = vip.info(guild.id)
        days = info["days"]
        if now["vip"] and now["source"] == "env":
            raise ModError("This server already has every VIP plan, so there's nothing to add.")
        if now["vip"] and now["until"] is None:
            raise ModError(f"This server already has **{vip.tier_name(guild.id)}** with no end date.")
        if now["vip"] and now["tier"] != info["tier"]:
            raise ModError(f"This server already has **{vip.tier_name(guild.id)}** until <t:{int(now['until'])}:D>. Redeem this key after it ends, or in another server.")
        if now["vip"] and days:  # same plan: add the new days on top of what's left
            days += max(1, round((now["until"] - time.time()) / 86400))
        vip.grant(guild.id, days, info["tier"], "key")
        info["used"] = {"guild": guild.id, "user": user_id, "at": int(time.time())}
        self.store.save()
        return info

    # Commands
    @commands.command(name="redeem")
    @commands.guild_only()
    @commands.has_permissions(manage_guild=True)
    async def redeem_cmd(self, ctx, *, key: str):
        """Redeems a VIP key for this server. Usage: !redeem RISK-XXXX-XXXX-XXXX-XXXX"""
        try:  # keep the key out of the channel
            await ctx.message.delete()
        except discord.HTTPException:
            pass
        now = time.time()
        recent = [t for t in self.fails.get(ctx.author.id, []) if now - t < FAIL_WINDOW]
        if len(recent) >= FAIL_LIMIT:
            raise ModError("Too many wrong keys. Try again in a few minutes.")
        try:
            info = self.redeem(ctx.guild, ctx.author.id, key)
        except ModError:
            self.fails[ctx.author.id] = recent + [now]
            raise
        until = self.vip.info(ctx.guild.id)["until"]
        end = f"until <t:{int(until)}:D>" if until else "with no end date"
        await ctx.send(f"{ctx.author.mention} redeemed a key. **{ctx.guild.name}** now has {self.describe(info)} {end}. Run `!vipcommands` to see what it unlocks.", allowed_mentions=discord.AllowedMentions(users=[ctx.author]))

    @commands.command(name="keygen")
    @commands.is_owner()
    async def keygen(self, ctx, tier: str, days: int = -1, count: int = 1, *, note: str = ""):
        """Owner only. Makes keys and DMs them to you as a file. Usage: !keygen <basic|white|supreme|lifetime> [days] [count] [note]"""
        tier = tier.lower()
        if tier not in PLAN_NAMES:
            raise ModError("The plan must be one of: " + ", ".join(PLAN_NAMES) + ".")
        if days < 0:
            days = DEFAULT_DAYS[tier]
        if tier == "lifetime":
            days = 0
        if not 0 <= days <= 3650 or not 1 <= count <= MAX_BATCH:
            raise ModError(f"Days must be 0 to 3650 and count 1 to {MAX_BATCH}.")
        keys = self.create(tier, days, note, count)
        file = discord.File(io.BytesIO("\n".join(keys).encode()), filename=f"risk-{tier}-keys.txt")
        try:
            await ctx.author.send(f"{count} **{PLAN_NAMES[tier]}** key(s), {'no end' if not days else f'{days} days'} each. Paste them into Shoppex as stock.", file=file)
        except discord.HTTPException:
            self.revoke_all(keys)
            raise ModError("I couldn't DM you, so I cancelled those keys. Open your DMs and try again.")
        await ctx.reply(f"Made {count} key(s) and sent them to your DMs.", mention_author=False)

    @commands.command(name="keygive")
    @commands.is_owner()
    async def keygive(self, ctx, user: discord.User, tier: str, days: int = -1, *, note: str = ""):
        """Owner only. Makes one key and DMs it to someone (for sales made in DMs). Usage: !keygive @user <plan> [days] [note]"""
        tier = tier.lower()
        if tier not in PLAN_NAMES:
            raise ModError("The plan must be one of: " + ", ".join(PLAN_NAMES) + ".")
        days = 0 if tier == "lifetime" else DEFAULT_DAYS[tier] if days < 0 else days
        if not 0 <= days <= 3650:
            raise ModError("Days must be 0 to 3650.")
        key = self.create(tier, days, note or f"given to {user.id}")[0]
        try:
            await user.send(self.delivery_text(key, {"tier": tier, "days": days}))
        except discord.HTTPException:
            self.revoke_all([key])
            raise ModError(f"I couldn't DM {user}. They need to allow DMs from server members, or use `!keygen` and send it yourself.")
        await ctx.reply(f"Sent a {PLAN_NAMES[tier]} key to **{user}**.", mention_author=False)

    @commands.command(name="keys")
    @commands.is_owner()
    async def keys_cmd(self, ctx):
        """Owner only. Shows how many keys are unsold, sold and used per plan."""
        rows = {}
        for info in self.store.data["keys"].values():
            row = rows.setdefault(info["tier"], {"free": 0, "sold": 0, "used": 0, "cancelled": 0})
            row["cancelled" if info.get("revoked") else "used" if info.get("used") else "sold" if info.get("sold") else "free"] += 1
        if not rows:
            raise ModError("No keys yet. Make some with `!keygen`.")
        lines = [f"**{PLAN_NAMES[t]}**: {r['free']} unsold, {r['sold']} sold, {r['used']} redeemed, {r['cancelled']} cancelled" for t, r in rows.items()]
        await ctx.reply("\n".join(lines), mention_author=False)

    @commands.command(name="keyinfo")
    @commands.is_owner()
    async def keyinfo(self, ctx, *, key: str):
        """Owner only. Shows what happened to a key. Usage: !keyinfo RISK-XXXX-..."""
        try:
            await ctx.message.delete()
        except discord.HTTPException:
            pass
        info = self.lookup(key)
        if not info:
            raise ModError("No such key.")
        lines = [f"{self.describe(info)}, made <t:{info['made']}:R>" + (f", note: {info['note']}" if info.get("note") else "")]
        if info.get("revoked"):
            lines.append("Cancelled.")
        if info.get("sold"):
            lines.append(f"Sold <t:{info['sold']['at']}:R> to {info['sold'].get('email', 'unknown')} (order `{info['sold'].get('order', '?')}`).")
        if info.get("used"):
            lines.append(f"Redeemed <t:{info['used']['at']}:R> in server `{info['used']['guild']}` by <@{info['used']['user']}>.")
        await ctx.reply("\n".join(lines), mention_author=False, allowed_mentions=discord.AllowedMentions.none())

    @commands.command(name="keyrevoke")
    @commands.is_owner()
    async def keyrevoke(self, ctx, *, key: str):
        """Owner only. Cancels a key that hasn't been used (refunds, chargebacks). Usage: !keyrevoke RISK-XXXX-..."""
        try:
            await ctx.message.delete()
        except discord.HTTPException:
            pass
        info = self.lookup(key)
        if not info:
            raise ModError("No such key.")
        if info.get("used"):
            raise ModError(f"That key was already redeemed in server `{info['used']['guild']}`. Use `!viprevoke {info['used']['guild']}` to end the VIP there.")
        info["revoked"] = True
        self.store.save()
        await ctx.reply("That key is cancelled.", mention_author=False)

    def revoke_all(self, keys):
        for key in keys:
            self.store.data["keys"].pop(digest(key), None)
        self.store.save()

    @staticmethod
    def delivery_text(key, info):
        length = "never ends" if not info["days"] else f"lasts {info['days']} days from when you redeem it"
        return (f"Thanks for buying **Risk {PLAN_NAMES[info['tier']]}**!\n\nYour key: ||`{key}`||\n\n"
                f"In the server you want to upgrade, run `!redeem {key}`. You need the Manage Server permission. It {length}. "
                "Keep this key private, anyone with it can use it.")

    # Shoppex webhook (routed from main.py)
    def verify(self, request, raw, env="SHOPPEX_WEBHOOK_SECRET"):
        secret = os.getenv(env, "").encode()
        if len(secret) < 8:
            return False, 503
        h = request.headers
        v2 = h.get("X-Shoppex-Signature-V2", "")
        parts = dict(p.split("=", 1) for p in v2.split(",") if "=" in p)
        stamp = h.get("X-Shoppex-Timestamp", "")
        if parts.get("h") and parts.get("t") == stamp:
            message = f"{h.get('X-Shoppex-Delivery') or h.get('X-Shoppex-Delivery-Id') or ''}.{stamp}.".encode() + raw
            if hmac.compare_digest(hmac.new(secret, message, hashlib.sha256).hexdigest(), parts["h"]):
                return True, 200
        legacy = h.get("X-Shoppex-Signature", "")
        if legacy and hmac.compare_digest(hmac.new(secret, raw, hashlib.sha512).hexdigest(), legacy):
            return True, 200
        return False, 401

    async def notify_owner(self, text):
        channel_id = os.getenv("KEYS_LOG_CHANNEL", "").strip()
        try:
            if channel_id.isdigit() and self.bot.get_channel(int(channel_id)):
                await self.bot.get_channel(int(channel_id)).send(text[:1900], allowed_mentions=discord.AllowedMentions.none())
                return
            app = await self.bot.application_info()
            await (app.team.owner if app.team else app.owner).send(text[:1900])
        except Exception as error:
            print(f"[vip keys] couldn't notify the owner: {type(error).__name__}")

    async def handle_webhook(self, request):
        from aiohttp import web
        raw = await request.read()
        if len(raw) > 1_000_000:
            return web.json_response({"error": "too large"}, status=413)
        ok, status = self.verify(request, raw)
        if not ok:
            print(f"[vip keys] webhook refused ({status}): bad signature or SHOPPEX_WEBHOOK_SECRET not set")
            return web.json_response({"error": "unauthorized" if status == 401 else "not configured"}, status=status)
        try:
            body = json.loads(raw)
        except ValueError:
            return web.json_response({"error": "bad json"}, status=400)
        event = str(body.get("event") or request.headers.get("X-Shoppex-Event", ""))
        if event not in ("order:paid", "order:paid:product"):
            return web.json_response({"ok": True, "ignored": event})
        data = body.get("data") or {}
        order = str(data.get("uniqid") or "")
        if not order:
            return web.json_response({"error": "no order id"}, status=400)
        if order in self.store.data["orders"]:
            return web.json_response({"ok": True, "duplicate": True})
        try:
            await self.process_order(order, data)
        except Exception as error:  # a 500 makes Shoppex retry; orders are only saved once fully handled
            print(f"[vip keys] order {order} failed: {type(error).__name__}: {error}")
            return web.json_response({"error": "failed"}, status=500)
        return web.json_response({"ok": True})

    @staticmethod
    def pick_plan(plans, body):
        """Which plan a Dynamic order is for: SHOPPEX_PLANS by variant or product id, else by name in the title."""
        pick = lambda *names: next((str(body[n]) for n in names if body.get(n)), "")
        found = plans.get(pick("variant_id", "variantId")) or plans.get(pick("product_id", "productId"))
        if found:
            return found
        title = f"{pick('variant_title', 'variantTitle')} {pick('product_title', 'productTitle')}".lower()
        for tier in ("lifetime", "supreme", "white", "basic"):
            if tier in title:
                return tier, DEFAULT_DAYS[tier]
        return None

    async def find_buyer(self, fields):
        """The buyer's Discord ID from a custom field: an ID, or a username the bot can see."""
        found = find_discord_id(fields)
        if found:
            return found
        for k, v in (fields.items() if isinstance(fields, dict) else []):
            if "discord" in str(k).lower() and isinstance(v, str):
                name = v.strip().lstrip("@").lower()
                user = discord.utils.find(lambda u: u.name.lower() == name, self.bot.users)
                if user:
                    return user.id
        return None

    async def handle_deliver(self, request):
        """Shoppex Dynamic delivery: makes the key when an order is paid and returns it for the order page."""
        from aiohttp import web
        raw = await request.read()
        if len(raw) > 1_000_000:
            return web.json_response({"error": "too large"}, status=413)
        env = "SHOPPEX_DYNAMIC_SECRET" if len(os.getenv("SHOPPEX_DYNAMIC_SECRET", "")) >= 8 else "SHOPPEX_WEBHOOK_SECRET"
        ok, status = self.verify(request, raw, env)
        if not ok:
            print(f"[vip keys] delivery refused ({status}): bad signature or {env} not set")
            return web.json_response({"error": "unauthorized" if status == 401 else "not configured"}, status=status)
        try:
            ts = int(request.headers.get("X-Shoppex-Timestamp", "0"))
            body = json.loads(raw)
        except ValueError:
            return web.json_response({"error": "bad request"}, status=400)
        if abs(time.time() - ts) > 300:
            return web.json_response({"error": "stale"}, status=400)
        plan = self.pick_plan(parse_plans(os.getenv("SHOPPEX_PLANS", "")), body)
        if plan is None:
            await self.notify_owner(f"A Shoppex order (`{body.get('invoice_id') or body.get('invoiceId')}`) asked for a key but I can't tell the plan. Variant `{body.get('variant_id')}`, product `{body.get('product_id')}`. Add it to SHOPPEX_PLANS, then retry the order in Shoppex.")
            return web.json_response({"status": "pending"})
        delivery = str(request.headers.get("X-Shoppex-Idempotency-Key") or body.get("delivery_id") or body.get("deliveryId") or "")
        order = str(body.get("invoice_id") or body.get("invoiceId") or delivery)
        # A retry of the same delivery gets fresh keys; the unused ones from the first try are cancelled.
        for info in self.store.data["keys"].values():
            if delivery and info.get("delivery") == delivery and not info.get("used"):
                info["revoked"] = True
        count = max(1, min(int(body.get("quantity") or 1), 20))
        email = body.get("customer_email") or body.get("customerEmail")
        keys = self.create(plan[0], plan[1], f"order {order}", count)
        for key in keys:
            info = self.lookup(key)
            info["sold"] = {"order": order, "email": mask_email(email), "at": int(time.time())}
            info["delivery"] = delivery
        self.store.save()
        text = "\n".join(keys) + f"\n\nIn the server you want to upgrade, run: !redeem {keys[0]}\n(You need the Manage Server permission. Keep your key private.)"
        fields = body.get("custom_fields") or body.get("customFields") or {}
        buyer = await self.find_buyer(fields)
        sent = False
        if buyer:
            try:
                user = await self.bot.fetch_user(buyer)
                for key in keys:
                    await user.send(self.delivery_text(key, {"tier": plan[0], "days": plan[1]}))
                sent = True
            except discord.HTTPException:
                pass
        await self.notify_owner(f"**Shoppex order** `{order}` paid by {mask_email(email)}: {count} **{PLAN_NAMES[plan[0]]}** key(s) delivered on the order page" + (" and sent to the buyer on Discord." if sent else ". No Discord DM (no usable Discord field)."))
        return web.json_response({"data": {"service_text": text, "dynamic_response": keys[0], "deliveryType": "DYNAMIC", "count": count}})

    async def process_order(self, order, data):
        plans = parse_plans(os.getenv("SHOPPEX_PLANS", ""))
        email = data.get("customer_email")
        buyer = find_discord_id(data)
        delivered = []   # (plain key, info)
        auto = []        # keys the bot made itself: the buyer has no other copy
        problems = []
        for line in data.get("line_items") or [data]:
            if str(line.get("product_type", "")).upper() == "DYNAMIC":
                continue  # handled by /shoppex/deliver, which made the key when Shoppex asked for it
            shown = [str((k or {}).get("key", "")) for k in (line.get("license_keys") or []) if (k or {}).get("key")]
            if shown:  # stock keys Shoppex already delivered
                for key in shown:
                    info = self.lookup(key)
                    if info is None:
                        problems.append(f"Shoppex delivered a key I don't know (ends `{clean(key)[-4:]}`).")
                    elif info.get("revoked"):
                        problems.append(f"A cancelled key (ends `{info['hint']}`) was sold.")
                    else:
                        info["sold"] = {"order": order, "email": mask_email(email), "at": int(time.time())}
                        delivered.append((key, info))
                continue
            plan = plans.get(str(line.get("variant_id") or "")) or plans.get(str(line.get("product_id") or ""))
            if plan:  # no stock: make the key now
                for key in self.create(plan[0], plan[1], f"order {order}", max(1, min(int(line.get("quantity") or 1), 20))):
                    info = self.lookup(key)
                    info["sold"] = {"order": order, "email": mask_email(email), "at": int(time.time())}
                    delivered.append((key, info))
                    auto.append(key)
            else:
                problems.append(f"No keys came with **{line.get('product_title') or 'a product'}** and it isn't in SHOPPEX_PLANS (id `{line.get('variant_id') or line.get('product_id')}`).")
        sent = False
        if buyer and delivered:
            try:
                user = await self.bot.fetch_user(buyer)
                for key, info in delivered:
                    await user.send(self.delivery_text(key, info))
                sent = True
            except discord.HTTPException:
                problems.append("I couldn't DM the buyer (DMs closed or wrong ID).")
        self.store.data["orders"][order] = {"at": int(time.time()), "keys": len(delivered), "dm": sent}
        self.store.save()
        summary = [f"**Shoppex order** `{order}` paid by {mask_email(email)}: {len(delivered)} key(s) " + ("sent to the buyer on Discord." if sent else "sold (not DMed: no Discord ID on the order).")]
        if not sent and delivered and not auto:
            summary.append("The buyer already has them from Shoppex's delivery and redeems with `!redeem`.")
        if auto and not sent:
            summary.append("I made these keys and the buyer has no copy, so send them over (`!keygive` makes a fresh one):\n" + "\n".join(f"||`{k}`||" for k in auto))
        summary += problems
        await self.notify_owner("\n".join(summary))


async def setup(bot):
    await bot.add_cog(VIPKeys(bot))
