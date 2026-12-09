#!/usr/bin/env python3
"""Split the website's Literata and Cormorant Garamond into unicode-range subsets.

    python3 tools/subset_fonts.py [literata|cormorant]   (needs the Python packages fonttools and brotli)

The plugin's fonts/Literata*.ttf are whole fonts, about 400 KB each as woff2.
A browser reading English needs a fifth of that, so the site serves four
slices per style and lets `unicode-range` fetch only the ones a page uses:
latin, latin-ext, cyrillic, and `more` (everything else in the font: Greek,
Vietnamese, the rarer symbols), so no character of the full font is lost.
Every slice keeps both variable axes and the layout features a browser turns
on by itself (kerning, ligatures, marks, localised forms); the site asks for
no others.

Cormorant Garamond sets the verse on an artwork share card (app/share.js): the
italic for the words, the upright for the reference. It is not in the plugin,
so its two variable fonts are fetched once from google/fonts into
.sources/fonts/ (git-ignored). Its licence is web/fonts/OFL-CormorantGaramond.txt.

It writes web/fonts/<stem>-<slice>.woff2 and prints the @font-face rules that
web/style.css carries. Run it again only when a font changes; name a family to
do only that one.
"""
import hashlib
import os
import sys
import urllib.parse
import urllib.request

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))

# The ranges Google Fonts uses for the same slices.
SLICES = [
    ("latin", "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"),
    ("latin-ext", "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"),
    ("cyrillic", "U+0301,U+0400-052F,U+1C80-1C8A,U+20B4,U+2DE0-2DFF,U+A640-A69F,U+FE2E-FE2F,U+2116"),
]


def points(text):
    found = set()
    for part in text.split(","):
        ends = part.replace("U+", "").split("-")
        found.update(range(int(ends[0], 16), int(ends[-1], 16) + 1))
    return found


def ranges(codes):
    parts, codes = [], sorted(codes)
    start = last = codes[0]
    for code in codes[1:] + [None]:
        if code is not None and code == last + 1:
            last = code
            continue
        parts.append("U+%04X" % start if start == last else "U+%04X-%04X" % (start, last))
        start = last = code
    return ",".join(parts)


# A fixed commit of google/fonts, and the SHA-256 each file must have.
GOOGLE = "https://raw.githubusercontent.com/google/fonts/28bc5f04830e4c1355ed94d407e545c36f412a9e/ofl/cormorantgaramond/"
SHA256 = {
    "CormorantGaramond-Italic[wght].ttf": "0f48ea6abb2084537854f7174c470991a463b13036309e3b50a81511611c530d",
    "CormorantGaramond[wght].ttf": "b20b7d9626dd956b2c5e558692ad328b1f19e3275e2782db4fa07670d83f35e0",
}
# key: family, weight range, (source file, style, stem) per style, and whether
# to keep the `more` slice. Cormorant sets only the Latin and Cyrillic
# translations, so its rest (Vietnamese, symbols) is not served.
FAMILIES = {
    "literata": ("Literata", "200 900", [("Literata.ttf", "normal", "literata"), ("Literata-Italic.ttf", "italic", "literata-italic")], True),
    "cormorant": ("Cormorant Garamond", "300 700", [("CormorantGaramond[wght].ttf", "normal", "cormorant"),
                                                    ("CormorantGaramond-Italic[wght].ttf", "italic", "cormorant-italic")], False),
}


def source_path(key, source):
    if key == "literata":
        return os.path.join(ROOT, "fonts", source)
    path = os.path.join(ROOT, ".sources", "fonts", source)
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        urllib.request.urlretrieve(GOOGLE + urllib.parse.quote(source), path)
    with open(path, "rb") as handle:
        digest = hashlib.sha256(handle.read()).hexdigest()
    if digest != SHA256[source]:
        os.remove(path)
        sys.exit("subset_fonts: %s does not match its SHA-256" % source)
    return path


def main():
    rules = []
    wanted = sys.argv[1:] or list(FAMILIES)
    for key, source, style, stem in ((key, *face) for key in wanted for face in FAMILIES[key][2]):
        family, weights = FAMILIES[key][:2]
        path = source_path(key, source)
        have = set(TTFont(path).getBestCmap())
        taken, slices = set(), []
        for name, text in SLICES:
            codes = (points(text) & have) - taken
            taken |= codes
            slices.append((name, text, codes))
        rest = have - taken
        if FAMILIES[key][3]:
            slices.append(("more", ranges(rest), rest))
        # Later rules win where ranges overlap, so the common slice goes last.
        for name, text, codes in reversed(slices):
            options = subset.Options()
            options.flavor = "woff2"
            options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
            options.notdef_outline = True
            font = subset.load_font(path, options)
            subsetter = subset.Subsetter(options)
            subsetter.populate(unicodes=sorted(codes))
            subsetter.subset(font)
            out = os.path.join(ROOT, "web", "fonts", f"{stem}-{name}.woff2")
            subset.save_font(font, out, options)
            print(f"# {os.path.basename(out)}: {len(codes)} characters, {os.path.getsize(out) // 1024} KB")
            rules.append(f'@font-face {{ font-family: "{family}"; font-style: {style}; font-weight: {weights}; font-display: swap; '
                         f'src: url(fonts/{stem}-{name}.woff2) format("woff2");\n  unicode-range: {text}; }}')
    print("\n".join(rules))


if __name__ == "__main__":
    main()
