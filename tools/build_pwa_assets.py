#!/usr/bin/env python3
"""Draw the website's install assets: icons, shortcut icons and iOS startup images.

    python3 tools/build_pwa_assets.py        (needs rsvg-convert, from librsvg)

Everything is the dove of the splash, drawn from the path in web/app/core.js,
so the set stays in step. It writes into web/icons/ and web/splash/ and prints the
<link rel="apple-touch-startup-image"> tags that web/index.html carries. The
install-sheet screenshots in web/screens/ are taken from the running site, not
drawn here. Run it again only when the mark or the colours change.
"""
import os
import re
import subprocess

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
ICONS = os.path.join(ROOT, "web", "icons")
SPLASH = os.path.join(ROOT, "web", "splash")
DARK, LIGHT = ("#0f0e0c", "#ece6da"), ("#f4efe4", "#211d17")

# The mark's number, which the icons' addresses carry (?v=) in index.html and
# manifest.webmanifest: a browser or an installed app that has the old picture
# under the old address asks again. Raise it, there and here, with the mark.
MARK = 2

# The tile behind the icons is the dark paper with a little light at its
# middle, and the dove on it is the light paper: the whitest the reader has.
TILE_GLOW, WHITE = "#2a2620", "#f4efe4"


# The dove, its height on the sigil's 40-unit square and the point of it that
# goes in the middle are the page's own (web/app/core.js).
def page_mark():
    with open(os.path.join(ROOT, "web", "app", "core.js"), encoding="utf-8") as handle:
        source = handle.read()
    path = re.search(r'export const DOVE = "([^"]+)"', source).group(1)
    tall = float(re.search(r"export const DOVE_TALL = ([\d.]+)", source).group(1))
    mid = re.search(r"export const DOVE_MID = \[([\d.]+), ([\d.]+)\]", source)
    return path, tall, (float(mid.group(1)), float(mid.group(2)))


DOVE, DOVE_TALL, DOVE_MID = page_mark()


# The dove on a square of `box` units, `tall` of them high.
def dove(ink, box=40, tall=DOVE_TALL):
    k = tall / 100
    return (f'<path transform="translate({box / 2 - DOVE_MID[0] * k:.3f} {box / 2 - DOVE_MID[1] * k:.3f}) scale({k:.4f})" '
            f'd="{DOVE}" fill="{ink}"/>')


# The sigil on a 40-unit square: the dotted ring, the dove.
def sigil(ink, white=None):
    return (f'<circle cx="20" cy="20" r="19" stroke="{ink}" stroke-opacity="0.3" stroke-width="0.7" stroke-dasharray="1.2 3.2"/>'
            + dove(white or ink))


def placed(width, height, size, ink, body=None):
    scale = size / 40
    return (f'<g transform="translate({(width - size) / 2} {(height - size) / 2}) scale({scale})" fill="none">'
            f'{body or sigil(ink)}</g>')


def svg(width, height, inner, paper=None, glow=False):
    back = f'<rect width="{width}" height="{height}" fill="{paper}"/>' if paper else ""
    if glow:
        back += (f'<defs><radialGradient id="glow"><stop offset="0" stop-color="{TILE_GLOW}"/>'
                 f'<stop offset="1" stop-color="{TILE_GLOW}" stop-opacity="0"/></radialGradient></defs>'
                 f'<rect width="{width}" height="{height}" fill="url(#glow)"/>')
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}">{back}{inner}</svg>'


def png(path, source, width, height):
    subprocess.run(["rsvg-convert", "-w", str(width), "-h", str(height), "-o", path], input=source.encode(), check=True)


def write(path, text):
    with open(path, "w", encoding="utf-8") as handle:
        handle.write(text + "\n")


# The reader's own line icons (web/app/core.js), on a 24-unit square. Today
# keeps the morning star: it is the verse of the day's glyph, not the app's mark.
GLYPHS = {
    "today": '<path d="M12 3Q13.7 10.3 19.2 12Q13.7 13.7 12 21Q10.3 13.7 4.8 12Q10.3 10.3 12 3z" fill="{ink}"/>',
    "library": '<path d="M5 4.5h10.5A2.5 2.5 0 0 1 18 7v12.5H7.5A2.5 2.5 0 0 1 5 17z"/><path d="M5 17a2.5 2.5 0 0 1 2.5-2.5H18"/>',
    "search": '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L20 20"/>',
}

# iPhones in portrait: CSS width, CSS height, pixel ratio.
PHONES = [
    (440, 956, 3),  # 16 Pro Max, 17 Pro Max
    (430, 932, 3),  # 14 Pro Max, 15 and 16 Plus, 15 Pro Max
    (428, 926, 3),  # 12 and 13 Pro Max, 14 Plus
    (420, 912, 3),  # Air
    (402, 874, 3),  # 16 Pro, 17, 17 Pro
    (393, 852, 3),  # 14 Pro, 15, 15 Pro, 16
    (390, 844, 3),  # 12, 13, 14, 16e
    (375, 812, 3),  # X, XS, 11 Pro, 12 and 13 mini
    (414, 896, 3),  # XS Max, 11 Pro Max
    (414, 896, 2),  # XR, 11
    (375, 667, 2),  # SE
]


def main():
    os.makedirs(SPLASH, exist_ok=True)
    paper, ink = DARK

    # The icon fills its square. The maskable one keeps the whole mark inside
    # the middle 80% (its ring reaches 76%), so any launcher's mask leaves it
    # whole.
    icon = svg(512, 512, placed(512, 512, 440, ink, sigil(ink, WHITE)), paper, glow=True)
    maskable = svg(512, 512, placed(512, 512, 410, ink, sigil(ink, WHITE)), paper, glow=True)
    write(os.path.join(ICONS, "icon.svg"), icon)
    write(os.path.join(ICONS, "maskable.svg"), maskable)
    for size in (192, 512):
        png(os.path.join(ICONS, f"icon-{size}.png"), icon, size, size)
        png(os.path.join(ICONS, f"maskable-{size}.png"), maskable, size, size)
    png(os.path.join(ICONS, "apple-touch-icon.png"), icon, 180, 180)
    # Monochrome: only the alpha channel is read, so it is the dove alone.
    mono = svg(512, 512, dove("#fff", 512, 330))
    write(os.path.join(ICONS, "monochrome.svg"), mono)
    png(os.path.join(ICONS, "monochrome-512.png"), mono, 512, 512)
    # The tab's icon is too small for the ring: the dove on a rounded tile.
    favicon = svg(24, 24, f'<rect width="24" height="24" rx="5" fill="{paper}"/>' + dove(WHITE, 24, 18))
    write(os.path.join(ICONS, "favicon.svg"), favicon)
    png(os.path.join(ICONS, "favicon-32.png"), favicon, 32, 32)

    for name, glyph in GLYPHS.items():
        body = (f'<g transform="translate(26 26) scale(1.8333)" fill="none" stroke="{ink}" stroke-width="1.6" '
                f'stroke-linecap="round" stroke-linejoin="round">{glyph.format(ink=ink)}</g>')
        if name == "today":
            body = body.replace(f'stroke="{ink}"', 'stroke="none"')
        png(os.path.join(ICONS, f"shortcut-{name}.png"), svg(96, 96, body, paper), 192, 192)

    # iOS shows a startup image only when its media query names the device
    # exactly, so there is one a size, in each scheme.
    tags = []
    for width, height, ratio in PHONES:
        for scheme, (back, fore) in (("light", LIGHT), ("dark", DARK)):
            w, h = width * ratio, height * ratio
            name = f"{w}x{h}-{scheme}.png"
            png(os.path.join(SPLASH, name), svg(w, h, placed(w, h, 96 * ratio, fore), back), w, h)
            tags.append(f'<link rel="apple-touch-startup-image" href="splash/{name}?v={MARK}" media="(device-width: {width}px) and (device-height: {height}px) '
                        f'and (-webkit-device-pixel-ratio: {ratio}) and (orientation: portrait) and (prefers-color-scheme: {scheme})">')
    print("\n".join(tags))


if __name__ == "__main__":
    main()
