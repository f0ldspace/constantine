// Split the website's Literata, Cormorant Garamond and Pinyon Script into unicode-range subsets.
//
//     bun tools/subset_fonts.ts [literata|cormorant|pinyon]
//
// The whole Literata faces (font-sources/Literata*.ttf) are about 400 KB each
// as woff2. A browser reading English needs a fifth of that, so the site serves
// four slices per style and lets `unicode-range` fetch only the ones a page
// uses: latin, latin-ext, cyrillic, and `more` (everything else in the font:
// Greek, Vietnamese, the rarer symbols), so no character of the full font is
// lost. Every slice keeps both variable axes and the layout features a browser
// turns on by itself (kerning, ligatures, marks, localised forms); the site
// asks for no others.
//
// Cormorant Garamond sets the verse on an artwork share card (app/share.js): the
// italic for the words, the upright for the reference. Its two variable fonts
// are fetched once from google/fonts into .sources/fonts/ (git-ignored). Its
// licence is fonts/OFL-CormorantGaramond.txt.
//
// Pinyon Script is one more face the card editor offers for the verse, a formal
// round hand. It is fetched the same way, sliced the same way, and registered by
// app/share.js only when a reader chooses it. Beside its slices it gets
// pinyon-sample.woff2, a kilobyte or two holding only the letters "Ag", which is
// all the editor's typeface picker shows of a face that has not been chosen. Its
// licence is fonts/OFL-PinyonScript.txt. (It was chosen over faces that
// reserve their name, which a subset may not keep.)
//
// It writes fonts/<stem>-<slice>.woff2 and prints the @font-face rules that
// style.css carries. Run it again only when a font changes; name a family to
// do only that one.
//
// (Ported from tools/subset_fonts.py. The Python original subset with
// fontTools; this port uses the harfbuzz subsetter from subset-font, so a
// rebuilt slice is not byte-identical to the committed one — it covers the
// same codepoints, keeps the variable axes and prints the same rules.)
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, existsSync, unlinkSync, statSync, rmSync } from "node:fs";
import { join, resolve, dirname, basename } from "node:path";
import subsetFont from "subset-font";
import { die } from "./lib.ts";

const ROOT = resolve(import.meta.dir, "..");

// The ranges Google Fonts uses for the same slices.
const SLICES: [string, string][] = [
  ["latin", "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"],
  ["latin-ext", "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"],
  ["cyrillic", "U+0301,U+0400-052F,U+1C80-1C8A,U+20B4,U+2DE0-2DFF,U+A640-A69F,U+FE2E-FE2F,U+2116"],
];

function points(text: string): Set<number> {
  const found = new Set<number>();
  for (const part of text.split(",")) {
    const ends = part.replace("U+", "").split("-");
    for (let code = parseInt(ends[0], 16); code <= parseInt(ends[ends.length - 1], 16); code++) {
      found.add(code);
    }
  }
  return found;
}

function ranges(codes: Set<number>): string {
  const sorted = [...codes].sort((a, b) => a - b);
  const parts: string[] = [];
  let start = sorted[0], last = sorted[0];
  for (const code of [...sorted.slice(1), null]) {
    if (code !== null && code === last + 1) {
      last = code;
      continue;
    }
    parts.push(start === last ? "U+" + start.toString(16).toUpperCase().padStart(4, "0")
      : `U+${start.toString(16).toUpperCase().padStart(4, "0")}-${last.toString(16).toUpperCase().padStart(4, "0")}`);
    if (code === null) break;
    start = last = code;
  }
  return parts.join(",");
}

// A fixed commit of google/fonts, and the SHA-256 each file must have.
const GOOGLE = "https://raw.githubusercontent.com/google/fonts/28bc5f04830e4c1355ed94d407e545c36f412a9e/ofl/";
const FOLDER: Record<string, string> = { cormorant: "cormorantgaramond", pinyon: "pinyonscript", newsreader: "newsreader", inter: "inter" };
const SHA256: Record<string, string> = {
  "CormorantGaramond-Italic[wght].ttf": "0f48ea6abb2084537854f7174c470991a463b13036309e3b50a81511611c530d",
  "CormorantGaramond[wght].ttf": "b20b7d9626dd956b2c5e558692ad328b1f19e3275e2782db4fa07670d83f35e0",
  "PinyonScript-Regular.ttf": "4aab130a6ed27f8b8117738c84a5602edf9300cdcc0651a9a65bf96f451ac29a",
  "Newsreader[opsz,wght].ttf": "8a08d13f8a6c0d51be379a60af84f945f65369a67e509ee3c3bdcc421254d7c1",
  "Inter[opsz,wght].ttf": "29160a80ff49ddcab2c97711247e08b1fab27a484a329ce8b813d820dc559031",
};
// The faces whose picker sample is cut as its own tiny file.
const SAMPLE: Record<string, string> = { pinyon: "Ag" };
// key: family, weight range, (source file, style, stem) per style, and whether
// to keep the `more` slice. Cormorant sets only the Latin and Cyrillic
// translations, so its rest (Vietnamese, symbols) is not served.
const FAMILIES: Record<string, [string, string, [string, string, string][], boolean]> = {
  literata: ["Literata", "200 900", [["Literata.ttf", "normal", "literata"], ["Literata-Italic.ttf", "italic", "literata-italic"]], true],
  cormorant: ["Cormorant Garamond", "300 700", [["CormorantGaramond[wght].ttf", "normal", "cormorant"],
    ["CormorantGaramond-Italic[wght].ttf", "italic", "cormorant-italic"]], false],
  pinyon: ["Pinyon Script", "400", [["PinyonScript-Regular.ttf", "normal", "pinyon"]], false],
};

// ---- The cmap reader -------------------------------------------------------
// fontTools' TTFont.getBestCmap(): the most Unicode-y subtable wins, and the
// keys are the codepoints it maps.
const CMAP_ORDER: [number, number][] = [[3, 10], [0, 6], [0, 4], [3, 1], [0, 3], [0, 2], [0, 1], [0, 0]];

function bestCmap(data: Buffer): Set<number> {
  const numTables = data.readUInt16BE(4);
  let cmapAt = -1;
  for (let i = 0; i < numTables; i++) {
    const at = 12 + i * 16; // tag, checksum, offset, length
    if (data.toString("ascii", at, at + 4) === "cmap") {
      cmapAt = data.readUInt32BE(at + 8);
      break;
    }
  }
  const subtables = new Map<string, number>();
  if (cmapAt >= 0) {
    const n = data.readUInt16BE(cmapAt + 2);
    for (let j = 0; j < n; j++) {
      const rec = cmapAt + 4 + j * 8; // platform, encoding, offset (from cmapAt)
      subtables.set(`${data.readUInt16BE(rec)},${data.readUInt16BE(rec + 2)}`,
        cmapAt + data.readUInt32BE(rec + 4));
    }
  }
  let chosen: number | null = null;
  for (const key of CMAP_ORDER.map(([p, e]) => `${p},${e}`)) {
    const found = subtables.get(key);
    if (found !== undefined) {
      chosen = found;
      break;
    }
  }
  const out = new Set<number>();
  if (chosen === null) return out;
  const off = chosen;
  const format = data.readUInt16BE(off);
  if (format === 4) {
    const segCountX2 = data.readUInt16BE(off + 6);
    const segCount = segCountX2 / 2;
    const endBase = off + 14;
    const startBase = endBase + segCountX2 + 2;
    const deltaBase = startBase + segCountX2;
    const rangeBase = deltaBase + segCountX2;
    for (let seg = 0; seg < segCount; seg++) {
      const end = data.readUInt16BE(endBase + seg * 2);
      const start = data.readUInt16BE(startBase + seg * 2);
      const delta = data.readInt16BE(deltaBase + seg * 2);
      const rangeAt = data.readUInt16BE(rangeBase + seg * 2);
      for (let code = start; code <= end && code !== 0xffff; code++) {
        if (rangeAt === 0) {
          if ((code + delta) & 0xffff) out.add(code);
        } else {
          const glyphAt = rangeBase + seg * 2 + rangeAt + (code - start) * 2;
          if (glyphAt + 2 <= data.length && data.readUInt16BE(glyphAt) !== 0) out.add(code);
        }
      }
    }
  } else if (format === 12) {
    const nGroups = data.readUInt32BE(off + 12);
    for (let g = 0; g < nGroups; g++) {
      const at = off + 16 + g * 12;
      const start = data.readUInt32BE(at);
      const end = data.readUInt32BE(at + 4);
      const startGlyph = data.readUInt32BE(at + 8);
      for (let code = start; code <= end; code++) {
        if (startGlyph + (code - start) !== 0) out.add(code);
      }
    }
  } else {
    die(`subset_fonts: unsupported cmap format ${format}`);
  }
  return out;
}

async function sourcePath(key: string, source: string): Promise<string> {
  if (key === "literata") return join(ROOT, "font-sources", source);
  const path = join(ROOT, ".sources", "fonts", source);
  if (!existsSync(path)) {
    mkdirSync(dirname(path), { recursive: true });
    const response = await fetch(GOOGLE + FOLDER[key] + "/" + encodeURIComponent(source));
    if (!response.ok) die(`subset_fonts: ${response.status} fetching ${source}`);
    writeFileSync(path, Buffer.from(await response.arrayBuffer()));
  }
  const digest = createHash("sha256").update(readFileSync(path)).digest("hex");
  if (digest !== SHA256[source]) {
    unlinkSync(path);
    die(`subset_fonts: ${source} does not match its SHA-256`);
  }
  return path;
}

async function main(): Promise<void> {
  const rules: string[] = [];
  const wanted = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(FAMILIES);
  for (const [key, face] of wanted.flatMap((key) => FAMILIES[key][2].map((face) => [key, face] as const))) {
    const [source, style, stem] = face;
    const [family, weights] = FAMILIES[key];
    const path = await sourcePath(key, source);
    const fontData = readFileSync(path);
    const have = bestCmap(fontData);
    const taken = new Set<number>();
    const slices: [string, string, Set<number>][] = [];
    for (const [name, text] of SLICES) {
      const codes = new Set([...points(text)].filter((code) => have.has(code) && !taken.has(code)));
      for (const code of codes) taken.add(code);
      slices.push([name, text, codes]);
    }
    const rest = new Set([...have].filter((code) => !taken.has(code)));
    if (FAMILIES[key][3]) slices.push(["more", ranges(rest), rest]);
    if (key in SAMPLE) {
      slices.push(["sample", "", new Set([...SAMPLE[key]].map((letter) => letter.charCodeAt(0)))]);
    }
    // Later rules win where ranges overlap, so the common slice goes last.
    for (const [name, text, codes] of slices.slice().reverse()) {
      // A slice the font has next to nothing of is not worth a request.
      if (codes.size < 20 && name !== "sample") continue;
      const text2 = String.fromCodePoint(...[...codes].sort((a, b) => a - b));
      const out = Buffer.from(await subsetFont(fontData, text2, {
        targetFormat: "woff2",
        preserveNameIds: [0, 1, 2, 3, 4, 5, 6, 13, 14],
        notdefOutline: true,
      }));
      const outPath = join(ROOT, "fonts", `${stem}-${name}.woff2`);
      writeFileSync(outPath, out);
      console.log(`# ${basename(outPath)}: ${codes.size} characters, ${Math.floor(statSync(outPath).size / 1024)} KB`);
      if (name === "sample") continue;
      rules.push(`@font-face { font-family: "${family}"; font-style: ${style}; font-weight: ${weights}; font-display: swap; `
        + `src: url(fonts/${stem}-${name}.woff2) format("woff2");\n  unicode-range: ${text}; }`);
    }
  }
  console.log(rules.join("\n"));
}
if (import.meta.main) await main();
