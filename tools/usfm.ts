// A small USFM reader for the eBible.org source texts.
//
// It converts one USFM book into the chapter/verse shape the panel reads:
//
//     chapters[chapter] = [[number, numberEnd, text, marks, spans], ...]
//     mark = [offset, kind, level, payload]
//     span = [start, end, style]
//
// Only what the reader typesets is kept: paragraph and poetry breaks, section
// headings, psalm titles and speakers, plus the character styles for words of
// Christ, translator additions, the divine name, italics, bold and small caps.
// Footnotes, cross references and USFM metadata are dropped. Offsets are
// string indices, which is what JavaScript slices with.
// (Ported from tools/usfm.py.)

import { isSpace, lstrip, rstrip, splitLines, strip } from "./lib.ts";

// Character markers we render. Everything else that is a character marker is
// dropped from the text but its content is kept.
export const STYLES: Record<string, number> = {
  wj: 0,   // words of Christ
  add: 1,  // translator's addition, italic
  nd: 2,   // divine name, small caps
  it: 3,   // italic
  em: 3,
  qt: 3,
  tl: 3,
  bd: 5,   // bold
  sc: 6,   // small caps
};

// Character markers whose content is dropped with them.
const DROP = new Set(["f", "x", "fig", "ef", "ex", "fr", "ft", "fqa", "fqb", "fq", "fv", "fl",
  "fw", "fp", "fdc", "fm", "xo", "xq", "xt", "xta", "xk", "xkv", "xdc"]);

const PARAGRAPH = new Set(["p", "m", "pi", "pi1", "pi2", "pi3", "pm", "pmo", "po", "pr", "cls",
  "pc", "nb", "ph", "ph1", "ph2", "li", "li1", "li2", "li3", "li4",
  "lf", "lh", "lim", "litl"]);
const POETRY = new Set(["q", "q1", "q2", "q3", "q4", "qc", "qm", "qm1", "qm2", "qm3", "qr", "qd"]);

const HEADING_LEVEL: Record<string, number> = { s: 1, s1: 1, s2: 2, s3: 3, s4: 4, ms1: 1, ms2: 2,
  ms3: 3, is1: 1, is2: 2 };

// Opening markers that only carry word-level attributes, e.g. \w word|lemma="".
const WORD = new Set(["w", "wg"]);
const SKIP = new Set(["id", "ide", "h", "toc1", "toc2", "toc3", "mt", "mt1", "mt2", "mt3", "ip",
  "ib", "imt", "imt1", "is", "rem", "sts", "cl", "cp", "cd", "sp", "qa",
  "qac", "ca", "va", "vp", "sig", "sls"]);

type Mark = [number, number, number, string];
type Span = [number, number, number];
type Verse = [number, number, string, Mark[], Span[]];

const ALNUM = /[0-9A-Za-z\p{L}\p{Nd}\p{Nl}\p{No}]/u;
const DIGIT = /[0-9]/;

class Book {
  chapters: Verse[][] = [];
  firstChapter = 1;
  private verse: Verse | null = null;
  private pendingHeadings: [number, string][] = [];
  private pendingTitle = "";
  private pendingSpeaker = "";
  private pendingPoetry = 0;
  private pendingBreak: [number, number] | null = null;
  private spans: Span[] = [];
  private open: Map<number, number[]> = new Map();
  private lastNumber = 0;

  // -- text building ---------------------------------------------------
  private append(text: string): void {
    if (this.verse === null || !text) return;
    const old = this.verse[2].length;
    if (this.pendingBreak !== null) {
      const [kind, level] = this.pendingBreak;
      this.pendingBreak = null;
      const body = rstrip(this.verse[2]);
      if (body) {
        this.verse[3].push([body.length, kind, level, ""]);
        this.verse[2] = body + " ";
      }
    }
    let lead = 0;
    if (!this.verse[2] && text && isSpace(text[0])) {
      lead = text.length - lstrip(text).length;
      text = lstrip(text);
    }
    // Spans from this line were measured from `old`; follow the trims above.
    const base = this.verse[2].length;
    const shift = base - old - lead;
    if (shift) {
      for (const span of this.spans) {
        if (span[0] >= old) span[0] = Math.max(base, span[0] + shift);
        if (span[1] >= old) span[1] = Math.max(base, span[1] + shift);
      }
    }
    this.verse[2] += text;
  }

  private boundary(kind: number, level = 0): void {
    if (this.verse === null || !strip(this.verse[2])) {
      if (kind === 2) this.pendingPoetry = Math.max(this.pendingPoetry, level || 1);
      return;
    }
    this.pendingBreak = [kind, level];
  }

  private startVerse(number: number, end: number): void {
    this.flush();
    this.verse = [number, end, "", [], []];
    this.spans = [];
    this.open = new Map();
    this.pendingBreak = null;
    for (const [level, payload] of this.pendingHeadings) {
      this.verse[3].push([0, 7, level, payload]);
    }
    this.pendingHeadings = [];
    if (this.pendingTitle) {
      this.verse[3].push([0, 9, 3, this.pendingTitle]);
      this.pendingTitle = "";
    }
    if (this.pendingSpeaker) {
      this.verse[3].push([0, 8, 2, this.pendingSpeaker]);
      this.pendingSpeaker = "";
    }
    if (this.pendingPoetry) {
      this.verse[3].push([0, 2, this.pendingPoetry, ""]);
      this.pendingPoetry = 0;
    }
  }

  private flush(): void {
    if (this.verse === null) return;
    const verse = this.verse;
    for (const style of [...this.open.keys()]) {
      for (const index of this.open.get(style)!) {
        this.spans[index][1] = Math.max(this.spans[index][0], rstrip(verse[2]).length);
      }
    }
    this.open = new Map();
    const [text, mapping] = normalize(verse[2]);
    if (!text) {
      this.verse = null;
      this.spans = [];
      return;
    }
    verse[2] = text;
    for (const mark of verse[3]) {
      mark[0] = mapping[Math.min(mark[0], mapping.length - 1)];
    }
    const keep: Span[] = [];
    for (const [start0, end0, style] of this.spans) {
      const start = mapping[Math.min(start0, mapping.length - 1)];
      const end = mapping[Math.min(Math.max(start, end0), mapping.length - 1)];
      if (end > start) keep.push([start, end, style]);
    }
    verse[4] = keep;
    this.chapters[this.chapters.length - 1].push(verse);
    this.verse = null;
    this.spans = [];
  }

  // -- inline markers --------------------------------------------------
  private openStyle(marker: string, pending = 0): void {
    if (this.verse === null) return; // a style outside a verse: its words stay plain
    const style = STYLES[marker];
    // `pending` is the text of this line not yet appended to the verse.
    const at = this.verse[2].length + pending;
    this.spans.push([at, at, style]);
    if (!this.open.has(style)) this.open.set(style, []);
    this.open.get(style)!.push(this.spans.length - 1);
  }

  private closeStyle(marker: string, pending = 0): void {
    const style = STYLES[marker];
    const stack = this.open.get(style) ?? [];
    if (!stack.length || this.verse === null) return;
    const index = stack.pop()!;
    this.spans[index][1] = Math.max(this.spans[index][0], this.verse[2].length + pending);
  }

  inline(raw: string): string {
    /** Strip markers from a line of verse text, recording matter styles. */
    const out: string[] = [];
    let i = 0;
    const n = raw.length;
    while (i < n) {
      const char = raw[i];
      if (char !== "\\") {
        out.push(char);
        i += 1;
        continue;
      }
      let j = i + 1;
      if (j < n && raw[j] === "+") j += 1;
      let k = j;
      while (k < n && ALNUM.test(raw[k])) k += 1;
      const marker = raw.slice(j, k).toLowerCase();
      const closing = k < n && raw[k] === "*";
      if (DROP.has(marker)) {
        const close = "\\" + marker + "*";
        const at = raw.indexOf(close, k);
        i = at >= 0 ? at + close.length : n;
        continue;
      }
      if (closing) {
        if (marker in STYLES) this.closeStyle(marker, out.join("").length);
        i = k + 1;
        continue;
      }
      // One space after an opening marker only ends the marker; it is
      // not text (it matters in scripts written without spaces).
      const body = k < n && raw[k] === " " ? k + 1 : k;
      if (marker in STYLES) {
        this.openStyle(marker, out.join("").length);
        i = body;
        continue;
      }
      if (WORD.has(marker)) {
        // Keep the word, drop |lemma="..." and the closing marker. A
        // word nested in another style closes with \+w*, not \w*.
        const plus = j > i + 1 ? "+" : "";
        const close = "\\" + plus + marker + "*";
        const stop = raw.indexOf(close, body);
        const end = stop >= 0 ? stop : n;
        const chunk = raw.slice(body, end);
        const bar = chunk.indexOf("|");
        out.push(bar >= 0 ? chunk.slice(0, bar) : chunk);
        i = stop >= 0 ? end + close.length : n;
        continue;
      }
      if (marker === "ca" || marker === "va" || marker === "vp") {
        // Verse/chapter anchors: no printable content.
        i = k;
        continue;
      }
      // Any other character marker (\pn, \k, \qs…): keep its words, not
      // the space that ends the marker.
      i = body;
    }
    return out.join("");
  }

  line(raw: string): void {
    raw = raw.replace(/\n$/, "");
    if (!raw.startsWith("\\")) {
      this.append(this.inline(raw));
      return;
    }
    const match = /^\\([a-z0-9+]+)(\*?)\s?(.*)$/.exec(raw);
    if (!match) return;
    const marker = match[1].toLowerCase();
    const rest = match[3];
    if (match[2] === "*") return;
    if (marker === "c") {
      this.flush();
      const number = /^\d+/.exec(rest)![0];
      if (!this.chapters.length) this.firstChapter = parseInt(number, 10);
      this.chapters.push([]);
      this.lastNumber = 0;
      return;
    }
    if (marker === "v" || marker === "verse") {
      const matchV = /^(\d+)[a-z]?(?:[-–](\d+)[a-z]?)?/.exec(rest);
      if (!matchV) return;
      let number = parseInt(matchV[1], 10);
      let end = matchV[2] ? parseInt(matchV[2], 10) : number;
      // Some USFM sources mark sub-verses 3a/3b as separate \v lines.
      // Give every verse a unique, non-decreasing number.
      if (number <= this.lastNumber) {
        number = this.lastNumber + 1;
        end = Math.max(end, number);
      }
      this.lastNumber = Math.max(this.lastNumber, number);
      this.startVerse(number, end);
      this.append(this.inline(rest.slice(matchV[0].length)));
      return;
    }
    if (marker in HEADING_LEVEL) {
      this.flush();
      const payload = strip(this.inline(rest));
      if (payload) this.pendingHeadings.push([HEADING_LEVEL[marker], payload]);
      return;
    }
    if (marker === "d") {
      const payload = strip(this.inline(rest));
      if (payload) this.pendingTitle = strip(this.pendingTitle + " " + payload);
      return;
    }
    if (marker === "r") {
      const payload = strip(this.inline(rest));
      if (payload) this.pendingSpeaker = payload;
      return;
    }
    if (marker === "b") {
      this.boundary(6, 0);
      return;
    }
    if (POETRY.has(marker)) {
      const level = DIGIT.test(marker.slice(-1)) ? parseInt(marker.slice(-1), 10) : 1;
      this.boundary(2, level);
      this.append(this.inline(rest));
      return;
    }
    if (PARAGRAPH.has(marker)) {
      this.boundary(0, 0);
      this.append(this.inline(rest));
      return;
    }
    if (SKIP.has(marker) || marker === "w" || marker === "wg") {
      // Metadata, intro prose, or a word marker at line start.
      if (this.verse !== null) this.append(this.inline(rest));
      return;
    }
    if (this.verse !== null) this.append(this.inline(rest));
  }

  finish(): [Verse[][], number] {
    this.flush();
    this.chapters = this.chapters.filter((chapter) => chapter.length);
    return [this.chapters, this.firstChapter];
  }
}

/** Collapse whitespace and return old-index -> new-index offsets. */
export function normalize(text: string): [string, number[]] {
  const out: string[] = [];
  const mapping = new Array<number>(text.length + 1).fill(0);
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    mapping[index] = out.length;
    if (isSpace(char)) {
      if (out.length && out[out.length - 1] !== " ") out.push(" ");
    } else {
      out.push(char);
    }
  }
  mapping[text.length] = out.length;
  while (out.length && out[out.length - 1] === " ") out.pop();
  for (let index = 0; index < mapping.length; index++) {
    if (mapping[index] > out.length) mapping[index] = out.length;
  }
  return [out.join(""), mapping];
}

export function parseBook(text: string): [Verse[][], number] {
  const book = new Book();
  for (const line of splitLines(text)) book.line(line);
  return book.finish();
}
