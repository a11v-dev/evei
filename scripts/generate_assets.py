from __future__ import annotations

import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
ICONS = ROOT / "icons"
RANDOM = random.Random(42)


def font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
    ]
    for candidate in candidates:
        try:
            return ImageFont.truetype(candidate, size)
        except OSError:
            continue
    return ImageFont.load_default()


def lerp(a: int, b: int, t: float) -> int:
    return int(a + (b - a) * t)


def make_wallpaper() -> None:
    width, height = 2400, 1500
    img = Image.new("RGB", (width, height), "#090b0f")
    px = img.load()
    top = (8, 11, 15)
    bottom = (18, 22, 24)
    accent_a = (13, 51, 47)
    accent_b = (35, 37, 63)

    for y in range(height):
      t = y / (height - 1)
      for x in range(width):
        lateral = (math.sin((x / width) * math.pi * 2.2) + 1) / 2
        mix = 0.18 * lateral * (1 - abs(t - 0.48))
        base = tuple(lerp(top[i], bottom[i], t) for i in range(3))
        accent = tuple(lerp(accent_a[i], accent_b[i], x / width) for i in range(3))
        px[x, y] = tuple(lerp(base[i], accent[i], mix) for i in range(3))

    draw = ImageDraw.Draw(img, "RGBA")

    for x in range(0, width, 72):
        draw.line([(x, 0), (x, height)], fill=(68, 215, 182, 17), width=1)
    for y in range(0, height, 72):
        draw.line([(0, y), (width, y)], fill=(110, 168, 255, 14), width=1)

    for _ in range(170):
        x = RANDOM.randrange(80, width - 80)
        y = RANDOM.randrange(80, height - 80)
        length = RANDOM.randrange(90, 320)
        horizontal = RANDOM.random() > 0.38
        color = RANDOM.choice([
            (68, 215, 182, 72),
            (110, 168, 255, 60),
            (255, 209, 102, 42),
            (255, 92, 138, 34),
        ])
        if horizontal:
            draw.line([(x, y), (min(width - 40, x + length), y)], fill=color, width=2)
            if RANDOM.random() > 0.55:
                draw.line([(x + length, y), (x + length, min(height - 40, y + RANDOM.randrange(36, 150)))], fill=color, width=2)
        else:
            draw.line([(x, y), (x, min(height - 40, y + length))], fill=color, width=2)
            if RANDOM.random() > 0.55:
                draw.line([(x, y + length), (min(width - 40, x + RANDOM.randrange(36, 170)), y + length)], fill=color, width=2)

        if RANDOM.random() > 0.34:
            radius = RANDOM.choice([3, 4, 5])
            draw.rectangle((x - radius, y - radius, x + radius, y + radius), outline=color, width=1)

    for _ in range(55):
        x = RANDOM.randrange(0, width)
        y = RANDOM.randrange(0, height)
        w = RANDOM.randrange(120, 420)
        h = RANDOM.randrange(28, 110)
        draw.rectangle((x, y, min(width, x + w), min(height, y + h)), outline=(216, 230, 224, 14), width=1)

    img = img.filter(ImageFilter.GaussianBlur(0.25))
    draw = ImageDraw.Draw(img, "RGBA")
    draw.rectangle((0, 0, width - 1, height - 1), outline=(68, 215, 182, 28), width=2)
    img.save(ASSETS / "wallpaper.jpg", quality=92, optimize=True)


def make_logo(path: Path, size: int) -> None:
    img = Image.new("RGBA", (size, size), (9, 11, 15, 255))
    draw = ImageDraw.Draw(img, "RGBA")
    pad = int(size * 0.1)

    for i in range(size):
        t = i / (size - 1)
        color = (
            lerp(8, 18, t),
            lerp(12, 28, t),
            lerp(18, 24, t),
            255,
        )
        draw.line([(0, i), (size, i)], fill=color)

    draw.rounded_rectangle((pad, pad, size - pad, size - pad), radius=int(size * 0.12), outline=(68, 215, 182, 190), width=max(2, size // 80))
    draw.rounded_rectangle((pad * 1.5, pad * 1.5, size - pad * 1.5, size - pad * 1.5), radius=int(size * 0.08), outline=(110, 168, 255, 120), width=max(1, size // 140))

    center = size / 2
    for angle in range(0, 360, 45):
        rad = math.radians(angle)
        inner = size * 0.21
        outer = size * 0.36
        start = (center + math.cos(rad) * inner, center + math.sin(rad) * inner)
        end = (center + math.cos(rad) * outer, center + math.sin(rad) * outer)
        draw.line([start, end], fill=(255, 209, 102, 130), width=max(2, size // 100))

    draw.ellipse((size * 0.32, size * 0.32, size * 0.68, size * 0.68), outline=(68, 215, 182, 210), width=max(3, size // 70))
    draw.ellipse((size * 0.41, size * 0.41, size * 0.59, size * 0.59), fill=(68, 215, 182, 90), outline=(244, 247, 245, 180), width=max(1, size // 120))

    text = "EVIE"
    text_font = font(max(18, size // 7), bold=True)
    bbox = draw.textbbox((0, 0), text, font=text_font)
    x = (size - (bbox[2] - bbox[0])) / 2
    y = size * 0.72
    draw.text((x, y), text, font=text_font, fill=(244, 247, 245, 235))
    img.save(path)


def main() -> None:
    ASSETS.mkdir(exist_ok=True)
    ICONS.mkdir(exist_ok=True)
    make_wallpaper()
    make_logo(ASSETS / "logo.png", 512)
    make_logo(ICONS / "icon-192.png", 192)
    make_logo(ICONS / "icon-512.png", 512)


if __name__ == "__main__":
    main()
