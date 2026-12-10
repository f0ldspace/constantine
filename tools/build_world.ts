// Build the non-English translations from eBible.org USFM.
//
// Each translation is the 66-book Bible in the language's own words: the book
// names and short titles come from the USFM headers (\toc2, \toc3, \h), so the
// library, references and search read in that language. The verse text goes
// through the same USFM reader as KJVA.
//
// Usage:
//     tools/fetch_world.sh            # downloads into .sources/world, then runs this
//     bun tools/build_world.ts .sources/world data
// (Ported from tools/build_world.py.)

import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { join, basename } from "node:path";
import * as OpenCC from "opencc-js";
import { dump, readTextSig, die, f2, pad, rpad, strip } from "./lib.ts";
import { CANON } from "./build_extras.ts";
import { parseBook } from "./usfm.ts";

// id, eBible id, abbreviation, name (in its language), language code, language
// (in English), language (in itself), direction, licence, copyright line.
export const WORLD: [string, string, string, string, string, string, string, string, string, string][] = [
  ["cuvs", "cmn-cu89s", "CUV", "和合本（简体）", "zh", "Chinese", "中文", "ltr",
   "Public domain", "Chinese Union Version, simplified script (1919). Public domain."],
  ["hiirv", "hin2017", "IRV-HI", "इंडियन रिवाइज्ड वर्जन", "hi", "Hindi", "हिन्दी", "ltr",
   "CC BY-SA 4.0", "Indian Revised Version (Hindi) © 2017, 2018, 2019 Bridge Connectivity Solutions. CC BY-SA 4.0."],
  ["rv1909", "spaRV1909", "RV1909", "Reina-Valera 1909", "es", "Spanish", "Español", "ltr",
   "Public domain", "Santa Biblia, Reina-Valera (1909). Public domain."],
  ["svd", "arb-vd", "SVD", "ترجمة فان دايك", "ar", "Arabic", "العربية", "rtl",
   "Public domain", "Arabic Van Dyck (Smith & Van Dyck, 1865). Public domain."],
  ["lsg", "fraLSG", "LSG", "Louis Segond 1910", "fr", "French", "Français", "ltr",
   "Public domain", "La Bible, Louis Segond (1910). Public domain."],
  ["bnirv", "benirv", "IRV-BN", "ইন্ডিয়ান রিভাইজড ভার্সন", "bn", "Bengali", "বাংলা", "ltr",
   "CC BY-SA 4.0", "Indian Revised Version (Bengali) © 2018, 2019 Bridge Connectivity Solutions. CC BY-SA 4.0."],
  ["blivre", "porbr2018", "BLIVRE", "Bíblia Livre", "pt", "Portuguese", "Português", "ltr",
   "CC BY 3.0 BR", "Bíblia Livre © 2018 Diego Santos, Mario Sérgio e Marco Teles. CC BY 3.0 Brasil."],
  ["synod", "russyn", "SYNOD", "Синодальный перевод", "ru", "Russian", "Русский", "ltr",
   "Public domain", "Russian Synodal Translation (1876). Public domain."],
  ["ayt", "indayt", "AYT", "Alkitab Yang Terbuka", "id", "Indonesian", "Bahasa Indonesia", "ltr",
   "CC BY-NC-SA", "Alkitab Yang Terbuka © 2011–2024 YLSA-AYT. Non-commercial use, CC BY-NC-SA."],
  ["urgv", "urdgvu", "UGV", "اردو جیو ورژن", "ur", "Urdu", "اردو", "rtl",
   "CC BY-NC-ND 4.0", "Urdu Geo Version © 2019. CC BY-NC-ND 4.0: text shared unaltered, not for sale."],
  // Korean (1910, eBible "kor") is left out: its 1 Peter stops at 4:14.
  ["lut1912", "deu1912", "LUT1912", "Lutherbibel 1912", "de", "German", "Deutsch", "ltr",
   "Public domain", "Lutherbibel (1912). Public domain."],
  ["ubg", "polubg", "UBG", "Uwspółcześniona Biblia Gdańska", "pl", "Polish", "Polski", "ltr",
   "CC BY-ND 4.0", "Uwspółcześniona Biblia Gdańska © 2018 Fundacja Wrota Nadziei. CC BY-ND 4.0: text shared unaltered."],
];

// eBible's simplified CUV leaves a space where a rare character in a name did
// not survive (以弗 for 以弗仑). The traditional edition has them; a gap is
// filled from it, converted to simplified, where the two verses line up.
export const FILLS: Record<string, string> = { cuvs: "cmn-cu89t" };
const GAP = /(?<=[\u3400-\u9fff]) (?=[\u3400-\u9fff])/g;

const MARKER = /^\\(h|toc1|toc2|toc3)\s+(.+?)\s*$/gmu;

// { from: 't', to: 'cn' } is opencc-js's name for the same t2s config the
// Python original used.
const convert = OpenCC.Converter({ from: "t", to: "cn" });

const isAscii = (text: string): boolean => /^[\x00-\x7f]*$/.test(text);

function findBook(root: string, code: string): string {
  const matches = readdirSync(root).filter((f) => f.endsWith(".usfm") && new RegExp("^\\d+-" + code).test(f)).sort();
  if (matches.length !== 1) {
    die(`${basename(root)}: want one USFM file for ${code}, found ${matches.length}`);
  }
  return join(root, matches[0]);
}

function titles(text: string, fallback: string): [string, string] {
  const found: Record<string, string> = {};
  for (const match of text.matchAll(MARKER)) {
    found[match[1]] = strip(match[2]);
  }
  const name = found.toc2 || found.h || found.toc1 || fallback;
  let abbr = found.toc3 || "";
  // Some editions fill toc3 with a code or with the full name; keep a short title only.
  if (!abbr || abbr.length > name.length
      || (abbr.toUpperCase() === abbr && isAscii(abbr) && abbr.length === 3)) {
    abbr = name;
  }
  return [name, abbr];
}

function fillGaps(src: string, tid: string, bookId: string, chapters: any[][]): [number, number] {
  /** Fill dropped characters from the fill edition. Returns [filled, left]. */
  const other = FILLS[tid];
  if (!other) return [0, 0];
  const text = readTextSig(findBook(join(src, other), bookId.toUpperCase()));
  const [theirs] = parseBook(text);
  let filled = 0, left = 0;
  for (let number = 0; number < chapters.length; number++) {
    if (number >= theirs.length) break;
    const byVerse = new Map<number, string>();
    for (const verse of theirs[number]) byVerse.set(verse[0], verse[2]);
    for (const verse of chapters[number]) {
      const text2 = verse[2];
      const gaps: number[] = [];
      for (const match of text2.matchAll(GAP)) {
        if (text2[match.index + 1] !== "神") gaps.push(match.index);
      }
      if (!gaps.length) continue;
      const source = convert(byVerse.get(verse[0]) ?? "");
      const body = [...text2];
      const isBmp = text2.length === body.length;
      for (const at of gaps) {
        // The two editions agree character for character around the gap.
        if (isBmp && source.length === body.length
            && source[at - 1] === body[at - 1] && source[at] >= "\u3400" && source[at] <= "\u9fff") {
          body[at] = source[at];
          filled += 1;
        } else {
          left += 1;
        }
      }
      verse[2] = isBmp ? body.join("") : text2;
      left -= closeGaps(verse);
    }
  }
  return [filled, left];
}

function closeGaps(verse: any[]): number {
  /** Drop the spaces still left between two Chinese characters: stray ones in
   * the source (你 们) and ones before a nested marker (名叫 亚当). The space
   * before 神 is the edition's honorific and stays. Returns how many went. */
  const text = verse[2];
  const cut: number[] = [];
  for (const match of text.matchAll(GAP)) {
    if (text[match.index + 1] !== "神") cut.push(match.index);
  }
  for (let i = cut.length - 1; i >= 0; i--) {
    const at = cut[i];
    verse[2] = verse[2].slice(0, at) + verse[2].slice(at + 1);
    for (const mark of verse[3]) {
      if (mark[0] > at) mark[0] -= 1;
    }
    for (const span of verse[4]) {
      if (span[0] > at) span[0] -= 1;
      if (span[1] > at) span[1] -= 1;
    }
  }
  return cut.length;
}

function build(src: string, row: string[]): any {
  const [tid, ebible, abbrev, name, lang, langEn, langOwn, direction, licence, copyrightLine] = row;
  const root = join(src, ebible);
  const books: any[] = [], chapters: any[][] = [];
  let filled = 0, left = 0;
  for (const book of CANON) {
    const bookId = book[0];
    const text = readTextSig(findBook(root, bookId.toUpperCase()));
    const [ownName, ownAbbr] = titles(text, book[1]);
    const [parsed, first] = parseBook(text);
    if (!parsed.some((chapter) => chapter.length)) {
      die(`${tid}: no verses parsed for ${bookId}`);
    }
    const [done, missed] = fillGaps(src, tid, bookId, parsed);
    filled += done;
    left += missed;
    books.push([bookId, ownName, ownAbbr, parsed.length, first, ""]);
    chapters.push(...parsed);
  }
  if (filled || left) {
    console.log(`${tid}: filled ${filled} dropped characters from ${FILLS[tid]}, ${left} left`);
  }
  return {
    schema: 2,
    id: tid,
    abbrev,
    name,
    language: lang,
    languageName: langEn,
    languageNative: langOwn,
    direction,
    license: licence,
    copyright: copyrightLine,
    books,
    chapters,
  };
}

function main(): void {
  const src = process.argv[2];
  const outDir = process.argv[3];
  if (!src || !outDir) {
    console.log(`Build the non-English translations from eBible.org USFM.

Usage:
    bun tools/build_world.ts .sources/world data`);
    process.exit(2);
  }
  const canonCounts = new Map(CANON.map((book) => [book[0], book[3]]));
  // CONST_WORLD=a,b limits the build to those ids (used to check one
  // translation without the other downloads).
  const selected = process.env.CONST_WORLD
    ? WORLD.filter((row) => process.env.CONST_WORLD!.split(",").includes(row[0]))
    : WORLD;
  const written: any[] = [];
  for (const row of selected) {
    const data = build(src, row);
    const out = join(outDir, `${data.id}.json`);
    dump(out, data);
    const verses = data.chapters.reduce((sum: number, chapter: any[]) => sum + chapter.length, 0);
    const odd = data.books
      .filter((b: any[]) => b[3] !== canonCounts.get(b[0]))
      .map((b: any[]) => `${b[0]}=${b[3]}`);
    console.log(`${pad(basename(out), 13)}${f2(statSync(out).size / 1_000_000)} MB ${rpad(verses, 6)} verses  `
      + `${rpad(data.languageName, 11)}${odd.length ? "  chapters differ: " + odd.join(", ") : ""}`);
    written.push(data);
  }

  const indexPath = join(outDir, "index.json");
  let index: any = { schema: 2, translations: [] as any[] };
  if (existsSync(indexPath)) {
    try {
      index = JSON.parse(readFileSync(indexPath, "utf-8"));
    } catch { /* a stale index is replaced */ }
  }
  const ids = new Set(written.map((data) => data.id));
  const rows: any[] = (index.translations ?? []).filter((row: any) => !ids.has(row.id));
  rows.push(...written.map((data) => ({
    id: data.id, abbrev: data.abbrev, name: data.name, language: data.language, books: data.books.length,
  })));
  dump(indexPath, { schema: 2, translations: rows });
}

if (import.meta.main) main();
