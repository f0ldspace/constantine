// Add the deuterocanon and pseudepigrapha to the reader's data.
//
// The panel's original seven translations are 66-book Protestant Bibles from
// bible-rs. This script adds what the wider canons contain, without touching the
// text of those translations:
//
//     data/kjva.json       the KJV plus the 1611 Apocrypha (81 books)
//     data/apocrypha.json  3 and 4 Maccabees, the Letter of Jeremiah, Psalm 151
//                          (Brenton's Septuagint) and 1 Enoch and Jubilees
//                          (R. H. Charles)
//
// It also rewrites every translation's `books` header to schema 2, where a
// book carries a stable id instead of being identified by its position.
//
// Deuterocanon and pseudepigrapha are documents, not translations, so a book id
// is the same in every file that carries it. A translation's own book list is
// authoritative for what it contains and for chapter numbers (Brenton's Greek
// Esther is chapters 10-16 rather than 1-7, which is recorded as `firstChapter`).
//
// Usage: bun tools/build_extras.ts .sources data
//     .sources/eng-kjv/          unzipped eBible King James Version + Apocrypha
//     .sources/brenton/          unzipped eBible Brenton Septuagint
//     .sources/1-enoch.json      Charles 1913, verse-aligned JSON
//     .sources/jubilees.json     Charles 1913, verse-aligned JSON
//
// tools/fetch_extras.sh downloads all four.
// (Ported from tools/build_extras.py.)

import { readdirSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { dump, readJson, readTextSig, die, pad, rpad, squashSpaces } from "./lib.ts";
import { parseBook } from "./usfm.ts";

// The 66-book order, with the ids the panel stores in highlights, notes and
// reading history. The ids are stable across translations and across releases.
export const CANON: [string, string, string, number][] = [
  ["gen", "Genesis", "Gen", 50], ["exo", "Exodus", "Exod", 40],
  ["lev", "Leviticus", "Lev", 27], ["num", "Numbers", "Num", 36],
  ["deu", "Deuteronomy", "Deut", 34], ["jos", "Joshua", "Josh", 24],
  ["jdg", "Judges", "Judg", 21], ["rut", "Ruth", "Ruth", 4],
  ["1sa", "1 Samuel", "1 Sam", 31], ["2sa", "2 Samuel", "2 Sam", 24],
  ["1ki", "1 Kings", "1 Kgs", 22], ["2ki", "2 Kings", "2 Kgs", 25],
  ["1ch", "1 Chronicles", "1 Chr", 29], ["2ch", "2 Chronicles", "2 Chr", 36],
  ["ezr", "Ezra", "Ezra", 10], ["neh", "Nehemiah", "Neh", 13],
  ["est", "Esther", "Esth", 10], ["job", "Job", "Job", 42],
  ["psa", "Psalms", "Ps", 150], ["pro", "Proverbs", "Prov", 31],
  ["ecc", "Ecclesiastes", "Eccl", 12], ["sng", "Song of Solomon", "Song", 8],
  ["isa", "Isaiah", "Isa", 66], ["jer", "Jeremiah", "Jer", 52],
  ["lam", "Lamentations", "Lam", 5], ["ezk", "Ezekiel", "Ezek", 48],
  ["dan", "Daniel", "Dan", 12], ["hos", "Hosea", "Hos", 14],
  ["jol", "Joel", "Joel", 3], ["amo", "Amos", "Amos", 9],
  ["oba", "Obadiah", "Obad", 1], ["jon", "Jonah", "Jonah", 4],
  ["mic", "Micah", "Mic", 7], ["nam", "Nahum", "Nah", 3],
  ["hab", "Habakkuk", "Hab", 3], ["zep", "Zephaniah", "Zeph", 3],
  ["hag", "Haggai", "Hag", 2], ["zec", "Zechariah", "Zech", 14],
  ["mal", "Malachi", "Mal", 4],
  ["mat", "Matthew", "Matt", 28], ["mrk", "Mark", "Mark", 16],
  ["luk", "Luke", "Luke", 24], ["jhn", "John", "John", 21],
  ["act", "Acts", "Acts", 28], ["rom", "Romans", "Rom", 16],
  ["1co", "1 Corinthians", "1 Cor", 16], ["2co", "2 Corinthians", "2 Cor", 13],
  ["gal", "Galatians", "Gal", 6], ["eph", "Ephesians", "Eph", 6],
  ["php", "Philippians", "Phil", 4], ["col", "Colossians", "Col", 4],
  ["1th", "1 Thessalonians", "1 Thess", 5], ["2th", "2 Thessalonians", "2 Thess", 3],
  ["1ti", "1 Timothy", "1 Tim", 6], ["2ti", "2 Timothy", "2 Tim", 4],
  ["tit", "Titus", "Titus", 3], ["phm", "Philemon", "Phlm", 1],
  ["heb", "Hebrews", "Heb", 13], ["jas", "James", "Jas", 5],
  ["1pe", "1 Peter", "1 Pet", 5], ["2pe", "2 Peter", "2 Pet", 3],
  ["1jn", "1 John", "1 John", 5], ["2jn", "2 John", "2 John", 1],
  ["3jn", "3 John", "3 John", 1], ["jud", "Jude", "Jude", 1],
  ["rev", "Revelation", "Rev", 22],
];
export const CANON_IDS = CANON.map((book) => book[0]);

// KJV 1611 order of the Apocrypha, with its own short titles and the USFM code
// eBible uses for it.
const KJV_APOCRYPHA: [string, string, string, string][] = [
  ["1es", "1 Esdras", "1 Es", "1ES"],
  ["2es", "2 Esdras", "2 Es", "2ES"],
  ["tob", "Tobit", "Tob", "TOB"],
  ["jdt", "Judith", "Jdt", "JDT"],
  ["estg", "The Rest of Esther", "Rest Esth", "ESG"],
  ["wis", "The Wisdom of Solomon", "Wis", "WIS"],
  ["sir", "Ecclesiasticus", "Sir", "SIR"],
  ["bar", "Baruch", "Bar", "BAR"],
  ["s3y", "The Song of the Three Holy Children", "S3Y", "S3Y"],
  ["sus", "The History of Susanna", "Sus", "SUS"],
  ["bel", "Bel and the Dragon", "Bel", "BEL"],
  ["man", "The Prayer of Manasseh", "Man", "MAN"],
  ["1ma", "1 Maccabees", "1 Ma", "1MA"],
  ["2ma", "2 Maccabees", "2 Ma", "2MA"],
];

const BRENTON_SOURCE = "Brenton, Greek Septuagint in English (1851)";
const CHARLES_SOURCE = "R. H. Charles (1913)";

const BRENTON_EXTRAS: [string, string, string, string, string][] = [
  ["3ma", "3 Maccabees", "3 Ma", "3MA", BRENTON_SOURCE],
  ["4ma", "4 Maccabees", "4 Ma", "4MA", BRENTON_SOURCE],
  ["lje", "The Letter of Jeremiah", "Lje", "LJE", BRENTON_SOURCE],
];

export const TRANSLATIONS: Record<string, [string, string]> = {
  kjv: ["KJV", "King James Version"],
  web: ["WEB", "World English Bible"],
  bsb: ["BSB", "Berean Standard Bible"],
  asv: ["ASV", "American Standard Version"],
  ylt: ["YLT", "Young's Literal Translation"],
  dby: ["DBY", "Darby Translation"],
  wbs: ["WBS", "Webster Bible"],
};

function findUsfm(root: string, code: string): string {
  const matches = readdirSync(root).filter((f) => f.includes(code) && f.endsWith(".usfm")).sort();
  if (!matches.length) die(`missing USFM for ${code} under ${root}`);
  return join(root, matches[0]);
}

function loadUsfm(root: string, code: string): [any[][], number] {
  return parseBook(readTextSig(findUsfm(root, code)));
}

const flatten = (text: string): string => squashSpaces(text).trim();

/** A chapter of plain strings (Enoch, Jubilees) in the panel's shape. */
function plainChapter(verses: string[]): any[] {
  return verses.map((text, i) => [i + 1, i + 1, flatten(text), [], []]);
}

const bookHeader = (bookId: string, name: string, abbr: string, chapters: number,
                    first = 1, source = ""): any[] =>
  [bookId, name, abbr, chapters, first, source];

const isText = (chapters: any[][]): boolean => chapters.some((chapter) => chapter.length);

const versesIn = (chapters: any[][]): number =>
  chapters.reduce((sum, chapter) => sum + chapter.length, 0);

// ---- Build -------------------------------------------------------------------
function main(): void {
  const src = process.argv[2];
  const outDir = process.argv[3];
  if (!src || !outDir) {
    console.log(`Add the deuterocanon and pseudepigrapha to the reader's data.

Usage: bun tools/build_extras.ts .sources data`);
    process.exit(2);
  }
  mkdirSync(outDir, { recursive: true });

  const kjv = readJson(join(outDir, "kjv.json"));
  if (kjv.chapters.length !== 1189) die("data/kjv.json is not the 66-book KJV");

// ---- KJV + Apocrypha ---------------------------------------------------------
const kjvChapters: any[][][] = {};
{
  let offset = 0;
  for (const book of CANON) {
    kjvChapters[book[0]] = kjv.chapters.slice(offset, offset + book[3]);
    offset += book[3];
  }
}

  const kjvRoot = join(src, "eng-kjv");
const kjvaBooks = CANON.slice(0, 39).map((b) => [b[0], b[1], b[2], b[3], 1, ""]);
const kjvaChapters: any[][] = [];
for (const book of CANON.slice(0, 39)) kjvaChapters.push(...kjvChapters[book[0]]);
for (const [bookId, name, abbr, code] of KJV_APOCRYPHA) {
  const [chapters, first] = loadUsfm(kjvRoot, code);
  if (!isText(chapters)) die(`no verses parsed for ${code}`);
  kjvaBooks.push(bookHeader(bookId, name, abbr, chapters.length, first));
  kjvaChapters.push(...chapters);
}
kjvaBooks.push(...CANON.slice(39).map((b) => [b[0], b[1], b[2], b[3], 1, ""]));
for (const book of CANON.slice(39)) kjvaChapters.push(...kjvChapters[book[0]]);

const kjva = {
  schema: 2,
  id: "kjva",
  abbrev: "KJVA",
  name: "King James Version with Apocrypha",
  language: "en",
  license: "Public domain",
  copyright: "",
  books: kjvaBooks,
  chapters: kjvaChapters,
};
dump(join(outDir, "kjva.json"), kjva);
console.log(`${pad("kjva.json", 15)}${rpad(kjvaBooks.length, 3)} books  ${rpad(kjvaChapters.length, 4)} chapters  ${rpad(versesIn(kjvaChapters), 5)} verses`);

// ---- Additional apocrypha and pseudepigrapha ---------------------------------
  const brenton = join(src, "brenton");
const apocBooks: any[] = [];
const apocChapters: any[][] = [];
for (const [bookId, name, abbr, code, source] of BRENTON_EXTRAS) {
  const [chapters, first] = loadUsfm(brenton, code);
  if (!isText(chapters)) die(`no verses parsed for ${code}`);
  apocBooks.push(bookHeader(bookId, name, abbr, chapters.length, first, source));
  apocChapters.push(...chapters);
}

const [psalmChapters] = loadUsfm(brenton, "PSA");
if (psalmChapters.length < 151) die("Brenton Psalms has no Psalm 151");
apocBooks.push(bookHeader("ps151", "Psalm 151", "Ps 151", 1, 1, BRENTON_SOURCE));
apocChapters.push(psalmChapters[150]);

for (const [slug, bookId, name, abbr] of [
  ["1-enoch.json", "1en", "1 Enoch", "1 En"],
  ["jubilees.json", "jub", "Jubilees", "Jub"],
] as const) {
  const data = readJson(join(src, slug));
  const chapters = data.chapters.map((chapter: string[]) => plainChapter(chapter));
  if (!isText(chapters)) die(`${slug} has no chapters`);
  apocBooks.push(bookHeader(bookId, name, abbr, chapters.length, 1, CHARLES_SOURCE));
  apocChapters.push(...chapters);
}

const apoc = {
  schema: 2,
  id: "apocrypha",
  abbrev: "APOC",
  name: "Apocrypha & Pseudepigrapha",
  language: "en",
  license: "Public domain",
  copyright: "",
  books: apocBooks,
  chapters: apocChapters,
};
dump(join(outDir, "apocrypha.json"), apoc);
console.log(`${pad("apocrypha.json", 15)}${rpad(apocBooks.length, 3)} books  ${rpad(apocChapters.length, 4)} chapters  ${rpad(versesIn(apocChapters), 5)} verses`);

// ---- Schema 2 headers for the original seven --------------------------------
for (const [translationId, [abbrev, name]] of Object.entries(TRANSLATIONS)) {
  const path = join(outDir, `${translationId}.json`);
  const data = readJson(path);
  if (data.chapters.length !== 1189 || data.books.length !== 66) {
    die(`${path} is not a 66-book translation`);
  }
  data.schema = 2;
  data.books = CANON.map((b) => [b[0], b[1], b[2], b[3], 1, ""]);
  dump(path, data);
  console.log(`${pad(path.split("/").pop(), 15)}${data.name}`);
}

const index = {
  schema: 2,
  translations: [
    ...Object.entries(TRANSLATIONS).map(([key, [abbrev, name]]) =>
      ({ id: key, abbrev, name, books: 66 })),
    { id: "kjva", abbrev: "KJVA", name: kjva.name, books: kjvaBooks.length },
    { id: "apocrypha", abbrev: "APOC", name: apoc.name, books: apocBooks.length },
  ],
};
  dump(join(outDir, "index.json"), index);
}

if (import.meta.main) main();
