// The share card: the verse on Vellum or Ink, or over the reader's own artwork,
// drawn on a canvas so it can be shared or saved as an image. The two papers
// follow the design's 264 × 352 card; the artwork card is set further down.
import { PAPER, SCRIPT_FONT, isPlain, DOVE, DOVE_TALL, DOVE_MID } from "./core.js";

export const SHAPES = { portrait: [1080, 1440], square: [1080, 1080], story: [1080, 1920] };
const SERIF = '"Literata", Georgia, serif', MONO = '"JetBrains Mono", ui-monospace, monospace';

function wrap(context, text, width) {
  const spaced = /\s/.test(text);
  const tokens = spaced ? text.split(/\s+/) : Array.from(text);
  const lines = [];
  let line = "";
  for (const token of tokens) {
    const next = line ? line + (spaced ? " " : "") + token : token;
    if (line && context.measureText(next).width > width) { lines.push(line); line = token; }
    else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function paint(canvas, card) {
  if (card.paper === "art" && card.art) return paintArt(canvas, card);
  const [width, height] = SHAPES[card.shape] || SHAPES.portrait;
  const c = PAPER[card.paper] || PAPER.vellum, s = width / 264;
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext("2d");
  const face = SCRIPT_FONT[card.lang] ? SCRIPT_FONT[card.lang] + ", " + SERIF : SERIF;
  const plain = isPlain(card.lang);
  context.fillStyle = c.bg; context.fillRect(0, 0, width, height);
  context.strokeStyle = c.edge; context.lineWidth = 2; context.strokeRect(1, 1, width - 2, height - 2);

  // The dove in its dotted ring.
  const top = (card.shape === "story" ? 70 : 30) * s, mark = 38 * s, k = mark / 40, cx = width / 2, cy = top + mark / 2;
  context.strokeStyle = c.ink; context.lineWidth = 0.7 * k;
  context.globalAlpha = 0.3; context.setLineDash([1.2 * k, 3.2 * k]); context.beginPath(); context.arc(cx, cy, 19 * k, 0, Math.PI * 2); context.stroke();
  context.globalAlpha = 1; context.setLineDash([]); context.fillStyle = c.ink;
  const d = k * DOVE_TALL / 100;
  context.save(); context.translate(cx - DOVE_MID[0] * d, cy - DOVE_MID[1] * d); context.scale(d, d);
  context.fill(new Path2D(DOVE)); context.restore();

  // The reference and the translation's name sit at the foot.
  const bottom = height - (card.shape === "story" ? 64 : 22) * s;
  context.textAlign = "center"; context.textBaseline = "alphabetic";
  context.direction = "ltr";
  context.font = "500 " + 8.5 * s + "px " + MONO;
  if ("letterSpacing" in context) context.letterSpacing = 0.16 * 8.5 * s + "px";
  context.fillStyle = c.faint;
  context.fillText(String(card.name).toUpperCase(), cx, bottom - 2 * s);
  if ("letterSpacing" in context) context.letterSpacing = "0px";
  const refY = bottom - 8.5 * s - 12 * s;
  context.font = (plain ? "" : "italic ") + 14 * s + "px " + face;
  context.direction = card.rtl ? "rtl" : "ltr";
  const refWidth = context.measureText(card.reference).width;
  context.font = 14 * s + "px " + SERIF;
  const dash = context.measureText("— ").width;
  const start = cx - (refWidth + dash) / 2;
  context.textAlign = "left"; context.direction = "ltr";
  context.fillStyle = c.accent;
  context.fillText("—", card.rtl ? start + refWidth + dash * 0.35 : start, refY);
  context.fillStyle = c.soft;
  context.font = (plain ? "" : "italic ") + 14 * s + "px " + face;
  context.direction = card.rtl ? "rtl" : "ltr";
  context.textAlign = card.rtl ? "right" : "left";
  context.fillText(card.reference, card.rtl ? start + refWidth : start + dash, refY);

  // The words, as large as fit between the dove and the reference.
  const areaTop = top + mark + 14 * s, areaBottom = refY - 14 * s - 16 * s, room = areaBottom - areaTop, measure = width - 52 * s;
  const leading = plain ? 1.75 : 1.42;
  let size = (card.shape === "story" ? 21 : 18) * s * (plain && card.lang !== "zh" ? 1.1 : 1), lines = [];
  context.textAlign = "center"; context.direction = card.rtl ? "rtl" : "ltr";
  for (; size > 6 * s; size *= 0.95) {
    context.font = size + "px " + face;
    lines = wrap(context, card.text, measure);
    if (lines.length * size * leading <= room) break;
  }
  context.fillStyle = c.ink;
  const block = lines.length * size * leading;
  let y = areaTop + (room - block) / 2 + size * (leading + 0.7) / 2;
  for (const line of lines) { context.fillText(line, cx, y); y += size * leading; }
}


// ---- The artwork card ------------------------------------------------------
// The verse over the reader's own painting or photograph, in the manner of a
// quiet quotation plate: a calligraphic italic, large and ranged left, the
// reference small and upright beneath it, and no panel behind the words.
// Cormorant Garamond (tools/subset_fonts.py) is registered here and not in the
// stylesheet, so nothing of it is fetched until a card is drawn on artwork.
const CALLI = '"Cormorant Garamond", "Literata", Georgia, serif';
const SLICES = [
  ["cyrillic", "U+0301,U+0400-052F,U+1C80-1C8A,U+20B4,U+2DE0-2DFF,U+A640-A69F,U+FE2E-FE2F,U+2116"],
  ["latin-ext", "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"],
  ["latin", "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"]
];
let calli = false;
function needCalli() {
  if (calli || !window.FontFace || !document.fonts || !document.fonts.add) return;
  calli = true;
  for (const style of ["normal", "italic"]) {
    for (const [name, range] of SLICES) {
      document.fonts.add(new FontFace("Cormorant Garamond", "url(fonts/cormorant-" + (style === "italic" ? "italic-" : "") + name + '.woff2) format("woff2")',
        { style: style, weight: "300 700", unicodeRange: range, display: "swap" }));
    }
  }
}

const LIGHT = [247, 241, 228], DARK = [27, 22, 17];
const rgba = (c, a) => "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")";
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const LINEAR = Array.from({ length: 256 }, (_, i) => Math.pow(i / 255, 2.2));

// Where the picture lies on the card: it always covers it, `zoom` enlarges it,
// and fx, fy (0 to 1) say which part shows.
export function artFrame(width, height, iw, ih, look) {
  const k = Math.max(width / iw, height / ih) * clamp(look.zoom || 1, 1, 4), w = iw * k, h = ih * k;
  return { x: (width - w) * clamp(look.fx, 0, 1), y: (height - h) * clamp(look.fy, 0, 1), w: w, h: h };
}

// The marks a verse is quoted in. A verse that already carries quotation
// marks is left as it is.
function quoted(text, lang) {
  if (/["“”„«»]/.test(text)) return text;
  const marks = lang === "de" ? "„“" : lang === "pl" ? "„”" : lang === "ru" ? "«»" : "“”";
  return marks[0] + text + marks[1];
}

// The picture is read from a small copy of the card, twice as fine as a grid
// of cells some 17 px of the full card across. Each cell is given the least
// veil that makes words readable on it, for light ink and for dark:
//  - contrast: 4 to 1 between the ink and what is left of the picture, taken
//    halfway between the cell's mean and its brightest (or darkest) point.
//    Black over a picture scales its values; white lifts them;
//  - quiet: where the picture is busy at the scale of the letters (pen lines,
//    hatching, foliage), enough veil to calm it.
const CELLS = 64;
function readPicture(canvas, width, height) {
  const w = CELLS, h = Math.round(CELLS * height / width), fine = document.createElement("canvas");
  fine.width = w * 2; fine.height = h * 2;
  const reader = fine.getContext("2d", { willReadFrequently: true });
  reader.drawImage(canvas, 0, 0, fine.width, fine.height);
  const data = reader.getImageData(0, 0, fine.width, fine.height).data;
  const pale = new Float32Array(w * h), ink = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0, values = 0, squares = 0, low = 1, high = 0, n = 0;
      for (let fy = Math.max(0, y * 2 - 1); fy < Math.min(h * 2, y * 2 + 3); fy++) {
        for (let fx = Math.max(0, x * 2 - 1); fx < Math.min(w * 2, x * 2 + 3); fx++) {
          const i = (fy * w * 2 + fx) * 4, l = 0.2126 * LINEAR[data[i]] + 0.7152 * LINEAR[data[i + 1]] + 0.0722 * LINEAR[data[i + 2]], v = Math.pow(l, 1 / 2.2);
          sum += l; values += v; squares += v * v; n++;
          if (l < low) low = l; if (l > high) high = l;
        }
      }
      const mean = sum / n, quiet = clamp((Math.sqrt(Math.max(0, squares / n - (values / n) * (values / n))) - 0.05) * 2.6, 0, 0.55);
      const bright = (mean + high) / 2, deep = Math.pow((mean + low) / 2, 1 / 2.2);
      pale[y * w + x] = Math.max(quiet, bright <= 0.17 ? 0 : Math.min(0.74, 1 - Math.pow(0.17 / bright, 1 / 2.2)));
      ink[y * w + x] = Math.max(quiet, deep >= 0.5 ? 0 : Math.min(0.78, (0.5 - deep) / (1 - deep)));
    }
  }
  return { w: w, h: h, light: pale, dark: ink, cell: w / width };
}
const cellsOf = (field, r) => [clamp(Math.floor(r[0]), 0, field.w - 1), clamp(Math.floor(r[1]), 0, field.h - 1), clamp(Math.ceil(r[2]), 1, field.w), clamp(Math.ceil(r[3]), 1, field.h)];
// The veil a band of the card (in cells) would need on average, in either ink.
function judgeBand(field, rect) {
  const [x0, y0, x1, y1] = cellsOf(field, rect);
  let pale = 0, ink = 0, n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { pale += field.light[y * field.w + x]; ink += field.dark[y * field.w + x]; n++; }
  return { pale: pale / (n || 1), ink: ink / (n || 1) };
}
// The veil itself: what each cell under the words needs, spread to its
// neighbours and blurred, so it deepens only where the picture fights the
// words and has no edge anywhere. Returned as a small canvas to draw enlarged.
function veilCanvas(field, rects, tone, colour) {
  const w = field.w, h = field.h, needs = field[tone];
  let map = new Float32Array(w * h), most = 0;
  for (const r of rects) {
    // Wider than the words by the reach of the blur, so it is whole at their edges.
    const [x0, y0, x1, y1] = cellsOf(field, [r[0] - 2.5, r[1] - 2, r[2] + 2.5, r[3] + 2]);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const need = needs[y * w + x]; map[y * w + x] = need; if (need > most) most = need; }
  }
  if (most < 0.02) return null;
  const pass = (source, radius, pick) => {
    const across = new Float32Array(w * h), out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let value = 0, count = 0;
      for (let k = -radius; k <= radius; k++) { const at = x + k; if (at < 0 || at >= w) continue; const v = source[y * w + at]; value = pick ? Math.max(value, v) : value + v; count++; }
      across[y * w + x] = pick ? value : value / count;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let value = 0, count = 0;
      for (let k = -radius; k <= radius; k++) { const at = y + k; if (at < 0 || at >= h) continue; const v = across[at * w + x]; value = pick ? Math.max(value, v) : value + v; count++; }
      out[y * w + x] = pick ? value : value / count;
    }
    return out;
  };
  map = pass(map, 1, true);
  for (let i = 0; i < 3; i++) map = pass(map, 2, false);
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const context = canvas.getContext("2d"), image = context.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    image.data[i * 4] = colour[0]; image.data[i * 4 + 1] = colour[1]; image.data[i * 4 + 2] = colour[2];
    image.data[i * 4 + 3] = Math.round(Math.min(0.8, map[i] * 1.1) * 255);
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

// The words set for a card of this size: as large as suits their length, and
// smaller until they fit. Short verses keep to half the card; a long passage
// may take all of it.
function setArtType(context, card, width, height) {
  const plain = isPlain(card.lang), u = width / 1080, story = card.shape === "story";
  const script = SCRIPT_FONT[card.lang] ? SCRIPT_FONT[card.lang] + ", " + SERIF : SERIF;
  const text = plain ? card.text : quoted(card.text, card.lang), n = card.text.length;
  const mx = Math.round(width * 0.085), measure = width - 2 * mx;
  const padTop = story ? height * 0.13 : width * 0.095, padBottom = story ? height * 0.14 : width * 0.105;
  const room = height - padTop - padBottom, soft = Math.min(room, height * 0.5);
  const scale = plain ? (card.lang === "zh" ? 0.7 : card.lang === "ur" ? 0.66 : 0.78) : 1;
  const leading = plain ? (card.lang === "ur" ? 2.1 : card.lang === "zh" ? 1.6 : 1.7) : 1.22, ascent = plain ? 1 : 0.74;
  const font = (size) => plain ? size + "px " + script : "italic 500 " + size + "px " + CALLI;
  let size = (n <= 70 ? 80 : n <= 130 ? 70 : n <= 220 ? 60 : n <= 360 ? 52 : 46) * u * (story ? 1.06 : 1) * scale;
  const floor = 42 * u * scale;
  let lines, refSize, gap, block;
  for (;;) {
    context.font = font(size);
    lines = wrap(context, text, measure);
    refSize = clamp(size * 0.46, 25 * u, 37 * u) * (plain ? 0.92 : 1);
    gap = size * (card.lang === "ur" ? 0.95 : plain ? 0.5 : 0.42);
    block = size * ascent + (lines.length - 1) * size * leading + gap + refSize * 1.25;
    if (block <= soft || (size <= floor && block <= room) || size <= 11 * u) break;
    size *= 0.96;
  }
  return { plain: plain, script: script, u: u, mx: mx, measure: measure, padTop: padTop, padBottom: padBottom, size: size, font: font(size),
    lines: lines, leading: leading, ascent: ascent, refSize: refSize, gap: gap, block: block };
}

function paintArt(canvas, card) {
  const [width, height] = SHAPES[card.shape] || SHAPES.portrait;
  const image = card.art.image, look = card.art.look;
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext("2d");
  context.fillStyle = "#14110e"; context.fillRect(0, 0, width, height);
  const frame = artFrame(width, height, image.naturalWidth || image.width, image.naturalHeight || image.height, look);
  context.imageSmoothingQuality = "high";
  context.drawImage(image, frame.x, frame.y, frame.w, frame.h);

  const type = setArtType(context, card, width, height), mx = type.mx, u = type.u, rtl = !!card.rtl;
  const tops = { top: type.padTop, middle: (height - type.block) / 2, bottom: height - type.padBottom - type.block };

  // Read the picture, then choose where the words go and in which ink, unless
  // the reader has. While the picture is being moved the choice is held still.
  const field = readPicture(canvas, width, height), cell = field.cell;
  const judge = (place, tone) => {
    const band = judgeBand(field, [mx * cell, tops[place] * cell, (width - mx) * cell, (tops[place] + type.block) * cell]);
    const chosen = tone !== "auto" ? tone : (band.pale > 0.3 && band.ink < band.pale * 0.6 ? "dark" : "light");
    const veil = chosen === "dark" ? band.ink : band.pale;
    return { place: place, tone: chosen, veil: veil, cost: veil + (chosen === "dark" ? 0.03 : 0) };
  };
  let plan;
  const held = card.hold && canvas.artPlan;
  if (held) plan = judge(look.place === "auto" ? held.place : look.place, look.tone === "auto" ? held.tone : look.tone);
  else if (look.place !== "auto") plan = judge(look.place, look.tone);
  else {
    // The lower third is the plate's home; the words move only for a clearly calmer place.
    const lean = { bottom: 0, middle: 0.08, top: 0.1 };
    plan = ["bottom", "middle", "top"].map((place) => judge(place, look.tone)).reduce((best, next) => next.cost + lean[next.place] < best.cost + lean[best.place] ? next : best);
  }
  canvas.artPlan = plan;
  const dark = plan.tone === "dark", y0 = tops[plan.place], y1 = y0 + type.block, ink = dark ? DARK : LIGHT, under = dark ? [250, 245, 234] : [14, 11, 8];

  // Where each line falls, and how it is spaced. Latin and Cyrillic are
  // justified, word by word, when a line is nearly full.
  context.textBaseline = "alphabetic"; context.font = type.font;
  context.direction = rtl ? "rtl" : "ltr"; context.textAlign = rtl ? "right" : "left";
  const space = context.measureText(" ").width;
  let y = y0 + type.size * type.ascent;
  const rows = type.lines.map((line, index) => {
    const row = { line: line, y: y, wide: context.measureText(line).width, words: null };
    if (!type.plain && !rtl && index < type.lines.length - 1) {
      const words = line.split(" "), widths = words.map((word) => context.measureText(word).width);
      const natural = widths.reduce((a, b) => a + b, 0) + space * (words.length - 1), extra = (type.measure - natural) / Math.max(1, words.length - 1);
      if (words.length > 1 && natural >= type.measure * 0.8 && extra <= type.size * 0.38) {
        let x = mx;
        row.words = words.map((word, at) => { const here = x; x += widths[at] + space + extra; return [word, here]; });
        row.wide = type.measure;
      }
    }
    y += type.size * type.leading;
    return row;
  });
  const refY = y - type.size * type.leading + type.gap + type.refSize;
  const tall = 34 * u, d = tall / 100, wide = 75.7 * d, inset = card.shape === "story" ? height * 0.075 : mx * 0.8;
  const doveX = rtl ? mx : width - mx - wide, doveY = plan.place === "bottom" ? refY - tall + 2 * u : height - inset - tall;

  // The veil: under the lines and the reference, and only as deep
  // as the picture there needs. Never a box.
  const side = (row) => rtl ? [width - mx - row.wide, width - mx] : [mx, mx + row.wide];
  const rects = rows.map((row) => [side(row)[0] - type.size * 0.2, row.y - type.size * (type.plain ? 1.05 : 0.8), side(row)[1] + type.size * 0.2, row.y + type.size * (type.plain ? 0.5 : 0.3)]);
  rects.push(rtl ? [width - mx - type.measure * 0.5, refY - type.refSize, width - mx, refY + type.refSize * 0.4] : [mx, refY - type.refSize, mx + type.measure * 0.5, refY + type.refSize * 0.4]);
  const veil = veilCanvas(field, rects.map((r) => r.map((value) => value * cell)), plan.tone, under);
  if (veil) { context.imageSmoothingEnabled = true; context.drawImage(veil, 0, 0, width, height); }

  // The words, with a soft shadow of the veil's colour to hold their edges.
  context.fillStyle = rgba(ink, 1);
  context.shadowColor = rgba(under, dark ? 0.5 : clamp(0.44 + plan.veil * 0.5, 0, 0.7));
  context.shadowBlur = type.size * 0.2; context.shadowOffsetY = dark ? 0 : type.size * 0.025;
  for (const row of rows) {
    if (row.words) for (const [word, x] of row.words) context.fillText(word, x, row.y);
    else context.fillText(row.line, rtl ? width - mx : mx, row.y);
  }

  // The reference, small and upright, and the translation's initials beside it.
  context.shadowBlur = type.refSize * 0.3;
  context.globalAlpha = 0.94;
  context.font = type.plain ? type.refSize + "px " + type.script : "500 " + type.refSize + "px " + CALLI;
  context.fillText(card.reference, rtl ? width - mx : mx, refY);
  const refWidth = context.measureText(card.reference).width, tiny = type.refSize * 0.54;
  context.font = "600 " + tiny + "px " + CALLI;
  context.direction = "ltr";
  if ("letterSpacing" in context) context.letterSpacing = tiny * 0.18 + "px";
  const abbrev = String(card.abbrev || "").toUpperCase(), between = type.refSize * 0.62;
  if (abbrev && refWidth + between + context.measureText(abbrev).width <= type.measure * 0.8) {
    context.globalAlpha = 0.68;
    context.fillText(abbrev, rtl ? width - mx - refWidth - between : mx + refWidth + between, refY);
  }
  if ("letterSpacing" in context) context.letterSpacing = "0px";

  // The dove, small, in the corner away from the reference, in whichever ink
  // shows on the picture there.
  const perch = judgeBand(field, [(doveX - wide * 0.5) * cell, (doveY - tall * 0.3) * cell, (doveX + wide * 1.5) * cell, (doveY + tall * 1.3) * cell]);
  const doveDark = perch.pale > perch.ink + 0.12;
  context.fillStyle = rgba(doveDark ? DARK : LIGHT, 1); context.shadowColor = rgba(doveDark ? [250, 245, 234] : [14, 11, 8], 0.45);
  context.globalAlpha = 0.62; context.shadowBlur = tall * 0.3; context.shadowOffsetY = 0;
  context.save(); context.translate(doveX, doveY); context.scale(d, d);
  context.fill(new Path2D(DOVE)); context.restore();
  context.globalAlpha = 1; context.shadowColor = "transparent"; context.shadowBlur = 0;
}

// Draw at once, with whatever faces are there. For a picture being moved.
export function paintCard(canvas, card) { paint(canvas, card); }

export function drawCard(canvas, card) {
  const art = card.paper === "art" && card.art;
  if (art) needCalli();
  paint(canvas, card);
  // Draw once with what is there, and again when the faces have arrived.
  if (document.fonts && document.fonts.load) {
    const face = SCRIPT_FONT[card.lang] || SERIF;
    const wanted = art && !isPlain(card.lang)
      ? [document.fonts.load("italic 500 40px " + CALLI, card.text + "“”„«»"), document.fonts.load("500 40px " + CALLI, card.reference), document.fonts.load("600 20px " + CALLI, card.abbrev || "")]
      : [document.fonts.load("40px " + face, card.text), document.fonts.load("italic 40px " + SERIF, card.reference), document.fonts.load("500 20px " + MONO, card.name)];
    if (art && isPlain(card.lang)) wanted.push(document.fonts.load("40px " + face, card.reference), document.fonts.load("600 20px " + CALLI, card.abbrev || ""));
    Promise.allSettled(wanted).then(() => { if (canvas.isConnected) { paint(canvas, card); canvas.dataset.ready = "1"; } });
  }
}

export function cardBlob(canvas) {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("no image")), "image/png"));
}
