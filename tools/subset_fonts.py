#!/usr/bin/env python3
"""Split the website's Literata, Cormorant Garamond and Pinyon Script into unicode-range subsets.

    python3 tools/subset_fonts.py [literata|cormorant|pinyon|plugin]   (needs the Python packages fonttools and brotli)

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

Pinyon Script is one more face the card editor offers for the verse, a formal
round hand. It is fetched the same way, sliced the same way, and registered by
app/share.js only when a reader chooses it. Beside its slices it gets
pinyon-sample.woff2, a kilobyte or two holding only the letters "Ag", which is
all the editor's typeface picker shows of a face that has not been chosen. Its
licence is web/fonts/OFL-PinyonScript.txt. (It was chosen over faces that
reserve their name, which a subset may not keep.)

It writes web/fonts/<stem>-<slice>.woff2 and prints the @font-face rules that
web/style.css carries. Run it again only when a font changes; name a family to
do only that one.

`plugin` writes the faces the plugin's own artwork card offers beside Literata
(ArtCard.qml): fonts/CormorantGaramond-MediumItalic.ttf and
fonts/CormorantGaramond-Medium.ttf, fonts/Newsreader-Card.ttf,
fonts/Inter-Card.ttf and fonts/PinyonScript-Card.ttf. Qt reads a plain
TrueType file more surely than a variable one, so each is one instance of its
variable font (Cormorant at weight 500, Newsreader at 400 and optical size 60,
Inter at 500 and optical size 14), cut down to the three slices above so far
as the font has them, and named apart from any font of the system's
("Cormorant Garamond Medium", "Newsreader Card", "Inter Card", "Pinyon Script
Card"). Newsreader and Inter come from the same fixed commit of google/fonts.
It is not among the families done by default.
"""
import hashlib
import os
import sys
import urllib.parse
import urllib.request

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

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
GOOGLE = "https://raw.githubusercontent.com/google/fonts/28bc5f04830e4c1355ed94d407e545c36f412a9e/ofl/"
FOLDER = {"cormorant": "cormorantgaramond", "pinyon": "pinyonscript", "newsreader": "newsreader", "inter": "inter"}
SHA256 = {
    "CormorantGaramond-Italic[wght].ttf": "0f48ea6abb2084537854f7174c470991a463b13036309e3b50a81511611c530d",
    "CormorantGaramond[wght].ttf": "b20b7d9626dd956b2c5e558692ad328b1f19e3275e2782db4fa07670d83f35e0",
    "PinyonScript-Regular.ttf": "4aab130a6ed27f8b8117738c84a5602edf9300cdcc0651a9a65bf96f451ac29a",
    "Newsreader[opsz,wght].ttf": "8a08d13f8a6c0d51be379a60af84f945f65369a67e509ee3c3bdcc421254d7c1",
    "Inter[opsz,wght].ttf": "29160a80ff49ddcab2c97711247e08b1fab27a484a329ce8b813d820dc559031",
}
# The faces whose picker sample is cut as its own tiny file.
SAMPLE = {"pinyon": "Ag"}
# key: family, weight range, (source file, style, stem) per style, and whether
# to keep the `more` slice. Cormorant sets only the Latin and Cyrillic
# translations, so its rest (Vietnamese, symbols) is not served.
FAMILIES = {
    "literata": ("Literata", "200 900", [("Literata.ttf", "normal", "literata"), ("Literata-Italic.ttf", "italic", "literata-italic")], True),
    "cormorant": ("Cormorant Garamond", "300 700", [("CormorantGaramond[wght].ttf", "normal", "cormorant"),
                                                    ("CormorantGaramond-Italic[wght].ttf", "italic", "cormorant-italic")], False),
    "pinyon": ("Pinyon Script", "400", [("PinyonScript-Regular.ttf", "normal", "pinyon")], False),
}


def source_path(key, source):
    if key == "literata":
        return os.path.join(ROOT, "fonts", source)
    path = os.path.join(ROOT, ".sources", "fonts", source)
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        urllib.request.urlretrieve(GOOGLE + FOLDER[key] + "/" + urllib.parse.quote(source), path)
    with open(path, "rb") as handle:
        digest = hashlib.sha256(handle.read()).hexdigest()
    if digest != SHA256[source]:
        os.remove(path)
        sys.exit("subset_fonts: %s does not match its SHA-256" % source)
    return path


# The plugin's own faces: family key, source, file written, the family it is
# named, style name, italic, and the place on the variable font's axes it is
# cut at. Newsreader is cut at the optical size the verse is set near, and
# Inter at its text size, the one the website's slices carry.
PLUGIN_FACES = [
    ("cormorant", "CormorantGaramond-Italic[wght].ttf", "CormorantGaramond-MediumItalic.ttf", "Cormorant Garamond Medium", "Italic", True, {"wght": 500}),
    ("cormorant", "CormorantGaramond[wght].ttf", "CormorantGaramond-Medium.ttf", "Cormorant Garamond Medium", "Regular", False, {"wght": 500}),
    ("newsreader", "Newsreader[opsz,wght].ttf", "Newsreader-Card.ttf", "Newsreader Card", "Regular", False, {"wght": 400, "opsz": 60}),
    ("inter", "Inter[opsz,wght].ttf", "Inter-Card.ttf", "Inter Card", "Regular", False, {"wght": 500, "opsz": 14}),
    ("pinyon", "PinyonScript-Regular.ttf", "PinyonScript-Card.ttf", "Pinyon Script Card", "Regular", False, None),
]


def plugin_fonts():
    codes = set()
    for _, text in SLICES:
        codes |= points(text)
    total = 0
    for key, source, out, family, style, italic, axes in PLUGIN_FACES:
        font = TTFont(source_path(key, source))
        if axes:
            font = instancer.instantiateVariableFont(font, axes)
        options = subset.Options()
        options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
        options.notdef_outline = True
        subsetter = subset.Subsetter(options)
        subsetter.populate(unicodes=sorted(codes & set(font.getBestCmap())))
        subsetter.subset(font)
        # One plain family, with nothing left that names the variable font it
        # came from, and a name no font already on the system answers to.
        full = family + ("" if style == "Regular" else " " + style)
        names = {1: family, 2: style, 3: full + ";omarchy-bible", 4: full, 6: full.replace(" ", "")}
        for record in font["name"].names:
            if record.nameID in names:
                record.string = names[record.nameID]
        if axes:
            font["OS/2"].usWeightClass = axes["wght"]
        font["OS/2"].fsSelection = (font["OS/2"].fsSelection & ~(1 | 32 | 64)) | (1 if italic else 64)
        font["head"].macStyle = 2 if italic else 0
        if "STAT" in font:
            del font["STAT"]
        path = os.path.join(ROOT, "fonts", out)
        font.save(path)
        total += os.path.getsize(path)
        print(f"# fonts/{out}: {len(font.getBestCmap())} characters, {os.path.getsize(path) // 1024} KB")
    print(f"# {total // 1024} KB in all")


def main():
    rules = []
    wanted = sys.argv[1:] or list(FAMILIES)
    if "plugin" in wanted:
        plugin_fonts()
        wanted = [key for key in wanted if key != "plugin"]
        if not wanted:
            return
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
        if key in SAMPLE:
            slices.append(("sample", "", {ord(letter) for letter in SAMPLE[key]}))
        # Later rules win where ranges overlap, so the common slice goes last.
        for name, text, codes in reversed(slices):
            # A slice the font has next to nothing of is not worth a request.
            if len(codes) < 20 and name != "sample":
                continue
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
            if name == "sample":
                continue
            rules.append(f'@font-face {{ font-family: "{family}"; font-style: {style}; font-weight: {weights}; font-display: swap; '
                         f'src: url(fonts/{stem}-{name}.woff2) format("woff2");\n  unicode-range: {text}; }}')
    print("\n".join(rules))


if __name__ == "__main__":
    main()
