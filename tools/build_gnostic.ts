// Turn the public-domain Gnostic Gospel translations into the panel's data.
//
// Every text here is in the public domain; LICENSES.md quotes each dedication.
//
//   - Mary and Judas: Mark M. Mattison, from the Gnostic Gospels reading
//     edition's wiki (Markdown), read at a pinned commit.
//   - Thomas, Truth and Philip: Mark M. Mattison, from his pages at
//     luminescence-llc.net (formerly gospels.net).
//   - Hypostasis of the Archons, On the Origin of the World, Thunder, Dialogue of
//     the Savior and the Gospel of the Egyptians: Samuel Zinner, edited by Mark
//     M. Mattison, from the Nag Hammadi pages at luminescence-llc.net.
//   - Apocryphon of John: Samuel Zinner, edited by Mark M. Mattison, from the
//     Codex II column of Other Gospels' edition (its JSON data file).
//
// tools/fetch_gnostic.sh downloads all of them and checks their digests. Each
// text becomes one book of one chapter:
//
//   - Thomas keeps its sayings as verses (the prologue opens saying 1, under a
//     "Prologue" heading), with Mattison's saying titles as headings.
//   - The Apocryphon keeps its sections as verses, the section titles as
//     headings; the sentences of a section read as one paragraph.
//   - Mary and Judas keep their manuscript page numbers as headings, with a
//     paragraph to a verse.
//   - The other texts have no numbering of their own, so a paragraph (or a
//     stanza, in Thunder) is a verse and the translators' section titles are
//     headings. Line breaks stay as poetry lines.
//
// Codex page numbers, footnote markers and the translators' notes are left out.
//
// Usage:
//     bun tools/build_gnostic.ts .sources/gnostic-wiki .sources/gnostic-pd data
// (Ported from tools/build_gnostic.py.)

import { readFileSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { decodeHTML } from "entities";
import { strip, die, dump, pySplit } from "./lib.ts";

const MATTISON = "Mark M. Mattison (public domain)";
const ZINNER = "Samuel Zinner, ed. Mark M. Mattison (public domain)";

// Reading order: id, name, abbr, source label, where, file, how.
const TEXTS: [string, string, string, string, string, string, string][] = [
  ["gth", "Gospel of Thomas", "Thom", MATTISON + " · Nag Hammadi II,2",
   "pd", "thomas.html", "sayings"],
  ["gmary", "Gospel of Mary", "Mary", MATTISON + " · Berlin Codex 8502",
   "wiki", "Gospel of Mary.md", "pages"],
  ["gtruth", "Gospel of Truth", "Truth", MATTISON + " · Nag Hammadi I,3",
   "pd", "truth.html", "flow"],
  ["apocjn", "Apocryphon of John", "Ap. John", ZINNER + " · Nag Hammadi II,1",
   "pd", "john.json", "othergospels"],
  ["gphil", "Gospel of Philip", "G.Phil", MATTISON + " · Nag Hammadi II,3",
   "pd", "philip.html", "flow"],
  ["gjudas", "Gospel of Judas", "Judas", MATTISON + " · Codex Tchacos",
   "wiki", "Gospel of Judas.md", "pages"],
  ["hyparch", "Hypostasis of the Archons", "Hyp. Arch.", ZINNER + " · Nag Hammadi II,4",
   "pd", "archons.html", "flow"],
  ["origin", "On the Origin of the World", "Origin", ZINNER + " · Nag Hammadi II,5",
   "pd", "origin.html", "flow"],
  ["thunder", "The Thunder, Perfect Mind", "Thunder", ZINNER + " · Nag Hammadi VI,2",
   "pd", "thunder.html", "flow"],
  ["dialsav", "Dialogue of the Savior", "Dialogue", ZINNER + " · Nag Hammadi III,5",
   "pd", "dialogue.html", "flow"],
  ["gemypt", "Gospel of the Egyptians", "Egyptians", ZINNER + " · Nag Hammadi III,2",
   "pd", "sacred-book.html", "flow"],
];

// Headings that only repeat the work's own title.
const TITLES: Record<string, string[]> = {
  dialsav: ["The Dialogue of the Savior"],
  thunder: ["The Thunder, Perfect Mind"],
};

// The Gospel of the Egyptians page carries Codex III and then Codex IV; the
// book is Codex III, as in the usual editions.
const RANGES: Record<string, [string, string]> = {
  gemypt: ["Nag Hammadi Codex III", "Nag Hammadi Codex IV"],
};

// Codex III has lost pages 45-48. As in Böhlig and Wisse's edition, the gap is
// read from Codex IV, which the same page translates: from where its text
// leaves the last words of Codex III page 44 to where Codex III page 49 picks
// up again. The editors' note marking the gap becomes a heading.
const SPLICES: Record<string, { gap: string; first: string; last: string; heading: string }> = {
  gemypt: {
    gap: "(Codex III pages 45-48 missing",
    first: "[. . . un]speakable, [. . ., beyond] answer",
    last: "He [then] appeared in the manifested",
    heading: "Codex III pages 45–48 are missing; this passage follows Codex IV",
  },
};

// Slips in the published pages, mended in the source before it is parsed.
// Each must match exactly once, so a changed page is noticed.
const FIXES: Record<string, [string, string][]> = {
  // A stray "18 1" (a note number and a line number) left in the text.
  thunder: [["</a>] 18 1 I appear", "</a>] I appear"]],
};

// Sentinels used while a paragraph still carries its inline markup.
export const PAGE = "\x01", NOTE = "\x06", EM_ON = "\x02", EM_OFF = "\x03",
  B_ON = "\x04", B_OFF = "\x05";
const SENTINELS = PAGE + NOTE + EM_ON + EM_OFF + B_ON + B_OFF;

/** In Python this counted UTF-16 code units; JavaScript strings already are. */
const u16 = (text: string): number => text.length;

// ---- Verses ------------------------------------------------------------------
class Verse {
  number: number;
  text = "";
  marks: any[] = [];
  spans: any[] = [];
  pending: any[] = [];

  constructor(number: number) {
    this.number = number;
  }

  heading(title: string, level = 1): void {
    this.pending.push([7, level, title]);
  }

  private append(line: string, kind: number | null, level = 0): void {
    const [plain, spans] = styled(line);
    if (!plain) return;
    if (this.text) this.text += " ";
    const offset = u16(this.text);
    for (const [kind_, level_, title] of this.pending) {
      this.marks.push([offset, kind_, level_, title]);
    }
    this.pending = [];
    if (kind !== null) this.marks.push([offset, kind, level, ""]);
    for (const [start, stop, style] of spans) {
      this.spans.push([offset + start, offset + stop, style]);
    }
    this.text += plain;
  }

  paragraph(lines: string[], how = "p"): void {
    /** Prose (one line), poetry (several lines), centered or right lines. */
    if (how === "c" || how === "r") {
      for (const line of lines) this.append(line, how === "c" ? 4 : 3);
    } else if (lines.length > 1) {
      for (const line of lines) this.append(line, 2, 1);
    } else if (lines.length) {
      // A paragraph mark even on a verse's first line: each of the
      // translators' paragraphs starts a block of its own.
      this.append(lines[0], 0);
    }
  }

  row(): any[] {
    return [this.number, this.number, this.text, this.marks, this.spans];
  }
}

const WORDISH = /[0-9A-Za-z_\p{L}\p{N}]/u;

function styled(line: string): [string, number[][]] {
  /** Strip the emphasis sentinels, returning the text and its style spans. */
  const out: string[] = [];
  const spans: number[][] = [];
  const openAt = new Map<number, number>();
  let size = 0;
  for (const ch of line) {
    if (ch === EM_ON || ch === B_ON) {
      const style = ch === EM_ON ? 3 : 5;
      if (!openAt.has(style)) openAt.set(style, size);
    } else if (ch === EM_OFF || ch === B_OFF) {
      const style = ch === EM_OFF ? 3 : 5;
      if (openAt.has(style)) {
        const start = openAt.get(style)!;
        openAt.delete(style);
        if (size > start) spans.push([start, size, style]);
      }
    } else if (!SENTINELS.includes(ch)) {
      out.push(ch);
      size += u16(ch);
    }
  }
  for (const [style, start] of openAt) {
    if (size > start) spans.push([start, size, style]);
  }
  let plain = out.join("");
  const lead = u16(plain) - u16(lstripPy(plain));
  plain = strip(plain);
  const fixed: number[][] = [];
  for (const [start0, stop0, style] of spans.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])) {
    const start = Math.min(Math.max(0, start0 - lead), u16(plain));
    const stop = Math.min(Math.max(start, stop0 - lead), u16(plain));
    // Emphasis on bare punctuation or spaces is an editing artefact.
    if (stop > start && WORDISH.test(plain.slice(start, stop))) {
      fixed.push([start, stop, style]);
    }
  }
  return [plain, fixed];
}

function tidy(line: string): string {
  /** Normalise the spacing of one line that still carries sentinels. */
  line = line.replaceAll("\xa0", " ").replaceAll("\u200b", "");
  // A page number inside a hyphenated word: "ninety- **32** nine".
  line = line.replace(new RegExp("(\\w-)\\s*(?:\\[\\s*" + PAGE + "\\s*\\]|" + B_ON + "\\s*\\d+\\s*" + B_OFF + ")\\s*", "gu"), "$1");
  // Codex page numbers, linked to the manuscript photographs: "[86] ".
  line = line.replace(new RegExp("\\s*\\[\\s*" + PAGE + "\\s*\\]", "gu"), "");
  line = line.replaceAll(PAGE, "");
  // Footnote markers, and the space they leave before punctuation.
  line = line.replace(new RegExp("\\s*" + NOTE + "(?=[,.;:!?”’)\\]])", "gu"), "");
  line = line.replaceAll(NOTE, "");
  // Bold page numbers inside Mattison's paragraphs: "**52** it's good".
  line = line.replace(new RegExp(B_ON + "\\s*\\d+\\s*" + B_OFF + "\\s*", "gu"), "");
  // Emphasis that holds nothing but space.
  line = line.replace(new RegExp(EM_ON + "(\\s*)" + EM_OFF, "gu"), "$1");
  line = line.replace(new RegExp(B_ON + "(\\s*)" + B_OFF, "gu"), "$1");
  // Mattison marks a corrected scribal error /thus\; Zinner, like the
  // other texts here, <thus>. One sign reads better, and a backslash is
  // what the data checker takes for a stray USFM marker.
  line = line.replace(/\/([^/\\]+)\\/gu, "<$1>");
  return strip(line.replace(/[ \t]+/gu, " "));
}

function plainOf(line: string): string {
  let out = "";
  for (const ch of line) if (!SENTINELS.includes(ch)) out += ch;
  return strip(out);
}

/** Python str.lstrip() with no argument. */
function lstripPy(text: string): string {
  let i = 0;
  while (i < text.length && PY_WS.test(text[i])) i++;
  return text.slice(i);
}
// Python str whitespace (mirrors tools/lib.ts PYWS).
const PY_WS = /^[\t\n\v\f\r \x1c-\x1f\x85\xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]$/;

// ---- Squarespace pages (luminescence-llc.net) ----------------------------------
class Paragraph {
  tag: string;
  align: string; // "c" centered, "r" right, "" as the text runs
  centered: boolean;
  level: number;
  lines: string[];
  heading = "";

  constructor(tag: string, align: string, raw: string, level = 1) {
    this.tag = tag;
    this.align = align;
    this.centered = Boolean(align);
    this.level = level;
    const lines = raw.split("\n").map(tidy);
    this.lines = lines.filter((line) => plainOf(line));
    const joined = this.lines.join(" ");
    const boldMatch = new RegExp("^" + B_ON + "([^" + B_ON + B_OFF + "]+)" + B_OFF + "$").exec(strip(joined));
    let heading = boldMatch ? plainOf(boldMatch[1]) : "";
    if (!heading && tag[0] === "h") heading = plainOf(joined);
    // A stray closing quote: First “I Am” Speech"
    if (heading.endsWith('"') && (heading.match(/"/g) ?? []).length === 1) {
      heading = lstripPy(heading.slice(0, -1).replace(/[\t\n\v\f\r \x1c-\x1f\x85\xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+$/, ""));
    }
    this.heading = strip(heading.replace(/\s+/gu, " "));
  }

  get plain(): string {
    return plainOf(this.lines.join(" "));
  }
}

/** One paragraph's inline HTML to text with sentinels (cf. Python's InlineParser). */
function parseInline(html: string): string {
  const out: string[] = [];
  const links: string[] = [];
  const skipping = (): boolean => links.some((link) => link === "note" || link === "page");
  // Split into tags and text, dropping HTML comments.
  let rest = html.replace(/<!--[\s\S]*?-->/g, "\x00COMMENT\x00");
  const re = /<\/?([a-zA-Z][a-zA-Z0-9]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  let textStart = 0;
  let match: RegExpExecArray | null;
  const emitText = (chunk: string): void => {
    if (!chunk) return;
    if (!skipping()) out.push(decodeHTML(chunk).replace(/\n/g, " "));
  };
  while ((match = re.exec(rest)) !== null) {
    emitText(rest.slice(textStart, match.index));
    textStart = re.lastIndex;
    const closing = match[0][1] === "/";
    const tag = match[1].toLowerCase();
    const attrs = match[2] ?? "";
    const attrOf = (name: string): string => {
      const re2 = new RegExp(name + "\\s*=\\s*(\"([^\"]*)\"|'([^']*)'|[^\\s>]*)", "i").exec(attrs);
      if (!re2) return "";
      return decodeHTML(re2[2] ?? re2[3] ?? re2[1] ?? "");
    };
    if (tag === "a") {
      const href = attrOf("href");
      const kind = href.startsWith("#_ftn") ? "note"
        : href.includes("ccdl.claremont.edu") ? "page" : "keep";
      if (kind !== "keep" && !skipping()) out.push(kind === "note" ? NOTE : PAGE);
      if (closing) links.pop();
      else links.push(kind);
      continue;
    }
    if (closing) {
      if (skipping()) continue;
      if (tag === "em" || tag === "i") out.push(EM_OFF);
      else if (tag === "strong" || tag === "b") out.push(B_OFF);
      continue;
    }
    if (skipping()) continue;
    if (tag === "br") out.push("\n");
    else if (tag === "em" || tag === "i") out.push(EM_ON);
    else if (tag === "strong" || tag === "b") out.push(B_ON);
  }
  rest = rest.replace(/\x00COMMENT\x00/g, "\u0000C\u0000");
  emitText(rest.slice(textStart));
  return out.join("");
}

function pageParagraphs(htmlText: string): Paragraph[] {
  const out: Paragraph[] = [];
  const blocks = [...htmlText.matchAll(/<div class="sqs-html-content"[^>]*>([\s\S]*?)<\/div>/g)];
  for (const block of blocks) {
    const tags = [...block[1].matchAll(/<(p|h[1-4])(\s[^>]*)?>([\s\S]*?)<\/\1>/g)];
    for (const [, tag, attrs, inner] of tags) {
      const alignMatch = /text-align:\s*(center|right)/.exec(attrs || "");
      const paragraph = new Paragraph(tag, alignMatch ? alignMatch[1][0] : "", parseInline(inner));
      if (paragraph.lines.length) out.push(paragraph);
    }
  }
  return out;
}

function bodyParagraphs(bookId: string, htmlText: string): Paragraph[] {
  /** The reading text: after the symbols legend, before the notes. */
  for (const [old, new_] of FIXES[bookId] ?? []) {
    let count = 0;
    let at = 0;
    while ((at = htmlText.indexOf(old, at)) !== -1) { count++; at += old.length; }
    if (count !== 1) die(`${bookId}: the fix for ${old} no longer applies`);
    htmlText = htmlText.replace(old, new_);
  }
  const paragraphs = pageParagraphs(htmlText);
  let start = paragraphs.findIndex((p) => p.plain.startsWith("Symbols"));
  if (start < 0) die(`${bookId}: no symbols legend found`);
  start += paragraphs[start].lines.length > 1 ? 1 : 2;
  let stop: number;
  if (bookId in RANGES) {
    const [first, last] = RANGES[bookId];
    start = paragraphs.findIndex((p) => p.heading === first) + 1;
    stop = paragraphs.findIndex((p) => p.heading === last);
  } else {
    stop = paragraphs.findIndex((p, i) => i > start && (p.heading === "Notes" || p.heading === "Notes on Translation"));
  }
  const body = paragraphs.slice(start, stop);
  if (bookId in SPLICES) {
    const splice = SPLICES[bookId];
    const gap = body.findIndex((p) => p.plain.startsWith(splice.gap));
    const rest = paragraphs.slice(stop);
    const first = rest.findIndex((p) => p.plain.startsWith(splice.first));
    const last = rest.findIndex((p) => p.plain.startsWith(splice.last));
    const heading = new Paragraph("h3", "", B_ON + splice.heading + B_OFF, 3);
    body.splice(gap, 1, heading, ...rest.slice(first, last + 1));
  }
  return body;
}

function sameTitle(heading: string, titles: string[]): boolean {
  const key = heading.toLowerCase().replace(/[^a-z]/g, "");
  return titles.some((title) => key === title.toLowerCase().replace(/[^a-z]/g, ""));
}

function mergeBroken(paragraphs: Paragraph[]): Paragraph[] {
  /** Rejoin a prose paragraph the page split in mid-sentence. */
  const out: Paragraph[] = [];
  for (const paragraph of paragraphs) {
    const prev = out.length ? out[out.length - 1] : null;
    if (prev && !prev.heading && !paragraph.heading && !prev.centered
        && !paragraph.centered && prev.lines.length === 1 && paragraph.lines.length === 1
        && /[A-Za-z]$/.test(prev.plain) && /^[a-z]/.test(paragraph.plain)) {
      console.log(`    rejoined: …${prev.plain.slice(-30)} | ${paragraph.plain.slice(0, 30)}…`);
      prev.lines[0] += " " + paragraph.lines[0];
      continue;
    }
    out.push(paragraph);
  }
  return out;
}

function parseFlow(bookId: string, htmlText: string): any[][] {
  const titles = TITLES[bookId] ?? [];
  const verses: Verse[] = [];
  let pending: [string, number][] = [];
  let lastPlain = "";
  for (const paragraph of mergeBroken(bodyParagraphs(bookId, htmlText))) {
    if (paragraph.heading) {
      if (!sameTitle(paragraph.heading, titles)) pending.push([paragraph.heading, paragraph.level]);
      continue;
    }
    if (paragraph.centered && verses.length) {
      // A closing title or doxology: it ends the last verse.
      verses[verses.length - 1].paragraph(paragraph.lines, paragraph.align);
      continue;
    }
    // A sentence that runs on into the next paragraph ("being:" and then
    // a list of names) stays one verse.
    if (verses.length && !pending.length && (/[:,]$/.test(lastPlain) || /^[a-z]/.test(paragraph.plain))) {
      verses[verses.length - 1].paragraph(paragraph.lines);
      lastPlain = paragraph.plain;
      continue;
    }
    const verse = new Verse(verses.length + 1);
    for (const [title, level] of pending) verse.heading(title, level);
    pending = [];
    verse.paragraph(paragraph.lines);
    verses.push(verse);
    lastPlain = paragraph.plain;
  }
  return verses.map((verse) => verse.row());
}

function parseSayings(bookId: string, htmlText: string): any[][] {
  /** Thomas: "Saying N: Title" headings start the numbered sayings. */
  const verses: Verse[] = [];
  let current: Verse | null = null;
  for (const paragraph of bodyParagraphs(bookId, htmlText)) {
    if (paragraph.heading) {
      const match = /^Saying (\d+):\s*(.*)$/.exec(paragraph.heading);
      if (paragraph.heading === "Prologue") {
        current = new Verse(1);
        current.heading("Prologue");
        verses.push(current);
      } else if (match) {
        const number = parseInt(match[1], 10);
        if (current && current.number === number) {
          // Saying 1 continues the prologue's verse, under its
          // heading: a heading inside a verse would print above it.
          continue;
        }
        current = new Verse(number);
        verses.push(current);
        current.heading(match[2]);
      } else {
        die(`${bookId}: unexpected heading ${paragraph.heading}`);
      }
      continue;
    }
    if (current === null) die(`${bookId}: text before the first saying: ${paragraph.plain.slice(0, 40)}`);
    current.paragraph(paragraph.lines, paragraph.align || "p");
  }
  const numbers = verses.map((verse) => verse.number);
  if (numbers.join(",") !== numbers.map((_, i) => i + 1).join(",")) {
    die(`${bookId}: sayings out of order: ${numbers}`);
  }
  return verses.map((verse) => verse.row());
}

// ---- Other Gospels JSON (the Apocryphon of John) -------------------------------
function ogText(text: string): string {
  /** Other Gospels' inline markup to plain text. */
  text = text.replace(/^\*\*\d+\.\*\*\s*/u, "");
  text = text.replace(/«[^»]*»/gu, "");                           // codex pages
  text = text.replace(/\{([^{}|]*?)\s*\|\s*[^{}]*?\}/gu, "$1");   // links
  text = text.replace(/\{([^{}]*?):\d+\}/gu, "$1");               // footnotes
  text = text.replace(/⦅([^⦆]*?):[\d,]+⦆/gu, "$1");               // cyphers
  text = text.replace(/<\/?(?:[a-z]|quote)>/gu, "");              // speakers
  for (const [old, new_] of [["⸨", "("], ["⸩", ")"], ["〚", "["], ["〛", "]"],
    ["‹", "<"], ["›", ">"], ["\t", ""], ["**", ""]] as const) {
    text = text.replaceAll(old, new_);
  }
  return strip(text.replace(/[ \t]+/gu, " "));
}

function parseOthergospels(bookId: string, raw: string, column = "codex-ii"): any[][] {
  const data = JSON.parse(raw);
  const verses: any[][] = [];
  data.chapters.forEach((chapter: any, index: number) => {
    const classes = (body: any): any[] => {
      const value = body.classes ?? [];
      return Array.isArray(value) ? value : [value];
    };
    const body = chapter.bodies.find((b: any) => classes(b).includes(column));
    const verse = new Verse(index + 1);
    verse.heading(strip(chapter.title));
    const prose: string[] = [];
    const centered: string[] = [];
    for (const sentence of body.body) {
      if (!strip(sentence)) continue;
      for (const part of sentence.split("\n")) {
        const match = /^\s*<center>(.*)<\/center>\s*$/.exec(part);
        if (match) centered.push(ogText(match[1]));
        else if (ogText(part)) prose.push(ogText(part));
      }
    }
    verse.paragraph([prose.join(" ")]);
    if (centered.length) verse.paragraph(centered, "c");
    verses.push(verse.row());
  });
  return verses;
}

// ---- The reading edition's wiki (Mary and Judas) -------------------------------
const ESCAPES: [string, string][] = [["\\<", "<"], ["\\>", ">"], ["\\`", "`"], ["\\*", "*"], ["\\_", "_"],
  ["\\[", "["], ["\\]", "]"], ["\\ ", " "], ["\\\\", "\\"]];

function wikiBody(text: string): string {
  /** The reading text: after the front matter, before the PDF footer. */
  const parts = text.split("\n---\n");
  if (parts.length >= 2) return strip(parts[1]);
  return strip(text);
}

function wikiParagraphs(text: string): string[] {
  const out: string[] = [];
  for (const block0 of text.split(/\n\s*\n/u)) {
    const block = strip(block0);
    if (!block || block === "---") continue;
    if (block.startsWith("PDF:") || block.startsWith("*Text:")) continue;
    out.push(block);
  }
  return out;
}

function wikiClean(text: string): string {
  // Two lacunae written back to back: one ellipsis reads better than "][".
  text = text.replace("[...]\\]\\[...]", "[...]");
  for (const [old, new_] of ESCAPES) text = text.replaceAll(old, new_);
  text = text.replace(/[ \t]+$/gmu, "");
  return strip(text.replace(/\s+/gu, " "));
}

function wikiInline(text: string): [string, number[][]] {
  /** Strip markdown emphasis, returning the text and style spans. */
  text = text.replace(/\*\*([\s\S]+?)\*\*/gu, B_ON + "$1" + B_OFF);
  text = text.replace(/\*([\s\S]+?)\*/gu, EM_ON + "$1" + EM_OFF);
  return styled(text);
}

function parsePages(text: string): any[][] {
  const verses: any[][] = [];
  let pending: any[] = [];
  let number = 0;
  for (const block of wikiParagraphs(wikiBody(text))) {
    const match = /^\*\*PAGE\s+(\d+)\*\*$/.exec(block);
    if (match) {
      pending.push([0, 7, 2, "PAGE " + match[1]]);
      continue;
    }
    if (block.startsWith("*Pages 1 through 6 are missing.*")) {
      pending.push([0, 7, 3, "Pages 1 through 6 are missing"]);
      continue;
    }
    number += 1;
    const [plain, spans] = wikiInline(wikiClean(block));
    verses.push([number, number, plain, [...pending], spans]);
    pending = [];
  }
  return verses;
}

// ---- Build -------------------------------------------------------------------
function check(bookId: string, verses: any[][]): void {
  /** Fail on conversion damage: markup, entities or note markers in the text. */
  const bad: [RegExp, string][] = [
    [/&[a-z]+;|&#\d+;/u, "an HTML entity"],
    [/<\/?(?:a|b|i|p|br|em|strong|span|div|sup|center|quote)\b[^>]*>/u, "an HTML tag"],
    [new RegExp("[«»⦅⦆‹›]|\\{[^}]*[:|][^}]*\\}|\\*\\*|[" + SENTINELS + "]", "u"), "leftover markup"],
    [/\[\d+\]|[A-Za-z]\d/u, "a note or page marker"],
    [/\s[,;:!?](?!\S)|\s{2}/u, "stray spacing"],
  ];
  for (const verse of verses) {
    for (const [pattern, what] of bad) {
      const match = pattern.exec(verse[2]);
      if (match) {
        const around = verse[2].slice(Math.max(0, match.index - 30), match.index + match[0].length + 30);
        die(`${bookId} ${verse[0]}: ${what}: …${around}…`);
      }
    }
  }
}

function main(): void {
  const [wiki, pages, outDir] = process.argv.slice(2);
  if (!wiki || !pages || !outDir) {
    console.log(`Turn the public-domain Gnostic Gospel translations into the panel's data.

Usage:
    bun tools/build_gnostic.ts .sources/gnostic-wiki .sources/gnostic-pd data`);
    process.exit(2);
  }
  const books: any[] = [];
  const chapters: any[][] = [];
  for (const [bookId, name, abbr, source, where, filename, how] of TEXTS) {
    const path = join(where === "wiki" ? wiki : pages, filename);
    if (!existsSync(path)) die(`missing ${path}; run tools/fetch_gnostic.sh`);
    const raw = readFileSync(path, "utf-8");
    let verses: any[][];
    if (how === "pages") verses = parsePages(raw);
    else if (how === "sayings") verses = parseSayings(bookId, raw);
    else if (how === "othergospels") verses = parseOthergospels(bookId, raw);
    else verses = parseFlow(bookId, raw);
    if (!verses.length) die(`no verses parsed from ${path}`);
    check(bookId, verses);
    books.push([bookId, name, abbr, 1, 1, source]);
    chapters.push(verses);
    const words = verses.reduce((sum, v) => sum + pySplit(v[2]).length, 0);
    console.log(`${bookId.padEnd(8)}${String(verses.length).padStart(4)} verses  ${String(words).padStart(5)} words  ${name}`);
  }

  const data = {
    schema: 2,
    id: "gnostic",
    abbrev: "GNOS",
    name: "Gnostic Gospels",
    language: "en",
    license: "Public domain",
    copyright: "Translations by Mark M. Mattison and by Samuel Zinner (edited by Mark M. Mattison), "
      + "committed by their translators to the public domain. See LICENSES.md.",
    books,
    chapters,
  };
  const out = join(outDir, "gnostic.json");
  dump(out, data);
  const sizeKb = statSync(out).size / 1000;
  console.log(`gnostic.json: ${books.length} books, ${chapters.reduce((sum, c) => sum + c.length, 0)} verses, ${Math.round(sizeKb)} KB`);

  const indexPath = join(outDir, "index.json");
  let index: any = { schema: 2, translations: [] as any[] };
  if (existsSync(indexPath)) {
    try {
      index = JSON.parse(readFileSync(indexPath, "utf-8"));
    } catch { /* a stale index is replaced */ }
  }
  const row = { id: "gnostic", abbrev: "GNOS", name: data.name, books: books.length };
  const rows: any[] = index.translations ?? [];
  const at = rows.findIndex((item) => item.id === "gnostic");
  if (at === -1) rows.push(row);
  else rows[at] = row;
  dump(indexPath, { schema: 2, translations: rows });
}

if (import.meta.main) main();
