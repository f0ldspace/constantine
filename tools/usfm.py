#!/usr/bin/env python3
"""A small USFM reader for the eBible.org source texts.

It converts one USFM book into the chapter/verse shape the panel reads:

    chapters[chapter] = [[number, numberEnd, text, marks, spans], ...]
    mark = [offset, kind, level, payload]
    span = [start, end, style]

Only what the reader typesets is kept: paragraph and poetry breaks, section
headings, psalm titles and speakers, plus the character styles for words of
Christ, translator additions, the divine name, italics, bold and small caps.
Footnotes, cross references and USFM metadata are dropped. Offsets are string
indices, which is what JavaScript slices with.
"""
from __future__ import annotations

import re

# Character markers we render. Everything else that is a character marker is
# dropped from the text but its content is kept.
STYLES = {
    "wj": 0,   # words of Christ
    "add": 1,  # translator's addition, italic
    "nd": 2,   # divine name, small caps
    "it": 3,   # italic
    "em": 3,
    "qt": 3,
    "tl": 3,
    "bd": 5,   # bold
    "sc": 6,   # small caps
}

# Character markers whose content is dropped with them.
DROP = {"f", "x", "fig", "ef", "ex", "fr", "ft", "fqa", "fqb", "fq", "fv", "fl",
        "fw", "fp", "fdc", "fm", "xo", "xq", "xt", "xta", "xk", "xkv", "xdc"}

PARAGRAPH = {"p", "m", "pi", "pi1", "pi2", "pi3", "pm", "pmo", "po", "pr", "cls",
             "pc", "nb", "ph", "ph1", "ph2", "li", "li1", "li2", "li3", "li4",
             "lf", "lh", "lim", "litl"}
POETRY = {"q", "q1", "q2", "q3", "q4", "qc", "qm", "qm1", "qm2", "qm3", "qr", "qd"}

HEADING_LEVEL = {"s": 1, "s1": 1, "s2": 2, "s3": 3, "s4": 4, "ms1": 1, "ms2": 2,
                 "ms3": 3, "is1": 1, "is2": 2}

# Opening markers that only carry word-level attributes, e.g. \w word|lemma="".
WORD = {"w", "wg"}
SKIP = {"id", "ide", "h", "toc1", "toc2", "toc3", "mt", "mt1", "mt2", "mt3", "ip",
        "ib", "imt", "imt1", "is", "rem", "sts", "cl", "cp", "cd", "sp", "qa",
        "qac", "ca", "va", "vp", "sig", "sls"}


class Book:
    def __init__(self) -> None:
        self.chapters: list[list[list]] = []
        self.first_chapter = 1
        self._verse = None          # [number, numberEnd, text, marks, spans]
        self._pending_headings: list[tuple[int, str]] = []
        self._pending_title = ""
        self._pending_speaker = ""
        self._pending_poetry = 0
        self._pending_break = None  # (kind, level)
        self._spans: list[list[int]] = []
        self._open: dict[int, list[int]] = {}
        self._last_number = 0

    # -- text building ---------------------------------------------------
    def _append(self, text: str) -> None:
        if self._verse is None or not text:
            return
        old = len(self._verse[2])
        if self._pending_break is not None:
            kind, level = self._pending_break
            self._pending_break = None
            body = self._verse[2].rstrip()
            if body:
                self._verse[3].append([len(body), kind, level, ""])
                self._verse[2] = body + " "
        lead = 0
        if not self._verse[2] and text[:1].isspace():
            lead = len(text) - len(text.lstrip())
            text = text.lstrip()
        # Spans from this line were measured from `old`; follow the trims above.
        base = len(self._verse[2])
        shift = base - old - lead
        if shift:
            for span in self._spans:
                if span[0] >= old:
                    span[0] = max(base, span[0] + shift)
                if span[1] >= old:
                    span[1] = max(base, span[1] + shift)
        self._verse[2] += text

    def _boundary(self, kind: int, level: int = 0) -> None:
        if self._verse is None or not self._verse[2].strip():
            if kind == 2:
                self._pending_poetry = max(self._pending_poetry, level or 1)
            return
        self._pending_break = (kind, level)

    def _start_verse(self, number: int, end: int) -> None:
        self._flush()
        self._verse = [number, end, "", [], []]
        self._spans = []
        self._open = {}
        self._pending_break = None
        for level, payload in self._pending_headings:
            self._verse[3].append([0, 7, level, payload])
        self._pending_headings = []
        if self._pending_title:
            self._verse[3].append([0, 9, 3, self._pending_title])
            self._pending_title = ""
        if self._pending_speaker:
            self._verse[3].append([0, 8, 2, self._pending_speaker])
            self._pending_speaker = ""
        if self._pending_poetry:
            self._verse[3].append([0, 2, self._pending_poetry, ""])
            self._pending_poetry = 0

    def _flush(self) -> None:
        if self._verse is None:
            return
        verse = self._verse
        for style in list(self._open):
            for index in self._open[style]:
                self._spans[index][1] = max(self._spans[index][0], len(verse[2].rstrip()))
        self._open = {}
        text, mapping = normalize(verse[2])
        if not text:
            self._verse = None
            self._spans = []
            return
        verse[2] = text
        for mark in verse[3]:
            mark[0] = mapping[min(mark[0], len(mapping) - 1)]
        keep = []
        for start, end, style in self._spans:
            start = mapping[min(start, len(mapping) - 1)]
            end = mapping[min(max(start, end), len(mapping) - 1)]
            if end > start:
                keep.append([start, end, style])
        verse[4] = keep
        self.chapters[-1].append(verse)
        self._verse = None
        self._spans = []

    # -- inline markers --------------------------------------------------
    def _open_style(self, marker: str, pending: int = 0) -> None:
        if self._verse is None:
            return  # a style outside a verse (a heading, a title): its words stay plain
        style = STYLES[marker]
        # `pending` is the text of this line not yet appended to the verse.
        at = len(self._verse[2]) + pending
        span = [at, at, style]
        self._spans.append(span)
        self._open.setdefault(style, []).append(len(self._spans) - 1)

    def _close_style(self, marker: str, pending: int = 0) -> None:
        style = STYLES[marker]
        stack = self._open.get(style) or []
        if not stack or self._verse is None:
            return
        index = stack.pop()
        self._spans[index][1] = max(self._spans[index][0], len(self._verse[2]) + pending)

    def inline(self, raw: str) -> str:
        """Strip markers from a line of verse text, recording matter styles."""
        out = []
        i = 0
        n = len(raw)
        while i < n:
            char = raw[i]
            if char != "\\":
                out.append(char)
                i += 1
                continue
            j = i + 1
            if j < n and raw[j] == "+":
                j += 1
            k = j
            while k < n and raw[k].isalnum():
                k += 1
            marker = raw[j:k].lower()
            closing = k < n and raw[k] == "*"
            if marker in DROP:
                close = "\\%s*" % marker
                at = raw.find(close, k)
                i = at + len(close) if at >= 0 else n
                continue
            if closing:
                if marker in STYLES:
                    self._close_style(marker, len("".join(out)))
                i = k + 1
                continue
            # One space after an opening marker only ends the marker; it is
            # not text (it matters in scripts written without spaces).
            body = k + 1 if k < n and raw[k] == " " else k
            if marker in STYLES:
                self._open_style(marker, len("".join(out)))
                i = body
                continue
            if marker in WORD:
                # Keep the word, drop |lemma="..." and the closing marker. A
                # word nested in another style closes with \+w*, not \w*.
                close = "\\%s%s*" % ("+" if j > i + 1 else "", marker)
                stop = raw.find(close, body)
                end = stop if stop >= 0 else n
                chunk = raw[body:end]
                bar = chunk.find("|")
                out.append(chunk[:bar] if bar >= 0 else chunk)
                i = end + len(close) if stop >= 0 else n
                continue
            if marker in ("ca", "va", "vp"):
                # Verse/chapter anchors: no printable content.
                i = k
                continue
            # Any other character marker (\pn, \k, \qs…): keep its words, not
            # the space that ends the marker.
            i = body
        return "".join(out)

    def line(self, raw: str) -> None:
        raw = raw.rstrip("\n")
        if not raw.startswith("\\"):
            self._append(self.inline(raw))
            return
        match = re.match(r"\\([a-z0-9+]+)(\*?)\s?(.*)$", raw)
        if not match:
            return
        marker = match.group(1).lower()
        rest = match.group(3)
        if match.group(2) == "*":
            return
        if marker == "c":
            self._flush()
            number = int(re.match(r"\d+", rest).group(0))
            if not self.chapters:
                self.first_chapter = number
            self.chapters.append([])
            self._last_number = 0
            return
        if marker in ("v", "verse"):
            match_v = re.match(r"(\d+)[a-z]?(?:[-–](\d+)[a-z]?)?", rest)
            if not match_v:
                return
            number = int(match_v.group(1))
            end = int(match_v.group(2)) if match_v.group(2) else number
            # Some USFM sources mark sub-verses 3a/3b as separate \v lines.
            # Give every verse a unique, non-decreasing number.
            if number <= self._last_number:
                number = self._last_number + 1
                end = max(end, number)
            self._last_number = max(self._last_number, number)
            self._start_verse(number, end)
            self._append(self.inline(rest[match_v.end():]))
            return
        if marker in HEADING_LEVEL:
            self._flush()
            payload = self.inline(rest).strip()
            if payload:
                self._pending_headings.append((HEADING_LEVEL[marker], payload))
            return
        if marker == "d":
            payload = self.inline(rest).strip()
            if payload:
                self._pending_title = (self._pending_title + " " + payload).strip()
            return
        if marker == "r":
            payload = self.inline(rest).strip()
            if payload:
                self._pending_speaker = payload
            return
        if marker == "b":
            self._boundary(6, 0)
            return
        if marker in POETRY:
            level = int(marker[-1]) if marker[-1:].isdigit() else 1
            self._boundary(2, level)
            self._append(self.inline(rest))
            return
        if marker in PARAGRAPH:
            self._boundary(0, 0)
            self._append(self.inline(rest))
            return
        if marker in SKIP or marker in ("w", "wg"):
            # Metadata, intro prose, or a word marker at line start.
            if self._verse is not None:
                self._append(self.inline(rest))
            return
        if self._verse is not None:
            self._append(self.inline(rest))

    def finish(self) -> tuple[list[list[list]], int]:
        self._flush()
        self.chapters = [chapter for chapter in self.chapters if chapter]
        return self.chapters, self.first_chapter


def normalize(text: str) -> tuple[str, list[int]]:
    """Collapse whitespace and return old-index -> new-index offsets."""
    out: list[str] = []
    mapping = [0] * (len(text) + 1)
    for index, char in enumerate(text):
        mapping[index] = len(out)
        if char.isspace():
            if out and out[-1] != " ":
                out.append(" ")
        else:
            out.append(char)
    mapping[len(text)] = len(out)
    while out and out[-1] == " ":
        out.pop()
    for index in range(len(mapping)):
        if mapping[index] > len(out):
            mapping[index] = len(out)
    return "".join(out), mapping


def parse_book(text: str) -> tuple[list[list[list]], int]:
    book = Book()
    for line in text.splitlines():
        book.line(line)
    return book.finish()
