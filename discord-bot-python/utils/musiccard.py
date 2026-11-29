"""Draws the music panel: a dark dashboard-style image (same look as the level card) showing the song that is
playing, how far along it is, how much time is left, and what is waiting in the queue.
Needs Pillow; callers fall back to a plain embed when it isn't installed."""
import io

from utils.levelcard import BG, CHIP, DIM_PINK, EDGE, HAVE_PIL, MUTED, PANEL, PINK, WHITE, clean, fit, font, open_image, panel, round_image

if HAVE_PIL:
    from PIL import Image, ImageDraw

W, H = 1300, 680
MAX_ROWS = 8


def clock(ms):
    seconds = max(0, int(ms // 1000))
    hours, rest = divmod(seconds, 3600)
    minutes, secs = divmod(rest, 60)
    return f"{hours}:{minutes:02d}:{secs:02d}" if hours else f"{minutes}:{secs:02d}"


def long_clock(ms):
    """For totals: 1h 05m, 12m 30s."""
    seconds = max(0, int(ms // 1000))
    hours, rest = divmod(seconds, 3600)
    minutes, secs = divmod(rest, 60)
    if hours:
        return f"{hours}h {minutes:02d}m"
    return f"{minutes}m {secs:02d}s" if minutes else f"{secs}s"


def icon_note(d, x, y):
    d.ellipse((x - 10, y + 2, x - 2, y + 9), fill=PINK)
    d.ellipse((x + 3, y - 2, x + 11, y + 5), fill=PINK)
    d.line((x - 3, y + 5, x - 3, y - 9), fill=PINK, width=2)
    d.line((x + 10, y + 1, x + 10, y - 13), fill=PINK, width=2)
    d.line((x - 3, y - 9, x + 10, y - 13), fill=PINK, width=3)


def icon_list(d, x, y):
    for i in range(3):
        d.rectangle((x - 9, y - 8 + i * 8, x - 6, y - 5 + i * 8), fill=PINK)
        d.rectangle((x - 2, y - 8 + i * 8, x + 9, y - 5 + i * 8), fill=PINK)


def icon_wave(d, x, y):
    for i, h in enumerate((6, 14, 9, 16, 7)):
        d.rectangle((x - 11 + i * 5, y + 8 - h, x - 8 + i * 5, y + 8), fill=PINK)


def wrap(draw, text, fnt, width, max_lines):
    """Breaks text into at most max_lines lines that fit the width; the last line ends in ... if the text was cut."""
    words = clean(text).split()
    lines, line = [], ""
    for index, word in enumerate(words):
        trial = (line + " " + word).strip()
        if draw.textlength(trial, font=fnt) <= width:
            line = trial
            continue
        if line:
            lines.append(line)
        line = word
        if len(lines) == max_lines:
            break
    else:
        if line:
            lines.append(line)
        line = None
    if line is not None and len(lines) >= max_lines:  # ran out of lines before running out of words
        lines = lines[:max_lines]
        lines[-1] = lines[-1] + " ..."
    return [fit(draw, ln, fnt, width) for ln in lines[:max_lines]] or [""]


def tile(d, box, label, value, small=False):
    d.rounded_rectangle(box, radius=12, fill=CHIP)
    d.text((box[0] + 14, box[1] + 12), label, font=font(13), fill=MUTED)
    fnt = font(18 if small else 26)
    d.text((box[0] + 14, box[1] + 50), fit(d, value, fnt, box[2] - box[0] - 28), font=fnt, fill=PINK, anchor="lm")


def render(data, guild_icon=None):
    """data: title, author, length, position, stream, paused, requester, thumbnail (a PIL image or None), channel, guild_name,
    speed, loop, volume, sound (list of text), autodj (text or ''), stay (bool), queue [(title, length, requester)], queue_total, queue_count.
    Returns PNG bytes."""
    image = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(image)
    playing = data.get("title") is not None

    # header
    if guild_icon:
        icon = round_image(guild_icon, 48, 10)
        image.paste(icon, (24, 12), icon)
    else:
        d.rounded_rectangle((24, 12, 72, 60), radius=10, fill=CHIP)
        d.text((48, 36), clean(data["guild_name"])[:1].upper() or "?", font=font(24), fill=PINK, anchor="mm")
    d.text((86, 8), "Music", font=font(32), fill=WHITE)
    state_text = "Nothing playing" if not playing else ("Paused" if data["paused"] else "Playing")
    where = f"  -  {data['channel']}" if data.get("channel") else ""
    d.text((86, 46), fit(d, state_text + where, font(19), 800), font=font(19), fill=MUTED)

    # now playing
    now = (24, 96, 760, 356)
    panel(d, now, "Now Playing", icon_note)
    if playing:
        thumb = data.get("thumbnail")
        if thumb is not None:
            cover = _rounded_rect(thumb, 296, 166, 14)
            image.paste(cover, (44, 140), cover)
        else:
            d.rounded_rectangle((44, 140, 340, 306), radius=14, fill=CHIP)
            icon_note(d, 192, 223)
        x = 366
        width = 372
        title_font = font(26)
        lines = wrap(d, data["title"], title_font, width, 2)
        for i, text in enumerate(lines):
            d.text((x, 142 + i * 34), text, font=title_font, fill=WHITE)
        d.text((x, 142 + len(lines) * 34 + 6), fit(d, data["author"] or "Unknown artist", font(18), width), font=font(18), fill=MUTED)
        if data.get("requester"):
            d.text((x, 290), fit(d, "Requested by " + data["requester"], font(14), width), font=font(14), fill=MUTED, anchor="ls")
        # progress
        left, right, y = 48, 736, 322
        length, position = data["length"], min(data["position"], data["length"]) if data["length"] else data["position"]
        d.rounded_rectangle((left, y - 5, right, y + 5), radius=5, fill=CHIP)
        if data["stream"] or not length:
            d.rounded_rectangle((left, y - 5, right, y + 5), radius=5, fill=DIM_PINK)
            d.text((left, y + 20), "LIVE", font=font(14), fill=PINK, anchor="lm")
        else:
            fraction = max(0.0, min(1.0, position / length))
            end = left + max(10, int((right - left) * fraction))
            d.rounded_rectangle((left, y - 5, end, y + 5), radius=5, fill=PINK)
            d.ellipse((end - 8, y - 8, end + 8, y + 8), fill=WHITE)
            d.text((left, y + 22), clock(position), font=font(14), fill=MUTED, anchor="lm")
            d.text((right, y + 22), clock(length), font=font(14), fill=MUTED, anchor="rm")
            left_ms = (length - position) / max(0.1, data.get("speed", 1.0))
            d.text(((left + right) // 2, y + 22), f"{clock(left_ms)} left", font=font(14), fill=WHITE, anchor="mm")
    else:
        d.text(((now[0] + now[2]) // 2, 226), "Nothing is playing right now", font=font(22), fill=MUTED, anchor="mm")
        d.text(((now[0] + now[2]) // 2, 262), "Start with !play <song>", font=font(16), fill=MUTED, anchor="mm")

    # stats
    stats = (24, 380, 760, 640)
    panel(d, stats, "Player", icon_wave)
    queue_total = data["queue_total"]
    song_left = 0
    if playing and not data["stream"] and data["length"]:
        song_left = (data["length"] - min(data["position"], data["length"])) / max(0.1, data.get("speed", 1.0))
    loop_label = {"off": "Off", "track": "This song", "queue": "Whole queue"}.get(data["loop"], "Off")
    first = [("Song time left", "Live" if playing and data["stream"] else (long_clock(song_left) if playing else "-")),
             ("In the queue", f"{data['queue_count']} song{'s' if data['queue_count'] != 1 else ''}"),
             ("Queue length", long_clock(queue_total) if data["queue_count"] else "-"),
             ("Total time left", "-" if not playing or data["stream"] else long_clock(song_left + queue_total))]
    second = [("Volume", f"{data['volume']}%"),
              ("Loop", loop_label),
              ("Sound", ", ".join(data["sound"]) if data["sound"] else "Normal"),
              ("Auto DJ", data["autodj"] or "Off")]
    for row, items in enumerate((first, second)):
        top = 424 + row * 100
        for col, (label, value) in enumerate(items):
            x0 = 40 + col * 178
            tile(d, (x0, top, x0 + 166, top + 86), label, value, small=(row == 1))

    # queue
    box = (784, 96, 1276, 640)
    panel(d, box, "Up Next", icon_list)
    queue = data["queue"]
    if not queue:
        d.text(((box[0] + box[2]) // 2, 360), "The queue is empty", font=font(20), fill=MUTED, anchor="mm")
        if data.get("autodj"):
            d.text(((box[0] + box[2]) // 2, 396), "Auto DJ will pick the next song", font=font(15), fill=MUTED, anchor="mm")
    eta = song_left if playing else 0
    for i, (title, length, requester) in enumerate(queue[:MAX_ROWS]):
        y = 144 + i * 59
        if i % 2 == 0:
            d.rounded_rectangle((794, y - 6, 1266, y + 48), radius=10, fill=CHIP)
        d.text((814, y + 21), str(i + 1), font=font(18), fill=PINK, anchor="mm")
        d.text((840, y + 4), fit(d, title, font(16), 300), font=font(16), fill=WHITE)
        sub = "Live" if not length else clock(length)
        if requester:
            sub += "  -  " + requester
        d.text((840, y + 28), fit(d, sub, font(13), 300), font=font(13), fill=MUTED)
        d.text((1252, y + 12), f"in {clock(eta)}" if not data["stream"] else "", font=font(14), fill=PINK, anchor="rm")
        eta += length or 0
    more = data["queue_count"] - min(len(queue), MAX_ROWS)
    if more > 0:
        d.text((1030, 622), f"+ {more} more", font=font(14), fill=MUTED, anchor="mm")

    # footer
    d.text((24, 662), "Updates about every 15 seconds while this panel is open", font=font(14), fill=MUTED, anchor="lm")
    d.text((1276, 662), "Powered by Risk", font=font(14), fill=MUTED, anchor="rm")
    out = io.BytesIO()
    image.save(out, "PNG", optimize=True)
    return out.getvalue()


def _rounded_rect(img, w, h, radius):
    """The picture cropped to fill w x h (the middle of it), with rounded corners."""
    img = img.convert("RGB")
    scale = max(w / img.width, h / img.height)
    resized = img.resize((max(w, int(img.width * scale)), max(h, int(img.height * scale))), Image.LANCZOS)
    left, top = (resized.width - w) // 2, (resized.height - h) // 2
    cropped = resized.crop((left, top, left + w, top + h)).convert("RGBA")
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, w - 1, h - 1), radius=radius, fill=255)
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    out.paste(cropped, (0, 0), mask)
    return out
