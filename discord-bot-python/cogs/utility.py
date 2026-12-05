import discord
from discord.ext import commands

from utils.ui import Card, deliver, pretty_flags, role_color as ui_role_color, when


class Utility(commands.Cog):
    def __init__(self, bot):
        self.bot = bot

    @commands.command(name="userinfo", aliases=["whois"])
    async def userinfo(self, ctx, member: discord.Member = None):
        """Shows information about a user. Usage: !userinfo @user"""
        member = member or ctx.author
        try:
            banner = (await self.bot.fetch_user(member.id)).banner
        except discord.HTTPException:
            banner = None
        avatar = member.display_avatar
        badges = pretty_flags(member.public_flags)
        guild = ctx.guild
        roles = [r for r in reversed(member.roles) if guild and r.id != guild.id] if guild else []
        top = member.top_role if guild and member.top_role.id != guild.id else None

        status = None
        if getattr(self.bot.intents, "presences", False):
            status = str(member.status).replace("dnd", "Do not disturb").title()
        position = None
        if guild and guild.chunked and member.joined_at:
            ordered = sorted((m for m in guild.members if m.joined_at), key=lambda m: m.joined_at)
            position = f"#{ordered.index(member) + 1:,} of {len(ordered):,}" if member in ordered else None
        perms = member.guild_permissions if guild else None
        key = []
        if perms:
            if perms.administrator:
                key.append("Administrator")
            else:
                for flag, label in (("manage_guild", "Manage Server"), ("manage_roles", "Manage Roles"), ("manage_channels", "Manage Channels"),
                                    ("ban_members", "Ban Members"), ("kick_members", "Kick Members"), ("moderate_members", "Timeout Members"),
                                    ("manage_messages", "Manage Messages"), ("mention_everyone", "Mention Everyone")):
                    if getattr(perms, flag):
                        key.append(label)
        owner = guild is not None and guild.owner_id == member.id
        if owner:
            key.insert(0, "Server Owner")

        sub = f"@{member.name}" + ("  ·  Bot" if member.bot else "") + ("  ·  Server owner" if owner else "")
        card = Card(accent=ui_role_color(member))
        card.head(member.display_name, sub, avatar.replace(size=256).url)
        if banner:
            card.gallery(banner.replace(size=1024).url)
        card.sep()
        card.facts([
            ("Username", f"@{member.name}" + (f" ({member.global_name})" if member.global_name and member.global_name != member.name else "")),
            ("Nickname", member.nick),
            ("Status", status),
            ("Created", when(member.created_at)),
            ("Joined", when(member.joined_at)),
            ("Join position", position),
            ("Boosting since", when(member.premium_since) if member.premium_since else None),
            ("Timed out until", when(member.timed_out_until) if member.timed_out_until else None),
            ("Top role", top.mention if top else None),
            ("ID", f"`{member.id}`"),
        ])
        if badges:
            card.sep()
            card.text("**Badges**\n" + ", ".join(badges))
        if key:
            card.sep()
            card.text("**Key permissions**\n" + ", ".join(key))
        if roles:
            shown = " ".join(r.mention for r in roles[:25]) + (f" +{len(roles) - 25} more" if len(roles) > 25 else "")
            card.sep()
            card.text(f"**Roles ({len(roles)})**\n{shown}")
        card.links(("Avatar", avatar.replace(size=1024).url), ("Banner", banner.replace(size=1024).url if banner else None))

        fallback = discord.Embed(title=f"User Info - {member}", color=member.color)
        fallback.set_thumbnail(url=avatar.url)
        fallback.add_field(name="ID", value=member.id)
        fallback.add_field(name="Created", value=discord.utils.format_dt(member.created_at, "F"))
        fallback.add_field(name="Joined", value=discord.utils.format_dt(member.joined_at, "F") if member.joined_at else "Unknown")
        await deliver(ctx, card, fallback)

    @commands.command(name="serverinfo", aliases=["guildinfo", "si"])
    @commands.guild_only()
    async def serverinfo(self, ctx):
        """Shows information about the server."""
        guild = ctx.guild
        chunked = guild.chunked
        bots = sum(1 for m in guild.members if m.bot) if chunked else None
        owner = guild.owner.mention if guild.owner else f"<@{guild.owner_id}>"
        accent = ui_role_color(guild.me) if guild.me else None
        card = Card(accent=accent)
        card.head(guild.name, f"ID {guild.id}", guild.icon.replace(size=256).url if guild.icon else None)
        if guild.banner:
            card.gallery(guild.banner.replace(size=1024).url)
        if guild.description:
            card.text(guild.description)
        card.sep()
        members = f"{guild.member_count:,}"
        if bots is not None:
            members += f" ({guild.member_count - bots:,} people, {bots:,} bots)"
        static = sum(1 for e in guild.emojis if not e.animated)
        animated = len(guild.emojis) - static
        stage = len(guild.stage_channels)
        forum = len(getattr(guild, "forums", []))
        channels = f"{len(guild.text_channels)} text, {len(guild.voice_channels)} voice"
        if stage:
            channels += f", {stage} stage"
        if forum:
            channels += f", {forum} forum"
        channels += f", {len(guild.categories)} categories"
        afk = f"{guild.afk_channel.mention} after {guild.afk_timeout // 60} min" if guild.afk_channel else None
        card.facts([
            ("Owner", owner),
            ("Created", when(guild.created_at)),
            ("Members", members),
            ("Channels", channels),
            ("Threads", len(guild.threads) or None),
            ("Roles", len(guild.roles) - 1),
            ("Emojis", f"{static}/{guild.emoji_limit} regular, {animated}/{guild.emoji_limit} animated"),
            ("Stickers", f"{len(guild.stickers)}/{guild.sticker_limit}"),
            ("Boosts", f"Level {guild.premium_tier}, {guild.premium_subscription_count or 0} boosts from {len(guild.premium_subscribers)} people"),
            ("Vanity link", f"discord.gg/{guild.vanity_url_code}" if guild.vanity_url_code else None),
            ("Preferred language", str(guild.preferred_locale).replace("_", " ") if guild.preferred_locale else None),
        ])
        card.sep()
        card.facts([
            ("Verification", str(guild.verification_level).replace("_", " ").title()),
            ("Content filter", str(guild.explicit_content_filter).replace("_", " ").title()),
            ("Default notifications", "All messages" if guild.default_notifications == discord.NotificationLevel.all_messages else "Only mentions"),
            ("Moderator 2FA", "Required" if guild.mfa_level else "Not required"),
            ("Rules channel", guild.rules_channel.mention if guild.rules_channel else None),
            ("System messages", guild.system_channel.mention if guild.system_channel else None),
            ("AFK channel", afk),
        ])
        top_roles = [r for r in reversed(guild.roles) if r.id != guild.id][:12]
        if top_roles:
            card.sep()
            card.text(f"**Top roles**\n" + " ".join(r.mention for r in top_roles))
        features = [f.replace("_", " ").title() for f in guild.features][:14]
        if features:
            card.text("**Features**\n" + ", ".join(features))
        card.links(("Icon", guild.icon.replace(size=1024).url if guild.icon else None), ("Banner", guild.banner.replace(size=1024).url if guild.banner else None),
                   ("Splash", guild.splash.replace(size=1024).url if guild.splash else None))
        fallback = discord.Embed(title=f"Server Info - {guild.name}", color=accent or discord.Color.default())
        fallback.add_field(name="Owner", value=owner)
        fallback.add_field(name="Members", value=guild.member_count)
        fallback.add_field(name="Created", value=discord.utils.format_dt(guild.created_at, "F"))
        await deliver(ctx, card, fallback)


async def setup(bot):
    await bot.add_cog(Utility(bot))
