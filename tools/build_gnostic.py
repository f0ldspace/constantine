#!/usr/bin/env python3
"""Turn the public-domain Gnostic Gospel translations into the panel's data.

Every text here is in the public domain; LICENSES.md quotes each dedication.

  - Mary and Judas: Mark M. Mattison, from the Gnostic Gospels reading
    edition's wiki (Markdown), read at a pinned commit.
  - Thomas, Truth and Philip: Mark M. Mattison, from his pages at
    luminescence-llc.net (formerly gospels.net).
  - Hypostasis of the Archons, On the Origin of the World, Thunder, Dialogue of
    the Savior and the Gospel of the Egyptians: Samuel Zinner, edited by Mark
    M. Mattison, from the Nag Hammadi pages at luminescence-llc.net.
  - Apocryphon of John: Samuel Zinner, edited by Mark M. Mattison, from the
    Codex II column of Other Gospels' edition (its JSON data file).

tools/fetch_gnostic.sh downloads all of them and checks their digests. Each
text becomes one book of one chapter:

  - Thomas keeps its sayings as verses (the prologue opens saying 1, under a
    "Prologue" heading), with Mattison's saying titles as headings.
  - The Apocryphon keeps its sections as verses, the section titles as
    headings; the sentences of a section read as one paragraph.
  - Mary and Judas keep their manuscript page numbers as headings, with a
    paragraph to a verse.
  - The other texts have no numbering of their own, so a paragraph (or a
    stanza, in Thunder) is a verse and the translators' section titles are
    headings. Line breaks stay as poetry lines.

Codex page numbers, footnote markers and the translators' notes are left out.

Usage:
    python3 tools/build_gnostic.py .sources/gnostic-wiki .sources/gnostic-pd data
"""
from __future__ import annotations

import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

MATTISON = "Mark M. Mattison (public domain)"
ZINNER = "Samuel Zinner, ed. Mark M. Mattison (public domain)"

# Reading order: id, name, abbr, source label, where, file, how.
TEXTS = [
    ("gth", "Gospel of Thomas", "Thom", MATTISON + " · Nag Hammadi II,2",
     "pd", "thomas.html", "sayings"),
    ("gmary", "Gospel of Mary", "Mary", MATTISON + " · Berlin Codex 8502",
     "wiki", "Gospel of Mary.md", "pages"),
    ("gtruth", "Gospel of Truth", "Truth", MATTISON + " · Nag Hammadi I,3",
     "pd", "truth.html", "flow"),
    ("apocjn", "Apocryphon of John", "Ap. John", ZINNER + " · Nag Hammadi II,1",
     "pd", "john.json", "othergospels"),
    ("gphil", "Gospel of Philip", "G.Phil", MATTISON + " · Nag Hammadi II,3",
     "pd", "philip.html", "flow"),
    ("gjudas", "Gospel of Judas", "Judas", MATTISON + " · Codex Tchacos",
     "wiki", "Gospel of Judas.md", "pages"),
    ("hyparch", "Hypostasis of the Archons", "Hyp. Arch.", ZINNER + " · Nag Hammadi II,4",
     "pd", "archons.html", "flow"),
    ("origin", "On the Origin of the World", "Origin", ZINNER + " · Nag Hammadi II,5",
     "pd", "origin.html", "flow"),
    ("thunder", "The Thunder, Perfect Mind", "Thunder", ZINNER + " · Nag Hammadi VI,2",
     "pd", "thunder.html", "flow"),
    ("dialsav", "Dialogue of the Savior", "Dialogue", ZINNER + " · Nag Hammadi III,5",
     "pd", "dialogue.html", "flow"),
    ("gemypt", "Gospel of the Egyptians", "Egyptians", ZINNER + " · Nag Hammadi III,2",
     "pd", "sacred-book.html", "flow"),
]

# Headings that only repeat the work's own title.
TITLES = {
    "dialsav": ["The Dialogue of the Savior"],
    "thunder": ["The Thunder, Perfect Mind"],
}

# The Gospel of the Egyptians page carries Codex III and then Codex IV; the
# book is Codex III, as in the usual editions.
RANGES = {"gemypt": ("Nag Hammadi Codex III", "Nag Hammadi Codex IV")}

# Codex III has lost pages 45-48. As in Böhlig and Wisse's edition, the gap is
# read from Codex IV, which the same page translates: from where its text
# leaves the last words of Codex III page 44 to where Codex III page 49 picks
# up again. The editors' note marking the gap becomes a heading.
SPLICES = {
    "gemypt": {
        "gap": "(Codex III pages 45-48 missing",
        "first": "[. . . un]speakable, [. . ., beyond] answer",
        "last": "He [then] appeared in the manifested",
        "heading": "Codex III pages 45–48 are missing; this passage follows Codex IV",
    },
}

# Slips in the published pages, mended in the source before it is parsed.
# Each must match exactly once, so a changed page is noticed.
FIXES = {
    # A stray "18 1" (a note number and a line number) left in the text.
    "thunder": [("</a>] 18 1 I appear", "</a>] I appear")],
}

# Sentinels used while a paragraph still carries its inline markup.
PAGE, NOTE, EM_ON, EM_OFF, B_ON, B_OFF = "\x01", "\x06", "\x02", "\x03", "\x04", "\x05"
SENTINELS = PAGE + NOTE + EM_ON + EM_OFF + B_ON + B_OFF


def u16(text: str) -> int:
    """Length in UTF-16 code units, which is what JavaScript string indices count."""
    return len(text.encode("utf-16-le")) // 2


# ---- Verses ------------------------------------------------------------------
class Verse:
    """One verse built from headings, prose paragraphs and poetry lines."""

    def __init__(self, number: int):
        self.number = number
        self.text = ""
        self.marks: list[list] = []
        self.spans: list[list[int]] = []
        self.pending: list[list] = []

    def heading(self, title: str, level: int = 1) -> None:
        self.pending.append([7, level, title])

    def _append(self, line: str, kind: int | None, level: int = 0) -> None:
        plain, spans = styled(line)
        if not plain:
            return
        if self.text:
            self.text += " "
        offset = u16(self.text)
        for kind_, level_, title in self.pending:
            self.marks.append([offset, kind_, level_, title])
        self.pending = []
        if kind is not None:
            self.marks.append([offset, kind, level, ""])
        for start, stop, style in spans:
            self.spans.append([offset + start, offset + stop, style])
        self.text += plain

    def paragraph(self, lines: list[str], how: str = "p") -> None:
        """Prose (one line), poetry (several lines), centered or right lines."""
        if how in ("c", "r"):
            for line in lines:
                self._append(line, 4 if how == "c" else 3)
        elif len(lines) > 1:
            for line in lines:
                self._append(line, 2, 1)
        elif lines:
            # A paragraph mark even on a verse's first line: each of the
            # translators' paragraphs starts a block of its own.
            self._append(lines[0], 0)

    def row(self) -> list:
        return [self.number, self.number, self.text, self.marks, self.spans]


def styled(line: str) -> tuple[str, list[list[int]]]:
    """Strip the emphasis sentinels, returning the text and its style spans."""
    out: list[str] = []
    spans: list[list[int]] = []
    open_at: dict[int, int] = {}
    size = 0
    for ch in line:
        if ch in (EM_ON, B_ON):
            open_at.setdefault(3 if ch == EM_ON else 5, size)
        elif ch in (EM_OFF, B_OFF):
            style = 3 if ch == EM_OFF else 5
            if style in open_at:
                start = open_at.pop(style)
                if size > start:
                    spans.append([start, size, style])
        elif ch not in SENTINELS:
            out.append(ch)
            size += u16(ch)
    for style, start in open_at.items():
        if size > start:
            spans.append([start, size, style])
    plain = "".join(out)
    lead = u16(plain) - u16(plain.lstrip())
    plain = plain.strip()
    fixed = []
    for start, stop, style in sorted(spans):
        start = min(max(0, start - lead), u16(plain))
        stop = min(max(start, stop - lead), u16(plain))
        # Emphasis on bare punctuation or spaces is an editing artefact.
        if stop > start and re.search(r"\w", plain[start:stop]):
            fixed.append([start, stop, style])
    return plain, fixed


def tidy(line: str) -> str:
    """Normalise the spacing of one line that still carries sentinels."""
    line = line.replace("\xa0", " ").replace("​", "")
    # A page number inside a hyphenated word: "ninety- **32** nine".
    line = re.sub(r"(\w-)\s*(?:\[\s*" + PAGE + r"\s*\]|" + B_ON + r"\s*\d+\s*" + B_OFF + r")\s*",
                  r"\1", line)
    # Codex page numbers, linked to the manuscript photographs: "[86] ".
    line = re.sub(r"\s*\[\s*" + PAGE + r"\s*\]", "", line)
    line = line.replace(PAGE, "")
    # Footnote markers, and the space they leave before punctuation.
    line = re.sub(r"\s*" + NOTE + r"(?=[,.;:!?”’)\]])", "", line)
    line = line.replace(NOTE, "")
    # Bold page numbers inside Mattison's paragraphs: "**52** it's good".
    line = re.sub(B_ON + r"\s*\d+\s*" + B_OFF + r"\s*", "", line)
    # Emphasis that holds nothing but space.
    line = re.sub(EM_ON + r"(\s*)" + EM_OFF, r"\1", line)
    line = re.sub(B_ON + r"(\s*)" + B_OFF, r"\1", line)
    # Mattison marks a corrected scribal error /thus\; Zinner, like the
    # other texts here, <thus>. One sign reads better, and a backslash is
    # what the data checker takes for a stray USFM marker.
    line = re.sub(r"/([^/\\]+)\\", r"<\1>", line)
    line = re.sub(r"[ \t]+", " ", line)
    return line.strip()


def plain_of(line: str) -> str:
    return "".join(ch for ch in line if ch not in SENTINELS).strip()


# ---- Squarespace pages (luminescence-llc.net) ----------------------------------
class Paragraph:
    def __init__(self, tag: str, align: str, raw: str, level: int = 1):
        self.tag = tag
        self.align = align  # "c" centered, "r" right, "" as the text runs
        self.centered = bool(align)
        self.level = level
        lines = [tidy(line) for line in raw.split("\n")]
        self.lines = [line for line in lines if plain_of(line)]
        joined = " ".join(self.lines)
        match = re.fullmatch(B_ON + r"([^" + B_ON + B_OFF + r"]+)" + B_OFF, joined.strip())
        heading = plain_of(match.group(1)) if match else ""
        if not heading and tag[0] == "h":
            heading = plain_of(joined)
        # A stray closing quote: First “I Am” Speech"
        if heading.endswith('"') and heading.count('"') == 1:
            heading = heading[:-1].rstrip()
        self.heading = re.sub(r"\s+", " ", heading).strip()

    @property
    def plain(self) -> str:
        return plain_of(" ".join(self.lines))


class InlineParser(HTMLParser):
    """One paragraph's inline HTML to text with sentinels."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out: list[str] = []
        self.links: list[str] = []

    def skipping(self) -> bool:
        return any(link in ("note", "page") for link in self.links)

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            href = dict(attrs).get("href") or ""
            if href.startswith("#_ftn"):
                kind = "note"
            elif "ccdl.claremont.edu" in href:
                kind = "page"
            else:
                kind = "keep"
            if kind != "keep" and not self.skipping():
                self.out.append(NOTE if kind == "note" else PAGE)
            self.links.append(kind)
            return
        if self.skipping():
            return
        if tag == "br":
            self.out.append("\n")
        elif tag in ("em", "i"):
            self.out.append(EM_ON)
        elif tag in ("strong", "b"):
            self.out.append(B_ON)

    def handle_endtag(self, tag):
        if tag == "a":
            if self.links:
                self.links.pop()
            return
        if self.skipping():
            return
        if tag in ("em", "i"):
            self.out.append(EM_OFF)
        elif tag in ("strong", "b"):
            self.out.append(B_OFF)

    def handle_data(self, data):
        if not self.skipping():
            self.out.append(data.replace("\n", " "))


def page_paragraphs(html_text: str) -> list[Paragraph]:
    out = []
    blocks = re.findall(r'<div class="sqs-html-content"[^>]*>(.*?)</div>', html_text, flags=re.S)
    for block in blocks:
        for tag, attrs, inner in re.findall(r"<(p|h[1-4])(\s[^>]*)?>(.*?)</\1>", block, flags=re.S):
            parser = InlineParser()
            parser.feed(inner)
            parser.close()
            align = re.search(r"text-align:\s*(center|right)", attrs or "")
            paragraph = Paragraph(tag, align.group(1)[0] if align else "", "".join(parser.out))
            if paragraph.lines:
                out.append(paragraph)
    return out


def body_paragraphs(book_id: str, html_text: str) -> list[Paragraph]:
    """The reading text: after the symbols legend, before the notes."""
    for old, new in FIXES.get(book_id, []):
        if html_text.count(old) != 1:
            raise SystemExit(f"{book_id}: the fix for {old!r} no longer applies")
        html_text = html_text.replace(old, new)
    paragraphs = page_paragraphs(html_text)
    start = next(i for i, p in enumerate(paragraphs) if p.plain.startswith("Symbols"))
    start += 1 if len(paragraphs[start].lines) > 1 else 2
    if book_id in RANGES:
        first, last = RANGES[book_id]
        start = next(i for i, p in enumerate(paragraphs) if p.heading == first) + 1
        stop = next(i for i, p in enumerate(paragraphs) if p.heading == last)
    else:
        stop = next(i for i, p in enumerate(paragraphs)
                    if i > start and p.heading in ("Notes", "Notes on Translation"))
    body = paragraphs[start:stop]
    if book_id in SPLICES:
        splice = SPLICES[book_id]
        gap = next(i for i, p in enumerate(body) if p.plain.startswith(splice["gap"]))
        rest = paragraphs[stop:]
        first = next(i for i, p in enumerate(rest) if p.plain.startswith(splice["first"]))
        last = next(i for i, p in enumerate(rest) if p.plain.startswith(splice["last"]))
        heading = Paragraph("h3", "", B_ON + splice["heading"] + B_OFF, level=3)
        body[gap:gap + 1] = [heading] + rest[first:last + 1]
    return body


def same_title(heading: str, titles: list[str]) -> bool:
    key = re.sub(r"[^a-z]", "", heading.lower())
    return any(key == re.sub(r"[^a-z]", "", title.lower()) for title in titles)


def merge_broken(paragraphs: list[Paragraph]) -> list[Paragraph]:
    """Rejoin a prose paragraph the page split in mid-sentence."""
    out: list[Paragraph] = []
    for paragraph in paragraphs:
        prev = out[-1] if out else None
        if (prev and not prev.heading and not paragraph.heading and not prev.centered
                and not paragraph.centered and len(prev.lines) == 1 and len(paragraph.lines) == 1
                and re.search(r"[A-Za-z]$", prev.plain) and re.match(r"[a-z]", paragraph.plain)):
            print(f"    rejoined: …{prev.plain[-30:]} | {paragraph.plain[:30]}…")
            prev.lines[0] += " " + paragraph.lines[0]
            continue
        out.append(paragraph)
    return out


def parse_flow(book_id: str, html_text: str) -> list[list]:
    titles = TITLES.get(book_id, [])
    verses: list[Verse] = []
    pending: list[tuple[str, int]] = []
    last_plain = ""
    for paragraph in merge_broken(body_paragraphs(book_id, html_text)):
        if paragraph.heading:
            if not same_title(paragraph.heading, titles):
                pending.append((paragraph.heading, paragraph.level))
            continue
        if paragraph.centered and verses:
            # A closing title or doxology: it ends the last verse.
            verses[-1].paragraph(paragraph.lines, paragraph.align)
            continue
        # A sentence that runs on into the next paragraph ("being:" and then
        # a list of names) stays one verse.
        if verses and not pending and (re.search(r"[:,]$", last_plain)
                                       or re.match(r"[a-z]", paragraph.plain)):
            verses[-1].paragraph(paragraph.lines)
            last_plain = paragraph.plain
            continue
        verse = Verse(len(verses) + 1)
        for title, level in pending:
            verse.heading(title, level)
        pending = []
        verse.paragraph(paragraph.lines)
        verses.append(verse)
        last_plain = paragraph.plain
    return [verse.row() for verse in verses]


def parse_sayings(book_id: str, html_text: str) -> list[list]:
    """Thomas: "Saying N: Title" headings start the numbered sayings."""
    verses: list[Verse] = []
    current: Verse | None = None
    for paragraph in body_paragraphs(book_id, html_text):
        if paragraph.heading:
            match = re.match(r"Saying (\d+):\s*(.*)$", paragraph.heading)
            if paragraph.heading == "Prologue":
                current = Verse(1)
                current.heading("Prologue")
                verses.append(current)
            elif match:
                number = int(match.group(1))
                if current and current.number == number:
                    # Saying 1 continues the prologue's verse, under its
                    # heading: a heading inside a verse would print above it.
                    continue
                current = Verse(number)
                verses.append(current)
                current.heading(match.group(2))
            else:
                raise SystemExit(f"{book_id}: unexpected heading {paragraph.heading!r}")
            continue
        if current is None:
            raise SystemExit(f"{book_id}: text before the first saying: {paragraph.plain[:40]!r}")
        current.paragraph(paragraph.lines, paragraph.align or "p")
    numbers = [verse.number for verse in verses]
    if numbers != list(range(1, len(numbers) + 1)):
        raise SystemExit(f"{book_id}: sayings out of order: {numbers}")
    return [verse.row() for verse in verses]


# ---- Other Gospels JSON (the Apocryphon of John) -------------------------------
def og_text(text: str) -> str:
    """Other Gospels' inline markup to plain text."""
    text = re.sub(r"^\*\*\d+\.\*\*\s*", "", text)
    text = re.sub(r"«[^»]*»", "", text)                           # codex pages
    text = re.sub(r"\{([^{}|]*?)\s*\|\s*[^{}]*?\}", r"\1", text)   # links
    text = re.sub(r"\{([^{}]*?):\d+\}", r"\1", text)               # footnotes
    text = re.sub(r"⦅([^⦆]*?):[\d,]+⦆", r"\1", text)               # cyphers
    text = re.sub(r"</?(?:[a-z]|quote)>", "", text)                 # speakers
    for old, new in (("⸨", "("), ("⸩", ")"), ("〚", "["), ("〛", "]"),
                     ("‹", "<"), ("›", ">"), ("\t", ""), ("**", "")):
        text = text.replace(old, new)
    return re.sub(r"[ \t]+", " ", text).strip()


def parse_othergospels(book_id: str, raw: str, column: str = "codex-ii") -> list[list]:
    data = json.loads(raw)
    verses = []
    for index, chapter in enumerate(data["chapters"]):
        def classes(body):
            value = body.get("classes") or []
            return value if isinstance(value, list) else [value]
        body = next(b for b in chapter["bodies"] if column in classes(b))
        verse = Verse(index + 1)
        verse.heading(chapter["title"].strip())
        prose: list[str] = []
        centered: list[str] = []
        for sentence in body["body"]:
            if not sentence.strip():
                continue
            parts = sentence.split("\n")
            for part in parts:
                match = re.fullmatch(r"\s*<center>(.*)</center>\s*", part)
                if match:
                    centered.append(og_text(match.group(1)))
                elif og_text(part):
                    prose.append(og_text(part))
        verse.paragraph([" ".join(prose)])
        if centered:
            verse.paragraph(centered, "c")
        verses.append(verse.row())
    return verses


# ---- The reading edition's wiki (Mary and Judas) -------------------------------
ESCAPES = [("\\<", "<"), ("\\>", ">"), ("\\`", "`"), ("\\*", "*"), ("\\_", "_"),
           ("\\[", "["), ("\\]", "]"), ("\\ ", " "), ("\\\\", "\\")]


def wiki_body(text: str) -> str:
    """The reading text: after the front matter, before the PDF footer."""
    parts = text.split("\n---\n")
    if len(parts) >= 2:
        return parts[1].strip()
    return text.strip()


def wiki_paragraphs(text: str) -> list[str]:
    out = []
    for block in re.split(r"\n\s*\n", text):
        block = block.strip()
        if not block or block == "---":
            continue
        if block.startswith("PDF:") or block.startswith("*Text:"):
            continue
        out.append(block)
    return out


def wiki_clean(text: str) -> str:
    # Two lacunae written back to back: one ellipsis reads better than "][".
    text = text.replace("[...\\]\\[...]", "[...]")
    for old, new in ESCAPES:
        text = text.replace(old, new)
    text = re.sub(r"[ \t]+$", "", text, flags=re.M)
    return re.sub(r"\s+", " ", text).strip()


def wiki_inline(text: str) -> tuple[str, list[list[int]]]:
    """Strip markdown emphasis, returning the text and style spans."""
    text = re.sub(r"\*\*(.+?)\*\*", B_ON + r"\1" + B_OFF, text)
    text = re.sub(r"\*(.+?)\*", EM_ON + r"\1" + EM_OFF, text)
    return styled(text)


def parse_pages(text: str) -> list[list]:
    verses = []
    pending: list[list] = []
    number = 0
    for block in wiki_paragraphs(wiki_body(text)):
        match = re.match(r"^\*\*PAGE\s+(\d+)\*\*$", block)
        if match:
            pending.append([0, 7, 2, "PAGE " + match.group(1)])
            continue
        if block.startswith("*Pages 1 through 6 are missing.*"):
            pending.append([0, 7, 3, "Pages 1 through 6 are missing"])
            continue
        number += 1
        plain, spans = wiki_inline(wiki_clean(block))
        verses.append([number, number, plain, list(pending), spans])
        pending = []
    return verses


# ---- Build -------------------------------------------------------------------
def check(book_id: str, verses: list[list]) -> None:
    """Fail on conversion damage: markup, entities or note markers in the text."""
    bad = [
        (r"&[a-z]+;|&#\d+;", "an HTML entity"),
        (r"</?(?:a|b|i|p|br|em|strong|span|div|sup|center|quote)\b[^>]*>", "an HTML tag"),
        (r"[«»⦅⦆‹›]|\{[^}]*[:|][^}]*\}|\*\*|[" + SENTINELS + "]", "leftover markup"),
        (r"\[\d+\]|[A-Za-z]\d", "a note or page marker"),
        (r"\s[,;:!?](?!\S)|\s{2}", "stray spacing"),
    ]
    for verse in verses:
        for pattern, what in bad:
            match = re.search(pattern, verse[2])
            if match:
                around = verse[2][max(0, match.start() - 30):match.end() + 30]
                raise SystemExit(f"{book_id} {verse[0]}: {what}: …{around}…")


def main() -> int:
    if len(sys.argv) != 4:
        print(__doc__)
        return 2
    wiki, pages, out_dir = (Path(arg) for arg in sys.argv[1:])
    books = []
    chapters = []
    for book_id, name, abbr, source, where, filename, how in TEXTS:
        path = (wiki if where == "wiki" else pages) / filename
        if not path.exists():
            raise SystemExit(f"missing {path}; run tools/fetch_gnostic.sh")
        raw = path.read_text(encoding="utf-8")
        if how == "pages":
            verses = parse_pages(raw)
        elif how == "sayings":
            verses = parse_sayings(book_id, raw)
        elif how == "othergospels":
            verses = parse_othergospels(book_id, raw)
        else:
            verses = parse_flow(book_id, raw)
        if not verses:
            raise SystemExit(f"no verses parsed from {path}")
        check(book_id, verses)
        books.append([book_id, name, abbr, 1, 1, source])
        chapters.append(verses)
        print(f"{book_id:8} {len(verses):>4} verses  {sum(len(v[2].split()) for v in verses):>5} words  {name}")

    data = {
        "schema": 2,
        "id": "gnostic",
        "abbrev": "GNOS",
        "name": "Gnostic Gospels",
        "language": "en",
        "license": "Public domain",
        "copyright": "Translations by Mark M. Mattison and by Samuel Zinner (edited by Mark M. Mattison), "
                     "committed by their translators to the public domain. See LICENSES.md.",
        "books": books,
        "chapters": chapters,
    }
    out = out_dir / "gnostic.json"
    out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{out.name}: {len(books)} books, {sum(len(c) for c in chapters)} verses, "
          f"{out.stat().st_size / 1000:.0f} KB")

    index_path = out_dir / "index.json"
    index = {"schema": 2, "translations": []}
    if index_path.exists():
        try:
            index = json.loads(index_path.read_text(encoding="utf-8"))
        except ValueError:
            pass
    row = {"id": "gnostic", "abbrev": "GNOS", "name": data["name"], "books": len(books)}
    rows = index.get("translations", [])
    at = next((i for i, item in enumerate(rows) if item.get("id") == "gnostic"), None)
    if at is None:
        rows.append(row)
    else:
        rows[at] = row
    index = {"schema": 2, "translations": rows}
    index_path.write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
