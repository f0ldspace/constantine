// Draw the website's install assets: icons, shortcut icons and iOS startup images.
//
//     bun tools/build_pwa_assets.ts        (uses @resvg/resvg-js, no system renderer)
//
// Everything is the dove of the splash, drawn from the path in app/core.js,
// so the set stays in step. It writes into icons/ and splash/ and prints the
// <link rel="apple-touch-startup-image"> tags that index.html carries. The
// install-sheet screenshots in screens/ are taken from the running site, not
// drawn here. Run it again only when the mark or the colours change.
// (Ported from tools/build_pwa_assets.py. The Python original rendered with
// rsvg-convert; this port renders with resvg, so the PNG bytes differ — the
// SVGs are byte-identical.)

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { die } from "./lib.ts";

const ROOT = resolve(import.meta.dir, "..");
const ICONS = join(ROOT, "icons");
const SPLASH = join(ROOT, "splash");
const DARK = ["#0f0e0c", "#ece6da"], LIGHT = ["#f4efe4", "#211d17"];

// The mark's number, which the icons' addresses carry (?v=) in index.html and
// manifest.webmanifest: a browser or an installed app that has the old picture
// under the old address asks again. Raise it, there and here, with the mark.
const MARK = 2;

// The tile behind the icons is the dark paper with a little light at its
// middle, and the dove on it is the light paper: the whitest the reader has.
const TILE_GLOW = "#2a2620", WHITE = "#f4efe4";

// Python's f"{x}" for a float always keeps one decimal on whole numbers.
const pyFloat = (x: number): string => (Number.isInteger(x) ? x.toFixed(1) : String(x));

// The dove, its height on the sigil's 40-unit square and the point of it that
// goes in the middle are the page's own (app/core.js).
function pageMark(): [string, number, [number, number]] {
  const source = readFileSync(join(ROOT, "app", "core.js"), "utf-8");
  const path = /export const DOVE = "([^"]+)"/.exec(source)?.[1];
  const tallMatch = /export const DOVE_TALL = ([\d.]+)/.exec(source);
  const mid = /export const DOVE_MID = \[([\d.]+), ([\d.]+)\]/.exec(source);
  if (!path || !tallMatch || !mid) die("build_pwa_assets: app/core.js has no DOVE constants");
  return [path, parseFloat(tallMatch[1]), [parseFloat(mid[1]), parseFloat(mid[2])]];
}
const [DOVE, DOVE_TALL, DOVE_MID] = pageMark();

// The dove on a square of `box` units, `tall` of them high.
function dove(ink: string, box = 40, tall = DOVE_TALL): string {
  const k = tall / 100;
  return `<path transform="translate(${(box / 2 - DOVE_MID[0] * k).toFixed(3)} ${(box / 2 - DOVE_MID[1] * k).toFixed(3)}) scale(${k.toFixed(4)})" `
    + `d="${DOVE}" fill="${ink}"/>`;
}

// The sigil on a 40-unit square: the dotted ring, the dove.
function sigil(ink: string, white?: string): string {
  return `<circle cx="20" cy="20" r="19" stroke="${ink}" stroke-opacity="0.3" stroke-width="0.7" stroke-dasharray="1.2 3.2"/>`
    + dove(white ?? ink);
}

function placed(width: number, height: number, size: number, ink: string, body?: string): string {
  const scale = size / 40;
  return `<g transform="translate(${pyFloat((width - size) / 2)} ${pyFloat((height - size) / 2)}) scale(${pyFloat(scale)})" fill="none">`
    + `${body ?? sigil(ink)}</g>`;
}

function svg(width: number, height: number, inner: string, paper?: string, glow = false): string {
  let back = paper ? `<rect width="${width}" height="${height}" fill="${paper}"/>` : "";
  if (glow) {
    back += `<defs><radialGradient id="glow"><stop offset="0" stop-color="${TILE_GLOW}"/>`
      + `<stop offset="1" stop-color="${TILE_GLOW}" stop-opacity="0"/></radialGradient></defs>`
      + `<rect width="${width}" height="${height}" fill="url(#glow)"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">${back}${inner}</svg>`;
}

async function png(path: string, source: string, width: number, height: number): Promise<void> {
  const { Resvg } = await import("@resvg/resvg-js");
  const rendered = new Resvg(source, { fitTo: { mode: "width", value: width } }).render();
  writeFileSync(path, rendered.asPng());
}

function write(path: string, text: string): void {
  writeFileSync(path, text + "\n");
}

// The reader's own line icons (app/core.js), on a 24-unit square. Today
// keeps the morning star: it is the verse of the day's glyph, not the app's mark.
const GLYPHS: Record<string, string> = {
  today: '<path d="M12 3Q13.7 10.3 19.2 12Q13.7 13.7 12 21Q10.3 13.7 4.8 12Q10.3 10.3 12 3z" fill="{ink}"/>',
  library: '<path d="M5 4.5h10.5A2.5 2.5 0 0 1 18 7v12.5H7.5A2.5 2.5 0 0 1 5 17z"/><path d="M5 17a2.5 2.5 0 0 1 2.5-2.5H18"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L20 20"/>',
};

// iPhones in portrait: CSS width, CSS height, pixel ratio.
const PHONES: [number, number, number][] = [
  [440, 956, 3],  // 16 Pro Max, 17 Pro Max
  [430, 932, 3],  // 14 Pro Max, 15 and 16 Plus, 15 Pro Max
  [428, 926, 3],  // 12 and 13 Pro Max, 14 Plus
  [420, 912, 3],  // Air
  [402, 874, 3],  // 16 Pro, 17, 17 Pro
  [393, 852, 3],  // 14 Pro, 15, 15 Pro, 16
  [390, 844, 3],  // 12, 13, 14, 16e
  [375, 812, 3],  // X, XS, 11 Pro, 12 and 13 mini
  [414, 896, 3],  // XS Max, 11 Pro Max
  [414, 896, 2],  // XR, 11
  [375, 667, 2],  // SE
];

async function main(): Promise<void> {
  mkdirSync(SPLASH, { recursive: true });
  const [paper, ink] = DARK;

  // The icon fills its square. The maskable one keeps the whole mark inside
  // the middle 80% (its ring reaches 76%), so any launcher's mask leaves it
  // whole.
  const icon = svg(512, 512, placed(512, 512, 440, ink, sigil(ink, WHITE)), paper, true);
  const maskable = svg(512, 512, placed(512, 512, 410, ink, sigil(ink, WHITE)), paper, true);
  write(join(ICONS, "icon.svg"), icon);
  write(join(ICONS, "maskable.svg"), maskable);
  for (const size of [192, 512]) {
    await png(join(ICONS, `icon-${size}.png`), icon, size, size);
    await png(join(ICONS, `maskable-${size}.png`), maskable, size, size);
  }
  await png(join(ICONS, "apple-touch-icon.png"), icon, 180, 180);
  // Monochrome: only the alpha channel is read, so it is the dove alone.
  const mono = svg(512, 512, dove("#fff", 512, 330));
  write(join(ICONS, "monochrome.svg"), mono);
  await png(join(ICONS, "monochrome-512.png"), mono, 512, 512);
  // The tab's icon is too small for the ring: the dove on a rounded tile.
  const favicon = svg(24, 24, `<rect width="24" height="24" rx="5" fill="${paper}"/>` + dove(WHITE, 24, 18));
  write(join(ICONS, "favicon.svg"), favicon);
  await png(join(ICONS, "favicon-32.png"), favicon, 32, 32);

  for (const [name, glyph] of Object.entries(GLYPHS)) {
    let body = `<g transform="translate(26 26) scale(1.8333)" fill="none" stroke="${ink}" stroke-width="1.6" `
      + `stroke-linecap="round" stroke-linejoin="round">${glyph.replaceAll("{ink}", ink)}</g>`;
    if (name === "today") {
      body = body.replaceAll(`stroke="${ink}"`, 'stroke="none"');
    }
    await png(join(ICONS, `shortcut-${name}.png`), svg(96, 96, body, paper), 192, 192);
  }

  // iOS shows a startup image only when its media query names the device
  // exactly, so there is one a size, in each scheme.
  const tags: string[] = [];
  for (const [width, height, ratio] of PHONES) {
    for (const [scheme, [back, fore]] of [["light", LIGHT], ["dark", DARK]] as const) {
      const w = width * ratio, h = height * ratio;
      const name = `${w}x${h}-${scheme}.png`;
      await png(join(SPLASH, name), svg(w, h, placed(w, h, 96 * ratio, fore), back), w, h);
      tags.push(`<link rel="apple-touch-startup-image" href="splash/${name}?v=${MARK}" media="(device-width: ${width}px) and (device-height: ${height}px) `
        + `and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait) and (prefers-color-scheme: ${scheme})">`);
    }
  }
  console.log(tags.join("\n"));
}

if (import.meta.main) await main();
