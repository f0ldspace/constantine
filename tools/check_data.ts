// Validate the committed translation files.
//
// Catches the mistakes a USFM conversion makes: a book list that disagrees with
// the chapter array, a chapter count that is off, a verse number that goes
// backwards, an offset that points past the text, a span that is inverted.
//
// Usage: bun tools/check_data.ts [data]
// (Ported from tools/check_data.py.)

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pad, rpad } from "./lib.ts";

function check(name: string, data: any): string[] {
  const problems: string[] = [];
  const books = data.books ?? [];
  const chapters = data.chapters ?? [];
  if (data.schema !== 2) {
    problems.push(`${name}: schema is ${data.schema}, want 2`);
  }
  if (!books.length) {
    problems.push(`${name}: no book list`);
    return problems;
  }

  const total = books.reduce((sum: number, book: any[]) => sum + book[3], 0);
  if (total !== chapters.length) {
    problems.push(`${name}: books claim ${total} chapters, file has ${chapters.length}`);
  }

  let chapterAt = 0;
  for (const book of books) {
    const [bookId, nameB, abbr, count, first] = [...book, "", "", "", 0, 0, ""].slice(0, 6);
    if (!nameB || !abbr) {
      problems.push(`${name}: ${bookId} has no name or abbreviation`);
    }
    for (let index = 0; index < count; index++) {
      const chapter = chapters[chapterAt + index];
      if (!chapter || !chapter.length) {
        problems.push(`${name}: ${bookId} ${first + index} is empty`);
        continue;
      }
      const expected = first + index;
      const numbers = chapter.map((verse: any[]) => verse[0]);
      if (numbers.some((b: number, i: number) => i > 0 && b <= numbers[i - 1])) {
        problems.push(`${name}: ${bookId} ${expected} verse numbers repeat or go backwards`);
      }
      for (const verse of chapter) {
        const [number, end, text, marks, spans] = [...verse, [], []].slice(0, 5);
        if (!String(text).trim()) {
          problems.push(`${name}: ${bookId} ${expected}:${number} has no text`);
          continue;
        }
        if (end < number) {
          problems.push(`${name}: ${bookId} ${expected}:${number} ends at ${end}`);
        }
        for (const mark of marks) {
          if (!(0 <= mark[0] && mark[0] <= String(text).length)) {
            problems.push(`${name}: ${bookId} ${expected}:${number} mark offset ${mark[0]} outside text`);
          }
        }
        for (const span of spans) {
          const [start, stop, style] = span.slice(0, 3);
          if (!(0 <= start && start <= stop && stop <= String(text).length)) {
            problems.push(`${name}: ${bookId} ${expected}:${number} span ${start}-${stop} outside text`);
          }
          if (style > 6) {
            problems.push(`${name}: ${bookId} ${expected}:${number} unknown style ${style}`);
          }
        }
        if (String(text).includes("\\")) {
          problems.push(`${name}: ${bookId} ${expected}:${number} still contains a USFM marker`);
        }
      }
    }
    chapterAt += count;
  }

  if (chapterAt !== chapters.length) {
    problems.push(`${name}: book list walks ${chapterAt} chapters, file has ${chapters.length}`);
  }
  return problems;
}

function main(): void {
  const dataDir = process.argv[2] ?? "data";
  let failures = 0;
  for (const file of readdirSync(dataDir).filter((f) => f.endsWith(".json")).sort()) {
    // index.json is the panel list; semantic.json and verses.json are the
    // search tables from build_semantic.ts and build_verses.ts. None are
    // translations to validate.
    if (file === "index.json" || file === "semantic.json" || file === "verses.json") continue;
    const raw = JSON.parse(readFileSync(join(dataDir, file), "utf-8"));
    const problems = check(file, raw);
    if (problems.length) {
      failures += 1;
      console.log(`FAIL ${file}`);
      for (const problem of problems.slice(0, 20)) console.log("  ", problem);
    } else {
      const data = raw;
      console.log(`ok   ${pad(file, 16)} ${rpad(data.books.length, 3)} books  `
        + `${rpad(data.chapters.length, 4)} chapters  `
        + `${rpad(data.chapters.reduce((sum: number, c: any[]) => sum + c.length, 0), 5)} verses`);
    }
  }
  process.exit(failures ? 1 : 0);
}

if (import.meta.main) main();
