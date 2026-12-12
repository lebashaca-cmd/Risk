import asyncio
import io
import json
import os
import re
from datetime import datetime, timezone
from typing import Union

import discord
from discord.ext import commands

from utils.store import JsonStore

CONFIG_PATH = os.path.join(os.path.dirname(__file__), "..", "tickets_config.json")


class OpenView(discord.ui.View):
    def __init__(self):
        super().__init__(timeout=None)

    @discord.ui.button(
        label="Open Ticket",
        style=discord.ButtonStyle.primary,
        emoji="🎫",
        custom_id="ticket:open",
    )
    async def open(self, interaction: discord.Interaction, button: discord.ui.Button):
        cog = interaction.client.get_cog("Tickets")
        if cog is None:
            await interaction.response.send_message("Tickets are unavailable right now.", ephemeral=True)
            return
        await cog.open_ticket(interaction)


class CloseView(discord.ui.View):
    def __init__(self):
        super().__init__(timeout=None)

    @discord.ui.button(
        label="Close Ticket",
        style=discord.ButtonStyle.danger,
        emoji="🔒",
        custom_id="ticket:close",
    )
    async def close(self, interaction: discord.Interaction, button: discord.ui.Button):
        cog = interaction.client.get_cog("Tickets")
        if cog is None:
            await interaction.response.send_message("Tickets are unavailable right now.", ephemeral=True)
            return
        await cog.close_ticket(interaction)


STAFF_KIND = {"r": "role", "m": "member"}


class OpenButton(discord.ui.DynamicItem[discord.ui.Button], template=r"ticket:open:(?P<cat>\d+):(?P<kind>[rm]):(?P<sid>\d+)"):
    """The panel's button. The category and staff are inside its id, so a panel keeps working
    after restarts, re-uploads and wiped data files. It never expires."""

    def __init__(self, cat, kind, sid):
        super().__init__(discord.ui.Button(label="Open Ticket", style=discord.ButtonStyle.primary, emoji="🎫", custom_id=f"ticket:open:{cat}:{kind}:{sid}"))
        self.panel = {"category_id": int(cat), "staff_type": STAFF_KIND[kind], "staff_id": int(sid)}

    @classmethod
    async def from_custom_id(cls, interaction, item, match):
        return cls(match["cat"], match["kind"], match["sid"])

    async def callback(self, interaction):
        cog = interaction.client.get_cog("Tickets")
        if cog is None:
            await interaction.response.send_message("Tickets are unavailable right now.", ephemeral=True)
            return
        await cog.open_ticket(interaction, self.panel)


class CloseButton(discord.ui.DynamicItem[discord.ui.Button], template=r"ticket:close:(?P<uid>\d+):(?P<kind>[rm]):(?P<sid>\d+)"):
    """The close button inside a ticket. It carries who opened it and which staff handle it."""

    def __init__(self, uid, kind, sid):
        super().__init__(discord.ui.Button(label="Close Ticket", style=discord.ButtonStyle.danger, emoji="🔒", custom_id=f"ticket:close:{uid}:{kind}:{sid}"))
        self.record = {"creator_id": int(uid), "staff_type": STAFF_KIND[kind], "staff_id": int(sid)}

    @classmethod
    async def from_custom_id(cls, interaction, item, match):
        return cls(match["uid"], match["kind"], match["sid"])

    async def callback(self, interaction):
        cog = interaction.client.get_cog("Tickets")
        if cog is None:
            await interaction.response.send_message("Tickets are unavailable right now.", ephemeral=True)
            return
        await cog.close_ticket(interaction, self.record)


def open_view(category, staff):
    view = discord.ui.View(timeout=None)
    view.add_item(OpenButton(category.id, "r" if isinstance(staff, discord.Role) else "m", staff.id))
    return view


def close_view(creator_id, staff_type, staff_id):
    view = discord.ui.View(timeout=None)
    view.add_item(CloseButton(creator_id, "r" if staff_type == "role" else "m", staff_id))
    return view


class Tickets(commands.Cog):
    def __init__(self, bot):
        self.bot = bot
        self.store = JsonStore("tickets")
        if not self.store.data:  # first run: bring over the old tickets_config.json
            self.store.data.update(self._load())
            if self.store.data:
                self.store.save()
        self.config = self.store.data

    async def cog_load(self):
        self.bot.add_view(OpenView())    # panels and tickets made before the buttons carried their own settings
        self.bot.add_view(CloseView())
        self.bot.add_dynamic_items(OpenButton, CloseButton)

    def _load(self):
        try:
            with open(CONFIG_PATH, "r", encoding="utf-8") as f:
                return json.load(f)
        except (FileNotFoundError, json.JSONDecodeError):
            return {}

    def _save(self):
        self.store.save()

    def _guild(self, guild_id):
        data = self.config.setdefault(str(guild_id), {})
        data.setdefault("log_channel", None)
        data.setdefault("tickets", {})
        data.setdefault("panels", {})
        return data

    async def send_log(self, guild, embed, file=None):
        channel_id = self._guild(guild.id).get("log_channel")
        channel = guild.get_channel(channel_id) if channel_id else None
        if channel is None:
            return
        try:
            await channel.send(embed=embed, file=file)
        except discord.HTTPException:
            pass

    async def find_category(self, ctx, text):
        """A category from an ID, a name, or a channel inside it. Empty text means this channel's own category."""
        text = text.strip().strip("\"'")
        if not text:
            return ctx.channel.category
        found = None
        if re.fullmatch(r"<#\d+>|\d{15,22}", text):
            found = ctx.guild.get_channel(int(re.sub(r"\D", "", text)))
        else:
            low = text.lower()
            found = discord.utils.find(lambda c: c.name.lower() == low, ctx.guild.categories) or discord.utils.find(lambda c: low in c.name.lower(), ctx.guild.categories)
        if isinstance(found, discord.CategoryChannel):
            return found
        return getattr(found, "category", None)

    async def find_staff(self, ctx, text):
        text = text.strip().strip("\"'")
        if not text:
            return None
        found = re.fullmatch(r"<@(&?)!?(\d+)>|(\d{15,22})", text)
        if found:
            ident = int(found.group(2) or found.group(3))
            return (ctx.guild.get_role(ident) if found.group(1) or found.group(3) else None) or ctx.guild.get_member(ident) or ctx.guild.get_role(ident)
        low = text.lstrip("@").lower()
        return discord.utils.find(lambda r: r.name.lower() == low, ctx.guild.roles) or discord.utils.find(lambda m: low in (m.name.lower(), m.display_name.lower()), ctx.guild.members)

    @commands.command(name="ticket")
    @commands.guild_only()
    @commands.has_permissions(manage_channels=True)
    async def ticket(self, ctx, *, args: str = ""):
        """Posts the ticket panel. Usage: ,ticket <category> @staff  (category: its ID, its name, or leave it out to use this channel's category)"""
        usage = "Usage: `,ticket Support @Staff` (category name or ID, then the staff role). Leave the category out to use this channel's category."
        # The staff role/member is a mention, or the last words, and everything before it is the category.
        mention = re.search(r"<@&?!?\d+>", args)
        if mention:
            staff = await self.find_staff(ctx, mention.group(0))
            category_text = (args[:mention.start()] + " " + args[mention.end():]).strip()
        else:
            staff, category_text = None, args.strip()
            words = args.split()
            for i in range(len(words)):
                staff = await self.find_staff(ctx, " ".join(words[i:])) if words[i:] else None
                if staff:
                    category_text = " ".join(words[:i])
                    break
        if staff is None:
            await ctx.send("I couldn't tell which role or person should handle tickets. Mention the role, like `@Staff`.\n" + usage)
            return
        category = await self.find_category(ctx, category_text)
        if category is None:
            await ctx.send((f"I couldn't find a category called `{category_text}`. " if category_text else "This channel isn't inside a category. ") + "Give the category's name or ID, or run this in a channel inside it.\n" + usage)
            return
        embed = discord.Embed(
            title="🎫 Support Tickets",
            description=(
                "Need help? Press the button below to open a private ticket.\n"
                f"{staff.mention} will be notified as soon as you open one."
            ),
            color=discord.Color.blurple(),
        )
        embed.set_footer(text="One open ticket per person.")
        message = await ctx.send(embed=embed, view=open_view(category, staff))

        data = self._guild(ctx.guild.id)
        data["panels"][str(message.id)] = {
            "category_id": category.id,
            "staff_id": staff.id,
            "staff_type": "role" if isinstance(staff, discord.Role) else "member",
        }
        self._save()

    async def open_ticket(self, interaction: discord.Interaction, panel=None):
        guild = interaction.guild
        creator = interaction.user
        data = self._guild(guild.id)

        panel = panel or data["panels"].get(str(interaction.message.id))
        if panel is None:
            await interaction.response.send_message(
                "This panel is no longer active. Ask staff to post a new one.", ephemeral=True
            )
            return

        for channel_id, record in list(data["tickets"].items()):
            if record["creator_id"] != creator.id:
                continue
            existing = guild.get_channel(int(channel_id))
            if existing:
                await interaction.response.send_message(
                    f"You already have an open ticket: {existing.mention}", ephemeral=True
                )
                return
            data["tickets"].pop(channel_id, None)

        category = guild.get_channel(panel["category_id"])
        if not isinstance(category, discord.CategoryChannel):
            await interaction.response.send_message(
                "The ticket category no longer exists. Tell staff.", ephemeral=True
            )
            return

        if panel["staff_type"] == "role":
            staff = guild.get_role(panel["staff_id"])
        else:
            staff = guild.get_member(panel["staff_id"])

        await interaction.response.defer(ephemeral=True)

        access = discord.PermissionOverwrite(
            view_channel=True,
            send_messages=True,
            read_message_history=True,
            attach_files=True,
            embed_links=True,
        )
        overwrites = {
            guild.default_role: discord.PermissionOverwrite(view_channel=False),
            creator: access,
            guild.me: discord.PermissionOverwrite(
                view_channel=True,
                send_messages=True,
                read_message_history=True,
                manage_channels=True,
                embed_links=True,
            ),
        }
        if staff is not None:
            overwrites[staff] = discord.PermissionOverwrite(
                view_channel=True,
                send_messages=True,
                read_message_history=True,
                attach_files=True,
                embed_links=True,
                manage_messages=True,
            )

        try:
            channel = await guild.create_text_channel(
                f"ticket-{creator.name}"[:90],
                category=category,
                overwrites=overwrites,
                topic=f"Ticket for {creator}",
                reason=f"Ticket opened by {creator}",
            )
        except discord.Forbidden:
            await interaction.followup.send("I don't have permission to create that channel.", ephemeral=True)
            return

        data["tickets"][str(channel.id)] = {
            "creator_id": creator.id,
            "staff_id": panel["staff_id"],
            "staff_type": panel["staff_type"],
            "opened_at": datetime.now(timezone.utc).isoformat(),
        }
        self._save()

        pings = creator.mention + (f" {staff.mention}" if staff is not None else "")
        embed = discord.Embed(
            title="🎫 Support Ticket",
            description=(
                f"Welcome {creator.mention}!\n\n"
                + (f"{staff.mention} will be with you shortly. " if staff is not None else "Staff will be with you shortly. ")
                + "Please describe your issue in as much detail as you can.\n\n"
                "When this is resolved, press the button below to close the ticket."
            ),
            color=discord.Color.blurple(),
            timestamp=datetime.now(timezone.utc),
        )
        embed.set_footer(text=f"Opened by {creator}")
        await channel.send(content=pings, embed=embed, view=close_view(creator.id, panel["staff_type"], panel["staff_id"]))

        await interaction.followup.send(f"Your ticket is open: {channel.mention}", ephemeral=True)

        log = discord.Embed(title="Ticket Opened", color=discord.Color.green(), timestamp=datetime.now(timezone.utc))
        log.add_field(name="Channel", value=channel.mention, inline=True)
        log.add_field(name="Opened by", value=creator.mention, inline=True)
        if staff is not None:
            log.add_field(name="Staff", value=staff.mention, inline=True)
        await self.send_log(guild, log)

    async def close_ticket(self, interaction: discord.Interaction, record=None):
        channel = interaction.channel
        guild = interaction.guild
        user = interaction.user
        data = self._guild(guild.id)
        record = data["tickets"].get(str(channel.id)) or record

        allowed = user.guild_permissions.manage_channels
        if record:
            if user.id == record["creator_id"]:
                allowed = True
            elif record["staff_type"] == "role":
                allowed = allowed or any(r.id == record["staff_id"] for r in user.roles)
            else:
                allowed = allowed or user.id == record["staff_id"]

        if not allowed:
            await interaction.response.send_message("You can't close this ticket.", ephemeral=True)
            return

        closing = discord.Embed(
            title="🔒 Closing Ticket",
            description="This ticket will be deleted in 5 seconds.",
            color=discord.Color.red(),
        )
        await interaction.response.send_message(embed=closing)

        lines = []
        async for message in channel.history(limit=None, oldest_first=True):
            stamp = message.created_at.strftime("%Y-%m-%d %H:%M:%S")
            content = message.clean_content
            if message.attachments:
                content += " " + " ".join(a.url for a in message.attachments)
            if not content and message.embeds:
                content = "[embed]"
            lines.append(f"[{stamp}] {message.author}: {content}")
        transcript = discord.File(io.BytesIO("\n".join(lines).encode("utf-8")), filename=f"{channel.name}.txt")

        log = discord.Embed(title="Ticket Closed", color=discord.Color.red(), timestamp=datetime.now(timezone.utc))
        log.add_field(name="Ticket", value=f"#{channel.name}", inline=True)
        if record:
            log.add_field(name="Creator", value=f"<@{record['creator_id']}>", inline=True)
        log.add_field(name="Closed by", value=user.mention, inline=True)
        await self.send_log(guild, log, file=transcript)

        data["tickets"].pop(str(channel.id), None)
        self._save()

        await asyncio.sleep(5)
        try:
            await channel.delete(reason=f"Ticket closed by {user}")
        except discord.HTTPException:
            pass

    @commands.command(name="setlogs")
    @commands.guild_only()
    @commands.has_permissions(manage_guild=True)
    async def setlogs(self, ctx, channel: discord.TextChannel):
        """Sets the log channel for tickets. Usage: ,setlogs #channel"""
        if not channel.permissions_for(ctx.guild.me).send_messages:
            await ctx.send(f"I can't send messages in {channel.mention}.")
            return

        self._guild(ctx.guild.id)["log_channel"] = channel.id
        self._save()

        embed = discord.Embed(
            title="Log Channel Set",
            description=f"Ticket logs and transcripts will be sent here.\nSet by {ctx.author.mention}.",
            color=discord.Color.green(),
            timestamp=datetime.now(timezone.utc),
        )
        await channel.send(embed=embed)
        await ctx.send(f"Log channel set to {channel.mention}.")

    async def cog_command_error(self, ctx, error):
        if isinstance(error, commands.MissingPermissions):
            await ctx.send("You don't have permission to use that command.")
        elif isinstance(error, (commands.MissingRequiredArgument, commands.BadArgument, commands.BadUnionArgument)):
            param = getattr(error, "param", None)
            reason = f"Problem with `{param.name}`: " if param else ""
            if isinstance(error, commands.MissingRequiredArgument):
                reason += "it's missing."
            else:
                reason += "I couldn't find that. Use a real @mention, #channel mention, or ID."
            await ctx.send(
                f"{reason}\n"
                "Usage:\n"
                "`,ticket \"category_id\" @staff`\n"
                "`,setlogs #channel`"
            )
        elif isinstance(error, commands.NoPrivateMessage):
            await ctx.send("This command only works in a server.")
        else:
            raise error


async def setup(bot):
    await bot.add_cog(Tickets(bot))
