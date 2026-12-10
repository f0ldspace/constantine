// Build the deployable site from the repository's translation files.
//
//     bun tools/build_web.ts [--app-only] [data_dir] [out_dir]
//
// Defaults: data/ -> dist/data (relative to the repository root). The one
// command writes the whole deployable site to dist/: the data below, then the
// app (see buildApp). --app-only skips the data, for quick rebuilds while
// working on the site.
//
// For every data/<id>.json it writes:
//   <out>/<id>/meta.json     the translation without its text: every key except
//                            `chapters`, plus `starts` (the flat chapter index
//                            where each book begins, in `books` order) and
//                            `total` (the number of chapters) and `allBytes`
//                            (the size of all.json, for a progress bar).
//   <out>/<id>/<book>.json   that book's chapters, a list in the same shape as
//                            the slice translation.chapters[start:start+count].
//   <out>/<id>/all.json      the whole translation as the client reads it, for
//                            search, which needs every verse.
// and copies index.json, and writes catalog.json: every translation's name,
// language, licence, copyright and per-book sources in one small file, for the
// translation list and the Sources and licences page. The client builds a
// translation object from meta.json with a sparse `chapters` array and fills a
// book's slice when it is read, so Model.js works on it unchanged.
//
// Output is minified JSON. The host compresses it (brotli or gzip).
// (Ported from tools/build_web.py.)

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, copyFileSync,
  cpSync, existsSync, statSync } from "node:fs";
import { join, dirname, relative, resolve, sep, basename } from "node:path";
import { dump } from "./lib.ts";

function build(dataDir: string, outDir: string): void {
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  let count = 0;
  const catalog: any[] = [];
  const digest = createHash("sha1");
  for (const name of readdirSync(dataDir).filter((f) => f.endsWith(".json") || f.endsWith(".bin")).sort()) {
    const source = join(dataDir, name);
    if (name === "index.json") {
      copyFileSync(source, join(outDir, name));
      continue;
    }
    if (name === "semantic.json" || name === "verses.bin" || name === "verses.json") {
      // The search extras: the related-words table (build_semantic.ts), and
      // the verse vectors + their layout (build_verses.ts). Copied verbatim
      // and hashed into the data version, so the service worker refreshes them.
      const raw = readFileSync(source);
      digest.update(raw);
      writeFileSync(join(outDir, name), raw);
      continue;
    }
    const raw = readFileSync(source);
    digest.update(raw);
    const translation = JSON.parse(raw.toString("utf-8"));
    const tid = translation.id;
    const folder = join(outDir, tid);
    mkdirSync(folder);
    const chapters = translation.chapters;
    const starts: number[] = [];
    let start = 0;
    for (const book of translation.books) {
      starts.push(start);
      dump(join(folder, book[0] + ".json"), chapters.slice(start, start + book[3]));
      start += book[3];
    }
    if (start !== chapters.length) {
      console.error(`${name}: books list ${start} chapters, file has ${chapters.length}`);
      process.exit(1);
    }
    const meta: any = {};
    for (const [key, value] of Object.entries(translation)) {
      if (key !== "chapters") meta[key] = value;
    }
    meta.starts = starts;
    meta.total = start;
    meta.allBytes = dump(join(folder, "all.json"), translation);
    dump(join(folder, "meta.json"), meta);
    catalog.push({
      id: tid,
      abbrev: translation.abbrev ?? String(tid).toUpperCase(),
      name: translation.name ?? tid,
      language: translation.language ?? "en",
      license: translation.license ?? "",
      copyright: translation.copyright ?? "",
      books: translation.books.length,
      sources: translation.books
        .filter((book: any[]) => book.length > 5 && book[5])
        .map((book: any[]) => [book[1], book[5]]),
    });
    count += 1;
  }
  dump(join(outDir, "catalog.json"), catalog);
  // The embedding model (fetched by build_verses.ts) and the onnxruntime
  // files it runs on: copied under data/ so the service worker caches them
  // the first time the reader turns on semantic search, and hashed into the
  // data version so an update replaces them.
  const modelDir = join(dataDir, "model");
  if (existsSync(modelDir)) {
    const out = join(outDir, "model");
    mkdirSync(out, { recursive: true });
    for (const file of readdirSync(modelDir).sort()) {
      const raw = readFileSync(join(modelDir, file));
      digest.update(raw);
      writeFileSync(join(out, file), raw);
    }
  }
  const ortDir = join(resolve(dataDir, ".."), "node_modules", "onnxruntime-web", "dist");
  if (existsSync(ortDir)) {
    const out = join(outDir, "ort");
    mkdirSync(out, { recursive: true });
    for (const file of ["ort.wasm.min.mjs", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"]) {
      const raw = readFileSync(join(ortDir, file));
      digest.update(raw);
      writeFileSync(join(out, file), raw);
    }
  }
  writeFileSync(join(outDir, "version.txt"), digest.digest("hex").slice(0, 12));
  console.log(`wrote ${count} translations to ${outDir}`);
}

// ---- The app ---------------------------------------------------------------
// Model.js and Emergence.js are written as plain scripts that define their
// names at the top level. The site loads each source inside a function and
// hands back every top-level name as one object, so nothing of theirs leaks
// into the page and nothing is forked.
function wrap(sourcePath: string, name: string): string {
  const source = readFileSync(sourcePath, "utf-8");
  const names = [...new Set(
    [...source.matchAll(/^(?:function|var)\s+([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]),
  )].sort();
  const exports = names.map((n) => `${n}: ${n}`).join(", ");
  return `// Generated by tools/build_web.ts from ${basename(sourcePath)}. Do not edit.\n`
    + `window.${name} = (function() {\n${source}\nreturn { ${exports} };\n})();\n`;
}

// The site's own files at the root of the repository, copied into dist as
// they are. Everything else there (data, tools, font sources, tests) stays
// out of the site; data/ is written into dist by build() above.
const SITE = ["app", "fonts", "icons", "screens", "splash", "index.html",
  "manifest.webmanifest", "style.css"];
// Not kept with the shell: Scripture is kept as it is read, and the install
// sheet's screenshots and iOS's startup images are only ever asked for by the
// system, one at a time.
const SHELL_LATER = new Set(["data", "screens", "splash"]);

function buildApp(root: string, dist: string): void {
  /** Copy the site's files into dist, add Model.js and Emergence.js, and
   * stamp the service worker with the list of shell files. */
  mkdirSync(dist, { recursive: true });
  for (const name of readdirSync(dist)) {
    if (name === "data") continue;
    const stale = join(dist, name);
    rmSync(stale, { recursive: true });
  }
  for (const name of SITE) {
    const source = join(root, name);
    const target = join(dist, name);
    if (statSync(source).isDirectory()) cpSync(source, target, { recursive: true });
    else copyFileSync(source, target);
  }
  const lib = join(dist, "lib");
  mkdirSync(lib, { recursive: true });
  for (const [source, name] of [["Model.js", "Model"], ["Emergence.js", "Sims"]] as const) {
    writeFileSync(join(lib, source.toLowerCase()),
      wrap(join(root, source), name));
  }
  copyFileSync(join(root, "LICENSES.md"), join(dist, "LICENSES.md"));

  // The stylesheet goes into the page, so the first paint waits on one file.
  const page = join(dist, "index.html");
  const sheet = join(dist, "style.css");
  const html = readFileSync(page, "utf-8");
  const css = readFileSync(sheet, "utf-8");
  const link = '<link rel="stylesheet" href="style.css">';
  if (!html.includes(link) || css.includes("</style")) {
    console.error("index.html: the stylesheet link was not found");
    process.exit(1);
  }
  writeFileSync(page, html.replaceAll(link, "<style>\n" + css + "</style>"));
  rmSync(sheet);

  const shell: string[] = ["./"];
  const digest = createHash("sha1");
  const walk = (folder: string): void => {
    const entries = readdirSync(folder, { withFileTypes: true });
    const dirs = entries.filter((e) => e.isDirectory()).map((e) => e.name)
      .filter((d) => !(folder === dist && SHELL_LATER.has(d)))
      .sort();
    const files = entries.filter((e) => e.isFile()).map((e) => e.name).sort();
    for (const name of files) {
      const path = join(folder, name);
      const rel = relative(dist, path).split(sep).join("/");
      if (rel === "sw.js" || name.endsWith(".txt")
          || (name.endsWith(".svg") && name !== "favicon.svg")) {
        continue;
      }
      digest.update(Buffer.concat([Buffer.from(rel, "utf-8"), readFileSync(path)]));
      shell.push(rel);
    }
    for (const d of dirs) walk(join(folder, d));
  };
  walk(dist);
  const worker = readFileSync(join(root, "sw.js"), "utf-8");
  digest.update(Buffer.from(worker, "utf-8"));
  let dataVersion = "0";
  const stamp = join(dist, "data", "version.txt");
  if (existsSync(stamp)) {
    dataVersion = readFileSync(stamp, "utf-8").trim();
  }
  // Python's json.dumps default separators put a space after each comma.
  const shellJson = "[" + shell.map((s) => JSON.stringify(s)).join(", ") + "]";
  writeFileSync(join(dist, "sw.js"),
    worker.replaceAll('"__SHELL__"', shellJson)
      .replaceAll("__VERSION__", digest.digest("hex").slice(0, 12))
      .replaceAll("__DATA__", dataVersion));
  console.log(`wrote the app (${shell.length} shell files) to ${dist}`);
}

if (import.meta.main) {
  const argv = process.argv.slice(2);
  const args = argv.filter((a) => !a.startsWith("--"));
  const root = resolve(import.meta.dir, "..");
  const dataDir = resolve(args[0] ?? join(root, "data"));
  const outDir = resolve(args[1] ?? join(root, "dist", "data"));
  if (!argv.includes("--app-only")) build(dataDir, outDir);
  buildApp(root, dirname(outDir));
}
