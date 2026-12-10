// Convert bible-rs .bbl files into the compact JSON the panel reads.
//
// The .bbl layout is documented in bible-rs/crates/core/src/format.rs. We keep
// verse text, structural marks (paragraphs, poetry, headings) and character
// styles (words of Christ, translator additions, italics) so the panel can
// typeset the same text the native app does.
//
// Usage:
//     bun tools/build_data.ts .sources data
//
// The .bbl files are downloaded by tools/fetch_sources.sh. Generated JSON is
// committed, so the site needs no build step for its data.
// (Ported from tools/build_data.py.)

import { readdirSync, mkdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { decompress } from "fzstd";
import { dump, readJson, readFileSync, die, f2, pad, rpad } from "./lib.ts";
import { CANON } from "./build_extras.ts";

const CHAPTER_COUNT = CANON.reduce((sum, book) => sum + book[3], 0); // 1189

class Reader {
  data: Uint8Array;
  pos = 0;
  view: DataView;

  constructor(data: Uint8Array) {
    this.data = data;
    this.view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  }

  take(n: number): Uint8Array {
    const end = this.pos + n;
    if (end > this.data.length) die("truncated .bbl");
    const out = this.data.subarray(this.pos, end);
    this.pos = end;
    return out;
  }

  u16(): number {
    const value = this.view.getUint16(this.pos, true);
    this.pos += 2;
    return value;
  }

  u32(): number {
    const value = this.view.getUint32(this.pos, true);
    this.pos += 4;
    return value;
  }

  blob(): Uint8Array {
    return this.take(this.u32());
  }
}

const le16 = (buf: Uint8Array, i: number): number => buf[i * 2] | (buf[i * 2 + 1] << 8);
const le32 = (buf: Uint8Array, i: number): number =>
  (buf[i * 4] | (buf[i * 4 + 1] << 8) | (buf[i * 4 + 2] << 16) | (buf[i * 4 + 3] << 24)) >>> 0;

/** Map UTF-8 byte offsets to JS string indices.
 *
 * The .bbl offsets are byte offsets, but JavaScript slices UTF-16 code units. Most
 * English text is ASCII, where the two agree; curly quotes and dashes are not.
 */
function byteToChar(text: string): number[] {
  const raw = Buffer.from(text, "utf-8");
  if (raw.length === text.length) {
    return Array.from({ length: text.length + 1 }, (_, i) => i);
  }
  const out = new Array<number>(raw.length + 1).fill(0);
  let at = 0;
  for (let index = 0; index < text.length; index++) {
    const width = Buffer.byteLength(text[index], "utf-8");
    for (let k = 0; k < width; k++) out[at++] = index;
  }
  out[at] = text.length;
  return out;
}

function decode(path: string): any {
  const raw = readFileSync(path);
  const r = new Reader(raw);
  if (new TextDecoder().decode(r.take(4)) !== "BIBL") die(`${path}: not a .bbl file`);
  const version = r.u16();
  if (version !== 1) die(`${path}: unsupported version ${version}`);
  const meta = JSON.parse(new TextDecoder().decode(r.blob()));
  const bodyLen = r.u32();
  const body = decompress(r.data.subarray(r.pos));
  if (body.length !== bodyLen) die(`${path}: body length mismatch`);

  const b = new Reader(body);
  const text = new TextDecoder().decode(b.blob());
  const extra = new TextDecoder().decode(b.blob());
  const chapterVerses: number[] = [];
  for (let i = 0; i < CHAPTER_COUNT; i++) chapterVerses.push(b.u16());
  const n = b.u32();
  const numbers = b.take(n);
  const ends = b.take(n);
  const textLens = b.take(n * 2);
  const markLens = b.take(n * 2);
  const spanLens = b.take(n * 2);

  const verses: [number, number, number, number, number, number, number, number][] = [];
  let ts = 0, ms = 0, ss = 0;
  for (let i = 0; i < n; i++) {
    const tl = le16(textLens, i);
    const ml = le16(markLens, i);
    const sl = le16(spanLens, i);
    verses.push([numbers[i], ends[i], ts, tl, ms, ml, ss, sl]);
    ts += tl;
    ms += ml;
    ss += sl;
  }
  const textBytes = Buffer.from(text, "utf-8");
  if (ts !== textBytes.length) die(`${path}: text length mismatch ${ts} != ${textBytes.length}`);

  const m = b.u32();
  const offs = b.take(m * 2);
  const kinds = b.take(m);
  const levels = b.take(m);
  const pstarts = b.take(m * 4);
  const plens = b.take(m * 4);
  const marks: [number, number, number, string][] = [];
  const extraBytes = Buffer.from(extra, "utf-8");
  for (let i = 0; i < m; i++) {
    let payload = "";
    // The Python original tests the single byte pstarts[i]/plens[i], not the
    // i-th u32 — kept as it is, because the committed data was cut by it.
    if (pstarts[i] || plens[i]) {
      payload = extraBytes.subarray(le32(pstarts, i), le32(pstarts, i) + le32(plens, i)).toString("utf-8");
    }
    marks.push([le16(offs, i), kinds[i], levels[i], payload]);
  }

  const k = b.u32();
  const starts = b.take(k * 2);
  const endsB = b.take(k * 2);
  const styles = b.take(k);
  const spans: [number, number, number][] = [];
  for (let i = 0; i < k; i++) spans.push([le16(starts, i), le16(endsB, i), styles[i]]);

  const cut = (blob: Uint8Array, start: number, length: number): string =>
    Buffer.from(blob.buffer, blob.byteOffset + start, length).toString("utf-8");

  const chapters: any[][] = [];
  let vi = 0;
  for (const count of chapterVerses) {
    const chapter: any[] = [];
    for (let v = 0; v < count; v++) {
      const [num, numEnd, tstart, tlen, mstart, mlen, sstart, slen] = verses[vi];
      vi += 1;
      const verseText = cut(textBytes, tstart, tlen);
      const cmap = byteToChar(verseText);
      const at = (offset: number): number => (offset < cmap.length ? cmap[offset] : verseText.length);
      chapter.push([
        num,
        numEnd,
        verseText,
        marks.slice(mstart, mstart + mlen).map(([o, kind, level, payload]) => [at(o), kind, level, payload]),
        spans.slice(sstart, sstart + slen).map(([s, e, style]) => [at(s), at(e), style]),
      ]);
    }
    chapters.push(chapter);
  }
  if (vi !== n) die(`${path}: verse count mismatch ${vi} != ${n}`);

  const metaBooks: any[] = meta.books || [];
  const books = CANON.map(([bookId, name, short, ch], i) => {
    const metaShort = i < metaBooks.length ? metaBooks[i].short ?? "" : "";
    return [bookId, name, metaShort || short, ch, 1, ""];
  });

  return {
    schema: 2,
    id: meta.id,
    abbrev: meta.abbrev,
    name: meta.name,
    language: meta.language ?? "en",
    license: meta.license ?? "",
    copyright: meta.copyright ?? "",
    books,
    chapters,
  };
}

function main(): void {
  const src = process.argv[2];
  const outDir = process.argv[3];
  if (!src || !outDir) {
    console.log(`Convert bible-rs .bbl files into the compact JSON the panel reads.

  Usage:
      bun tools/build_data.ts .sources data`);
    process.exit(2);
  }
  mkdirSync(outDir, { recursive: true });

  const written: any[] = [];
  for (const name of readdirSync(src).filter((f) => f.endsWith(".bbl")).sort()) {
    const data = decode(join(src, name));
    const out = join(outDir, `${data.id}.json`);
    dump(out, data);
    written.push(data);
    const verses = data.chapters.reduce((sum: number, ch: any[]) => sum + ch.length, 0);
    console.log(`${pad(out.split("/").pop(), 12)} ${f2(statSync(out).size / 1_000_000)} MB  ${rpad(verses, 6)} verses  ${data.name}`);
  }

  // Keep the full index (with KJVA and the apocrypha) when it is there;
  // a fresh checkout of the seven .bbl sources only knows those seven.
  const indexPath = join(outDir, "index.json");
  let existing: any = null;
  try {
    existing = readJson(indexPath);
  } catch {
    existing = null;
  }
  let rows: any[];
  if (existing && existing.schema === 2) {
    const extras = (existing.translations ?? []).filter((entry: any) =>
      entry.id === "kjva" || entry.id === "apocrypha");
    rows = written.map((data) => ({ id: data.id, abbrev: data.abbrev, name: data.name, books: data.books.length }))
      .concat(extras);
  } else {
    rows = written.map((data) => ({ id: data.id, abbrev: data.abbrev, name: data.name, books: data.books.length }));
  }
  dump(indexPath, { schema: 2, translations: rows });
}

if (import.meta.main) main();
