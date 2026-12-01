import discord
from discord.ext import commands

from utils.ui import Card, deliver, pretty_flags, when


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
        roles = [r.mention for r in reversed(member.roles) if r.id != ctx.guild.id] if ctx.guild else []

        sub = f"@{member.name}" + ("  ·  Bot" if member.bot else "")
        card = Card(accent=member.color if member.color.value else None)
        card.head(member.display_name, sub, avatar.replace(size=256).url)
        if banner:
            card.gallery(banner.replace(size=1024).url)
        card.sep()
        card.facts([
            ("Created", when(member.created_at)),
            ("Joined", when(member.joined_at)),
            ("Badges", ", ".join(badges)),
            ("Boosting since", when(member.premium_since) if member.premium_since else None),
            ("ID", f"`{member.id}`"),
        ])
        if roles:
            shown = " ".join(roles[:15]) + (f" +{len(roles) - 15} more" if len(roles) > 15 else "")
            card.sep()
            card.text(f"**Roles ({len(roles)})**\n{shown}")
        card.links(("Avatar", avatar.replace(size=1024).url), ("Banner", banner.replace(size=1024).url if banner else None))

        fallback = discord.Embed(title=f"User Info - {member}")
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
        humans = sum(1 for m in guild.members if not m.bot) if guild.chunked else None
        owner = guild.owner.mention if guild.owner else f"<@{guild.owner_id}>"
        card = Card()
        card.head(guild.name, f"ID {guild.id}", guild.icon.replace(size=256).url if guild.icon else None)
        if guild.banner:
            card.gallery(guild.banner.replace(size=1024).url)
        if guild.description:
            card.text(guild.description)
        card.sep()
        members = f"{guild.member_count:,}" + (f" ({humans:,} people)" if humans is not None and humans != guild.member_count else "")
        card.facts([
            ("Owner", owner),
            ("Created", when(guild.created_at)),
            ("Members", members),
            ("Channels", f"{len(guild.text_channels)} text, {len(guild.voice_channels)} voice, {len(guild.categories)} categories"),
            ("Roles", len(guild.roles) - 1),
            ("Emojis", f"{len(guild.emojis)}"),
            ("Boosts", f"Level {guild.premium_tier}, {guild.premium_subscription_count or 0} boosts"),
            ("Verification", str(guild.verification_level).title()),
        ])
        card.links(("Icon", guild.icon.replace(size=1024).url if guild.icon else None), ("Banner", guild.banner.replace(size=1024).url if guild.banner else None))
        fallback = discord.Embed(title=f"Server Info - {guild.name}")
        fallback.add_field(name="Owner", value=owner)
        fallback.add_field(name="Members", value=guild.member_count)
        fallback.add_field(name="Created", value=discord.utils.format_dt(guild.created_at, "F"))
        await deliver(ctx, card, fallback)


async def setup(bot):
    await bot.add_cog(Utility(bot))
