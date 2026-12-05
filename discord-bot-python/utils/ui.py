"""Risk's look: clean cards built with Discord's newer message layout (Components V2).

One card is a rounded container with a header (name and small picture), a few label/value lines, an optional banner,
a thin divider and buttons. `Card` builds them by hand; `embed_to_view` turns an ordinary embed into the same look so
older commands match without being rewritten. Everything falls back to a plain embed when the library is too old
(discord.py before 2.6) or Discord refuses the message, so a command never fails just because of the styling."""
import re

import discord
from discord import ui

HAVE_V2 = all(hasattr(ui, name) for name in ("LayoutView", "Container", "Section", "TextDisplay", "Separator", "MediaGallery", "Thumbnail", "ActionRow"))

MAX_TEXT = 3600  # Discord allows 4000 characters of text per card; this leaves room
MAX_PARTS = 34  # and 40 components, counting the ones inside others

# Embed colors that mean "no particular color" and so get the clean, borderless look.
_NAMED = {
    getattr(discord.Colour, name)().value
    for name in ("blurple", "light_grey", "dark_grey", "lighter_grey", "darker_grey", "greyple", "dark_theme", "og_blurple", "blue", "dark_blue",
                 "gold", "dark_gold", "purple", "dark_purple", "teal", "dark_teal", "magenta", "dark_magenta", "light_embed", "dark_embed", "pink", "default")
    if hasattr(discord.Colour, name)
}
# Colors that carry meaning (errors, success, warnings) keep their accent bar.
_SEMANTIC = {discord.Colour.red().value, discord.Colour.dark_red().value, discord.Colour.green().value, discord.Colour.dark_green().value,
             discord.Colour.orange().value, discord.Colour.dark_orange().value, discord.Colour.yellow().value if hasattr(discord.Colour, "yellow") else -1}
SEMANTIC_ONLY = _SEMANTIC - {-1}
BORDERLESS = discord.Colour(0x2B2D31)  # the same shade as an embed's own background, so a classic embed shows no colored edge


def accent_for(color):
    """The accent bar color for a card, or None for the neutral look. Meaningful colors and one-off custom colors are kept."""
    if color is None:
        return None
    value = color.value if isinstance(color, discord.Colour) else int(color)
    if value == 0 or value in _NAMED:
        return None
    return discord.Colour(value)


def restyle_embed(embed):
    """A classic embed (one that has to stay an embed, like one with buttons) with the neutral, borderless color."""
    value = embed.color.value if embed.color is not None else 0
    if value == 0 or (value in _NAMED and value not in SEMANTIC_ONLY):
        clone = embed.copy()
        clone.color = BORDERLESS
        return clone
    return embed


def clip(text, limit):
    text = str(text)
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


class Card:
    """Builds one card. Call the parts in the order they should appear, then `.build()`."""

    def __init__(self, accent=None):
        self.accent = accent_for(accent) if accent is not None else None
        self.parts = []
        self.chars = 0
        self.count = 1  # the container itself

    def _room(self, text_len, parts=1):
        return self.chars + text_len <= MAX_TEXT and self.count + parts <= MAX_PARTS

    def head(self, title, sub=None, thumb=None):
        """The top of the card: a big name, a small line under it, and an optional picture on the right."""
        lines = [f"## {clip(title, 200)}"]
        if sub:
            lines.append(f"-# {clip(sub, 300)}")
        text = "\n".join(lines)
        self.chars += len(text)
        if thumb:
            self.parts.append(ui.Section(ui.TextDisplay(text), accessory=ui.Thumbnail(thumb)))
            self.count += 3
        else:
            self.parts.append(ui.TextDisplay(text))
            self.count += 1
        return self

    def text(self, markdown):
        markdown = clip(markdown, 1900)
        if markdown.strip() and self._room(len(markdown)):
            self.parts.append(ui.TextDisplay(markdown))
            self.chars += len(markdown)
            self.count += 1
        return self

    def facts(self, pairs):
        """Label and value lines, like Created / Joined in the user card. Empty values are skipped."""
        lines = [f"**{label}** {value}" for label, value in pairs if value not in (None, "")]
        return self.text("\n".join(lines))

    def sep(self, big=False):
        if self.count + 1 <= MAX_PARTS and self.parts:
            self.parts.append(ui.Separator(visible=True, spacing=discord.SeparatorSpacing.large if big else discord.SeparatorSpacing.small))
            self.count += 1
        return self

    def gallery(self, *urls):
        urls = [u for u in urls if u][:4]
        if urls and self.count + 1 + len(urls) <= MAX_PARTS:
            self.parts.append(ui.MediaGallery(*[discord.MediaGalleryItem(u) for u in urls]))
            self.count += 1 + len(urls)
        return self

    def links(self, *buttons):
        """Link buttons as (label, url) pairs, shown in a row at the bottom."""
        row = [ui.Button(style=discord.ButtonStyle.link, label=clip(label, 80), url=url) for label, url in buttons if url][:5]
        if row and self.count + 1 + len(row) <= MAX_PARTS:
            self.parts.append(ui.ActionRow(*row))
            self.count += 1 + len(row)
        return self

    def row(self, *items):
        """A row of buttons or one select menu (already built, with their callbacks)."""
        if items and self.count + 1 + len(items) <= MAX_PARTS:
            self.parts.append(ui.ActionRow(*items))
            self.count += 1 + len(items)
        return self

    def foot(self, markdown):
        if markdown:
            text = f"-# {clip(markdown, 300)}"
            if self._room(len(text)):
                self.parts.append(ui.TextDisplay(text))
                self.chars += len(text)
                self.count += 1
        return self

    def build(self, timeout=None, view=None):
        """The finished message layout. Pass `view` to put the card in your own LayoutView (for buttons that do things)."""
        layout = view if view is not None else ui.LayoutView(timeout=timeout)
        layout.add_item(ui.Container(*self.parts, accent_colour=self.accent))
        return layout


def embed_to_view(embed, content=None):
    """The same message as an embed, laid out as a card. None if it can't be done cleanly (then keep the embed)."""
    if not HAVE_V2 or embed is None:
        return None
    if embed.video or getattr(embed, "provider", None) and embed.provider.name:
        return None
    card = Card(accent=embed.color)
    if content:
        card.text(content)
        card.sep()
    head = []
    if embed.author and embed.author.name:
        head.append(f"-# {clip(embed.author.name, 200)}")
    if embed.title:
        title = clip(embed.title, 250)
        head.append(f"## [{title}]({embed.url})" if embed.url else f"## {title}")
    if embed.description:
        if len(embed.description) > 3000:
            return None  # too long for a card; keep it as an embed rather than cut it
        head.append(embed.description)
    thumb = embed.thumbnail.url if embed.thumbnail and embed.thumbnail.url else None
    if head:
        text = "\n".join(head)
        card.chars += len(text)
        if card.chars > MAX_TEXT:
            return None
        if thumb:
            card.parts.append(ui.Section(ui.TextDisplay(text), accessory=ui.Thumbnail(thumb)))
            card.count += 3
        else:
            card.parts.append(ui.TextDisplay(text))
            card.count += 1
    if embed.fields:
        if head:
            card.sep()
        short, blocks = [], []

        def flush():
            if short:
                blocks.append("\n".join(short))
                short.clear()

        for field in embed.fields:
            name, value = str(field.name), str(field.value)
            if field.inline and "\n" not in value and len(value) <= 60 and len(name) <= 30:
                short.append(f"**{name}** {value}")
            else:
                flush()
                blocks.append(f"**{clip(name, 100)}**\n{clip(value, 1000)}")
        flush()
        for block in blocks:
            before = card.chars
            card.text(block)
            if card.chars == before:  # didn't fit
                return None
    if embed.image and embed.image.url:
        card.gallery(embed.image.url)
    foot = []
    if embed.footer and embed.footer.text:
        foot.append(embed.footer.text)
    if embed.timestamp:
        foot.append(discord.utils.format_dt(embed.timestamp, "R"))
    if foot:
        card.sep()
        card.foot("  ·  ".join(foot))
    if not card.parts:
        return None
    return card.build()


# ---- small helpers the cards share
def stamp(moment, style="F"):
    return discord.utils.format_dt(moment, style) if moment else "Unknown"


def when(moment):
    """Sunday, November 6, 2016 2:22 AM (10 years ago), in the reader's own time zone."""
    return f"{discord.utils.format_dt(moment, 'F')} ({discord.utils.format_dt(moment, 'R')})" if moment else "Unknown"


def pretty_flags(flags):
    names = []
    for name, on in flags:
        if on:
            names.append(re.sub(r"\s+", " ", name.replace("_", " ")).title())
    return names


async def deliver(ctx, card, fallback, reply=False):
    """Sends a finished Card, or the plain embed if cards aren't available or Discord refuses the card."""
    send = ctx.reply if reply else ctx.send
    # roles and members written as mentions show up colored but never ping anyone
    extra = {"allowed_mentions": discord.AllowedMentions.none()}
    if reply:
        extra["mention_author"] = False
    if card is not None and HAVE_V2:
        try:
            return await send(view=card.build(), **extra)
        except discord.HTTPException as error:
            print(f"[ui] card refused, sending the embed ({error.status})")
    return await send(embed=fallback, **extra)


def role_color(member):
    """The color of a member's highest colored role, or None when they have none."""
    color = getattr(member, "color", None)
    return color if color is not None and color.value else None
