// The share card: the verse on Vellum or Ink, or over the reader's own artwork,
// drawn on a canvas so it can be shared or saved as an image. The two papers
// follow the design's 264 × 352 card; the artwork card is set further down.
import { PAPER, SCRIPT_FONT, isPlain, DOVE, DOVE_TALL, DOVE_MID } from "./core.js";
import { LOOK } from "./art.js";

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
    // A run too long for any line (Chinese with a stray space in it) breaks
    // between its characters.
    while (context.measureText(line).width > width && Array.from(line).length > 1) {
      const chars = Array.from(line);
      let cut = chars.length - 1;
      while (cut > 1 && context.measureText(chars.slice(0, cut).join("")).width > width) cut--;
      lines.push(chars.slice(0, cut).join(""));
      line = chars.slice(cut).join("");
    }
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
// quiet quotation plate: by default a calligraphic italic, large and ranged
// left, the reference small and upright beneath it, and no panel behind the
// words. Everything about it can be changed in the card editor (sheets.js),
// which keeps its choices in the picture's "look" (art.js); a look left alone
// draws the automatic card.
//
// The faces a verse may be set in. `scale` and `leading` bring each to the
// same colour on the card as the Cormorant italic the sizes were chosen for;
// `ref` is the upright the reference is set in. Cormorant and Pinyon are
// registered here and not in the stylesheet, so nothing of them is fetched
// until a card is drawn in them.
const COR = '"Cormorant Garamond", "Literata", Georgia, serif';
export const FACES = [
  { id: "cormorant-italic", name: "Cormorant", kind: "Italic", style: "italic 500", family: COR, scale: 1, leading: 1.22, ref: "500", refFamily: COR, need: "cormorant" },
  { id: "cormorant", name: "Cormorant", kind: "Roman", style: "500", family: COR, scale: 0.98, leading: 1.22, ref: "500", refFamily: COR, need: "cormorant" },
  { id: "literata-italic", name: "Literata", kind: "Italic", style: "italic 400", family: SERIF, scale: 0.8, leading: 1.36, ref: "400", refFamily: SERIF },
  { id: "literata", name: "Literata", kind: "Roman", style: "400", family: SERIF, scale: 0.78, leading: 1.38, ref: "400", refFamily: SERIF },
  { id: "newsreader", name: "Newsreader", kind: "Roman", style: "400", family: '"Newsreader", "Literata", Georgia, serif', scale: 0.84, leading: 1.3, ref: "400", refFamily: '"Newsreader", "Literata", Georgia, serif' },
  { id: "inter", name: "Inter", kind: "Sans", style: "500", family: '"Inter", system-ui, sans-serif', scale: 0.7, leading: 1.4, ref: "500", refFamily: '"Inter", system-ui, sans-serif' },
  { id: "pinyon", name: "Pinyon", kind: "Script", style: "400", family: '"Pinyon Script", "Cormorant Garamond", serif', scale: 1.04, leading: 1.26, ref: "500", refFamily: COR, need: "pinyon", sample: '"Pinyon Sample"' }
];
const faceOf = (look) => FACES.find((face) => face.id === look.face) || FACES[0];
const RANGES = {
  cyrillic: "U+0301,U+0400-052F,U+1C80-1C8A,U+20B4,U+2DE0-2DFF,U+A640-A69F,U+FE2E-FE2F,U+2116",
  "latin-ext": "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF",
  latin: "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"
};
// family, style, weights, file stem, slices
const FONT_FILES = {
  cormorant: [["Cormorant Garamond", "normal", "300 700", "cormorant", ["cyrillic", "latin-ext", "latin"]], ["Cormorant Garamond", "italic", "300 700", "cormorant-italic", ["cyrillic", "latin-ext", "latin"]]],
  pinyon: [["Pinyon Script", "normal", "400", "pinyon", ["latin-ext", "latin"]]],
  // Only the letters "Ag", for the editor's typeface picker.
  samples: [["Pinyon Sample", "normal", "400", "pinyon", ["sample"]]]
};
const registered = {};
export function needFont(key) {
  if (registered[key] || !FONT_FILES[key] || !window.FontFace || !document.fonts || !document.fonts.add) return;
  registered[key] = true;
  for (const [family, style, weight, stem, slices] of FONT_FILES[key]) {
    for (const name of slices) {
      const about = { style: style, weight: weight, display: "swap" };
      if (RANGES[name]) about.unicodeRange = RANGES[name];
      document.fonts.add(new FontFace(family, "url(fonts/" + stem + "-" + name + '.woff2) format("woff2")', about));
    }
  }
}

const LIGHT = [247, 241, 228], DARK = [27, 22, 17];
const rgba = (c, a) => "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")";
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const LINEAR = Array.from({ length: 256 }, (_, i) => Math.pow(i / 255, 2.2));
const lumOf = (c) => 0.2126 * LINEAR[c[0]] + 0.7152 * LINEAR[c[1]] + 0.0722 * LINEAR[c[2]];
function rgbOf(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ""));
  return m ? [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)] : null;
}

// Where the picture lies on the card: it always covers it, `zoom` enlarges it,
// and fx, fy (0 to 1) say which part shows.
export function artFrame(width, height, iw, ih, look) {
  const k = Math.max(width / iw, height / ih) * clamp(look.zoom || 1, 1, 4), w = iw * k, h = ih * k;
  return { x: (width - w) * clamp(look.fx, 0, 1), y: (height - h) * clamp(look.fy, 0, 1), w: w, h: h };
}

// ---- The picture's tone
// Brightness, contrast, saturation and a filter, folded into one matrix over
// the picture's sRGB values (rows for red, green and blue; the fourth column
// is added, in 0 to 255). null when nothing is changed. It is worked by hand
// and not with the canvas's own `filter`, which Safari does not have, so the
// card is the same picture everywhere.
const GREY = [0.2126, 0.7152, 0.0722];
const FILTERS = {
  warm: [1.07, 0.02, 0, 5, 0, 1.01, 0, 1, 0, 0.02, 0.86, -5],
  mono: [0.2126, 0.7152, 0.0722, 0, 0.2126, 0.7152, 0.0722, 0, 0.2126, 0.7152, 0.0722, 0],
  sepia: [0.484, 0.654, 0.161, 0, 0.297, 0.733, 0.143, 0, 0.231, 0.454, 0.261, 0],
  faded: [0.8, 0.07, 0.01, 30, 0.03, 0.84, 0.01, 30, 0.03, 0.07, 0.76, 34]
};
function chain(after, before) {
  const out = new Array(12);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      let value = col === 3 ? after[row * 4 + 3] : 0;
      for (let k = 0; k < 3; k++) value += after[row * 4 + k] * before[k * 4 + col];
      out[row * 4 + col] = value;
    }
  }
  return out;
}
export function toneMatrix(look) {
  let m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], changed = false;
  const then = (next) => { m = chain(next, m); changed = true; };
  const b = clamp(+look.bright || 0, -100, 100), c = clamp(+look.contrast || 0, -100, 100), s = clamp(+look.sat || 0, -100, 100);
  if (s) {
    const k = 1 + s / 100, row = (at) => GREY.map((g, i) => g * (1 - k) + (i === at ? k : 0)).concat(0);
    then(row(0).concat(row(1), row(2)));
  }
  if (c) { const k = 1 + c * 0.005, o = 127.5 * (1 - k); then([k, 0, 0, o, 0, k, 0, o, 0, 0, k, o]); }
  if (b) { const k = 1 + b * 0.004; then([k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0]); }
  if (FILTERS[look.filter]) then(FILTERS[look.filter]);
  return changed ? m : null;
}
// The toned picture is kept between drawings, so setting the words does not
// work it again.
const toned = { key: "", canvas: null }, ids = new WeakMap();
let lastId = 0;
function drawPicture(context, image, frame, width, height, matrix) {
  context.imageSmoothingQuality = "high";
  if (!matrix) { context.drawImage(image, frame.x, frame.y, frame.w, frame.h); return; }
  if (!ids.has(image)) ids.set(image, ++lastId);
  const key = [ids.get(image), width, height, frame.x.toFixed(2), frame.y.toFixed(2), frame.w.toFixed(2)].concat(matrix.map((v) => v.toFixed(4))).join(",");
  if (toned.key !== key) {
    const work = toned.canvas || (toned.canvas = document.createElement("canvas"));
    if (work.width !== width || work.height !== height) { work.width = width; work.height = height; }
    const pen = work.getContext("2d", { willReadFrequently: true });
    pen.fillStyle = "#14110e"; pen.fillRect(0, 0, width, height);
    pen.imageSmoothingQuality = "high";
    pen.drawImage(image, frame.x, frame.y, frame.w, frame.h);
    const pixels = pen.getImageData(0, 0, width, height), d = pixels.data;
    const [a, b, c, o, e, f, g, p, i, j, k, q] = matrix;
    for (let at = 0; at < d.length; at += 4) {
      const R = d[at], G = d[at + 1], B = d[at + 2];
      d[at] = a * R + b * G + c * B + o; d[at + 1] = e * R + f * G + g * B + p; d[at + 2] = i * R + j * G + k * B + q;
    }
    pen.putImageData(pixels, 0, 0);
    toned.key = key;
  }
  context.drawImage(toned.canvas, 0, 0);
}
// A soft copy of the card as it stands: halved a few times and drawn back up.
function softened(canvas, width, height, amount) {
  const steps = clamp(Math.round(2 + amount * 3), 2, 5);
  let from = canvas, w = width, h = height;
  const down = [];
  for (let i = 0; i < steps; i++) {
    w = Math.max(2, Math.round(w / 2)); h = Math.max(2, Math.round(h / 2));
    const small = document.createElement("canvas");
    small.width = w; small.height = h;
    const pen = small.getContext("2d");
    pen.imageSmoothingQuality = "high"; pen.drawImage(from, 0, 0, w, h);
    down.push(small); from = small;
  }
  for (let i = down.length - 2; i >= 0; i--) {
    const pen = down[i].getContext("2d");
    pen.imageSmoothingQuality = "high"; pen.drawImage(from, 0, 0, down[i].width, down[i].height);
    from = down[i];
  }
  const out = document.createElement("canvas");
  out.width = width; out.height = height;
  const pen = out.getContext("2d");
  pen.imageSmoothingQuality = "high"; pen.drawImage(from, 0, 0, width, height);
  return out;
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
// `bright` and `deep` keep those two measures of each cell (linear light), for
// the check of what the reader's own choices leave under the words.
const CELLS = 64;
function readPicture(canvas, width, height) {
  const w = CELLS, h = Math.round(CELLS * height / width), fine = document.createElement("canvas");
  fine.width = w * 2; fine.height = h * 2;
  const reader = fine.getContext("2d", { willReadFrequently: true });
  reader.drawImage(canvas, 0, 0, fine.width, fine.height);
  const data = reader.getImageData(0, 0, fine.width, fine.height).data;
  const pale = new Float32Array(w * h), ink = new Float32Array(w * h), brights = new Float32Array(w * h), deeps = new Float32Array(w * h);
  let shade = [0, 0, 0, 0], shine = [0, 0, 0, 0];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0, values = 0, squares = 0, low = 1, high = 0, n = 0, r = 0, g = 0, b = 0;
      for (let fy = Math.max(0, y * 2 - 1); fy < Math.min(h * 2, y * 2 + 3); fy++) {
        for (let fx = Math.max(0, x * 2 - 1); fx < Math.min(w * 2, x * 2 + 3); fx++) {
          const i = (fy * w * 2 + fx) * 4, l = 0.2126 * LINEAR[data[i]] + 0.7152 * LINEAR[data[i + 1]] + 0.0722 * LINEAR[data[i + 2]], v = Math.pow(l, 1 / 2.2);
          sum += l; values += v; squares += v * v; n++;
          r += data[i]; g += data[i + 1]; b += data[i + 2];
          if (l < low) low = l; if (l > high) high = l;
        }
      }
      const mean = sum / n, quiet = clamp((Math.sqrt(Math.max(0, squares / n - (values / n) * (values / n))) - 0.05) * 2.6, 0, 0.55);
      const bright = (mean + high) / 2, deep = Math.pow((mean + low) / 2, 1 / 2.2);
      pale[y * w + x] = Math.max(quiet, bright <= 0.17 ? 0 : Math.min(0.74, 1 - Math.pow(0.17 / bright, 1 / 2.2)));
      ink[y * w + x] = Math.max(quiet, deep >= 0.5 ? 0 : Math.min(0.78, (0.5 - deep) / (1 - deep)));
      brights[y * w + x] = bright; deeps[y * w + x] = (mean + low) / 2;
      // The picture's own shadows and lights: the mean colour of its darker and paler cells.
      const tone = values / n, into = tone < 0.3 ? shade : tone > 0.7 ? shine : null;
      if (into) { into[0] += r / n; into[1] += g / n; into[2] += b / n; into[3]++; }
    }
  }
  const mix = (sum, fallback, k) => sum[3] < 8 ? fallback : [0, 1, 2].map((i) => Math.round(clamp(sum[i] / sum[3] * k + (k > 1 ? 20 : 0), 0, 255)));
  return { w: w, h: h, light: pale, dark: ink, bright: brights, deep: deeps, cell: w / width, shade: mix(shade, [14, 11, 8], 0.5), shine: mix(shine, [250, 245, 234], 1.06) };
}
const cellsOf = (field, r) => [clamp(Math.floor(r[0]), 0, field.w - 1), clamp(Math.floor(r[1]), 0, field.h - 1), clamp(Math.ceil(r[2]), 1, field.w), clamp(Math.ceil(r[3]), 1, field.h)];
// The veil a band of the card (in cells) would need on average, in either ink.
function judgeBand(field, rect) {
  const [x0, y0, x1, y1] = cellsOf(field, rect);
  let pale = 0, ink = 0, n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { pale += field.light[y * field.w + x]; ink += field.dark[y * field.w + x]; n++; }
  return { pale: pale / (n || 1), ink: ink / (n || 1) };
}
// A soft shape over the words: what each cell under them is given (`level`,
// or what the picture there needs when it is null), spread to its neighbours
// and blurred, so it has no edge anywhere. Returned as a small canvas to draw
// enlarged: the "soft glow" veil, and the mask of the blur behind the words.
function glowCanvas(field, rects, tone, colour, level) {
  const w = field.w, h = field.h, needs = field[tone];
  let map = new Float32Array(w * h), most = 0;
  for (const r of rects) {
    // Wider than the words by the reach of the blur, so it is whole at their edges.
    const [x0, y0, x1, y1] = cellsOf(field, [r[0] - 2.5, r[1] - 2, r[2] + 2.5, r[3] + 2]);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const need = level === null ? needs[y * w + x] : level; map[y * w + x] = need; if (need > most) most = need; }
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
  const context = canvas.getContext("2d"), image = context.createImageData(w, h), top = level === null ? 0.8 : 0.96;
  for (let i = 0; i < w * h; i++) {
    image.data[i * 4] = colour[0]; image.data[i * 4 + 1] = colour[1]; image.data[i * 4 + 2] = colour[2];
    image.data[i * 4 + 3] = Math.round(Math.min(top, map[i] * 1.1) * 255);
  }
  context.putImageData(image, 0, 0);
  return canvas;
}
// The contrast the words have with what lies under them now, veil and all:
// the ratio a quarter of the cells under them fall below. The same measure the
// automatic veil aims by, so a card left to itself is never called hard to read.
function contrastUnder(field, rects, inkLum, darkInk) {
  const found = [];
  for (const r of rects) {
    const [x0, y0, x1, y1] = cellsOf(field, r);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const under = darkInk ? field.deep[y * field.w + x] : field.bright[y * field.w + x];
      found.push((Math.max(under, inkLum) + 0.05) / (Math.min(under, inkLum) + 0.05));
    }
  }
  found.sort((a, b) => a - b);
  return found.length ? found[Math.floor(found.length * 0.25)] : 21;
}

// The words set for a card of this size: as large as suits their length, and
// smaller until they fit. Short verses keep to half the card; a long passage
// may take all of it. The reader's `scale` then enlarges or reduces that.
function setArtType(context, card, look, width, height) {
  const plain = isPlain(card.lang), u = width / 1080, story = card.shape === "story", face = faceOf(look);
  const script = SCRIPT_FONT[card.lang] ? SCRIPT_FONT[card.lang] + ", " + SERIF : SERIF;
  const text = plain || look.quotes === false ? card.text : quoted(card.text, card.lang), n = card.text.length;
  const measure = Math.round(width * clamp(+look.measure || LOOK.measure, 0.3, 0.94));
  const padTop = story ? height * 0.13 : width * 0.095, padBottom = story ? height * 0.14 : width * 0.105;
  const room = height - padTop - padBottom, soft = Math.min(room, height * 0.5);
  const scale = plain ? (card.lang === "zh" ? 0.7 : card.lang === "ur" ? 0.66 : 0.78) : face.scale;
  const leading = (plain ? (card.lang === "ur" ? 2.1 : card.lang === "zh" ? 1.6 : 1.7) : face.leading) * (1 + clamp(+look.leading || 0, -0.25, 0.6)), ascent = plain ? 1 : 0.74;
  // Letters that join cannot be spaced apart.
  const track = !("letterSpacing" in context) || (plain && card.lang !== "zh") ? 0 : clamp(+look.tracking || 0, -0.06, 0.3);
  const font = (size) => plain ? size + "px " + script : face.style + " " + size + "px " + face.family;
  const refScale = clamp(+look.refSize || 1, 0.5, 2);
  let size = (n <= 70 ? 80 : n <= 130 ? 70 : n <= 220 ? 60 : n <= 360 ? 52 : 46) * u * (story ? 1.06 : 1) * scale;
  const floor = 42 * u * scale;
  let lines, refSize, gap, block;
  const set = () => {
    context.font = font(size);
    if (track) context.letterSpacing = track * size + "px";
    lines = wrap(context, text, measure);
    refSize = clamp(size * 0.46, 25 * u, 37 * u) * (plain ? 0.92 : 1) * refScale;
    gap = size * (card.lang === "ur" ? 0.95 : plain ? 0.5 : 0.42);
    block = size * ascent + (lines.length - 1) * size * leading + gap + refSize * 1.25;
  };
  for (;;) {
    set();
    if (block <= soft || (size <= floor && block <= room) || size <= 11 * u) break;
    size *= 0.96;
  }
  const auto = size, by = clamp(+look.scale || 1, 0.3, 4);
  if (Math.abs(by - 1) > 0.004) { size = clamp(auto * by, 11 * u, 420 * u); set(); }
  if (track) context.letterSpacing = "0px";
  return { plain: plain, script: script, face: face, u: u, measure: measure, padTop: padTop, padBottom: padBottom, size: size, auto: auto, font: font(size), track: track * size,
    lines: lines, leading: leading, ascent: ascent, refSize: refSize, gap: gap, block: block };
}

function paintArt(canvas, card) {
  const [width, height] = SHAPES[card.shape] || SHAPES.portrait;
  const image = card.art.image, look = Object.assign({}, LOOK, card.art.look);
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext("2d");
  context.fillStyle = "#14110e"; context.fillRect(0, 0, width, height);
  const frame = artFrame(width, height, image.naturalWidth || image.width, image.naturalHeight || image.height, look);
  drawPicture(context, image, frame, width, height, toneMatrix(look));

  const type = setArtType(context, card, look, width, height), u = type.u, rtl = !!card.rtl, measure = type.measure;
  const free = look.place === "free";
  // The words' box: as wide as the measure, centred unless the reader has moved it.
  const x0 = clamp(Math.round(width * (free ? clamp(+look.x, 0, 1) : 0.5) - measure / 2), 0, width - measure), x1 = x0 + measure, mid = x0 + measure / 2;
  const edge = Math.round(height * 0.02), lowest = Math.max(edge, height - edge - type.block);
  const tops = { top: Math.min(type.padTop, lowest), middle: (height - type.block) / 2, bottom: Math.max(edge, height - type.padBottom - type.block),
    free: clamp(height * clamp(+look.y, 0, 1) - type.block / 2, Math.min(edge, lowest), lowest) };

  // Read the picture, then choose where the words go and in which ink, unless
  // the reader has. While the picture is being moved the choice is held still.
  let field = readPicture(canvas, width, height);
  const cell = field.cell, own = rgbOf(look.colour);
  const wanted = own ? (lumOf(own) > 0.2 ? "light" : "dark") : look.tone;
  const judge = (place, tone) => {
    const band = judgeBand(field, [x0 * cell, tops[place] * cell, x1 * cell, (tops[place] + type.block) * cell]);
    const chosen = tone !== "auto" ? tone : (band.pale > 0.3 && band.ink < band.pale * 0.6 ? "dark" : "light");
    const veil = chosen === "dark" ? band.ink : band.pale;
    return { place: place, tone: chosen, veil: veil, cost: veil + (chosen === "dark" ? 0.03 : 0) };
  };
  let plan;
  const held = card.hold && canvas.artPlan;
  if (held) plan = judge(look.place === "auto" ? held.place : look.place, wanted === "auto" ? held.tone : wanted);
  else if (look.place !== "auto") plan = judge(look.place, wanted);
  else {
    // The lower third is the plate's home; the words move only for a clearly calmer place.
    const lean = { bottom: 0, middle: 0.08, top: 0.1 };
    plan = ["bottom", "middle", "top"].map((place) => judge(place, wanted)).reduce((best, next) => next.cost + lean[next.place] < best.cost + lean[best.place] ? next : best);
  }
  canvas.artPlan = plan;
  const dark = plan.tone === "dark", y0 = tops[plan.place], ink = own || (dark ? DARK : LIGHT);
  const under = look.veilColour === "dark" ? [14, 11, 8] : look.veilColour === "light" ? [250, 245, 234]
    : look.veilColour === "match" ? (dark ? field.shine : field.shade) : dark ? [250, 245, 234] : [14, 11, 8];

  // Where each line falls, and how it is spaced. A justified line is spaced
  // word by word, and only when it is nearly full; the last never is.
  const start = rtl ? "right" : "left";
  const align = look.align === "left" || look.align === "right" || look.align === "center" || look.align === "justify" ? look.align : rtl ? "right" : type.plain ? "left" : "justify";
  const side = align === "justify" ? start : align;
  context.textBaseline = "alphabetic"; context.font = type.font;
  context.direction = rtl ? "rtl" : "ltr";
  if (type.track) context.letterSpacing = type.track + "px";
  const space = context.measureText(" ").width;
  // A line's width without the spacing that follows its last letter.
  const wide = (text) => Math.max(0, context.measureText(text).width - type.track);
  const span = (w) => side === "left" ? [x0, x0 + w] : side === "right" ? [x1 - w, x1] : [mid - w / 2, mid + w / 2];
  let y = y0 + type.size * type.ascent;
  const rows = type.lines.map((line, index) => {
    const row = { line: line, y: y, wide: wide(line), words: null };
    if (align === "justify" && index < type.lines.length - 1 && /\s/.test(line)) {
      const words = line.split(" "), widths = words.map(wide);
      const natural = widths.reduce((a, b) => a + b, 0) + (space + type.track) * (words.length - 1), extra = (measure - natural) / Math.max(1, words.length - 1);
      if (words.length > 1 && natural >= measure * 0.8 && extra <= type.size * 0.38 && extra > -type.size * 0.05) {
        let x = rtl ? x1 : x0;
        row.words = words.map((word, at) => { const here = x; x += (widths[at] + space + type.track + extra) * (rtl ? -1 : 1); return [word, here]; });
        row.wide = measure;
      }
    }
    row.span = span(row.wide);
    y += type.size * type.leading;
    return row;
  });
  const refY = y - type.size * type.leading + type.gap + type.refSize;

  // The reference, small and upright, and the translation's initials beside it.
  if (type.track) context.letterSpacing = "0px";
  const refFont = type.plain ? type.refSize + "px " + type.script : type.face.ref + " " + type.refSize + "px " + type.face.refFamily;
  const tiny = type.refSize * 0.54, tinyFont = "600 " + tiny + "px " + (type.face.id === "inter" ? type.face.family : COR), between = type.refSize * 0.62;
  context.font = refFont;
  const refWidth = context.measureText(card.reference).width;
  let abbrev = look.abbrev === false ? "" : String(card.abbrev || "").toUpperCase(), abbrevWidth = 0;
  if (abbrev) {
    context.font = tinyFont; context.direction = "ltr";
    if ("letterSpacing" in context) context.letterSpacing = tiny * 0.18 + "px";
    abbrevWidth = context.measureText(abbrev).width;
    if ("letterSpacing" in context) context.letterSpacing = "0px";
    if (refWidth + between + abbrevWidth > measure * 0.8) { abbrev = ""; abbrevWidth = 0; }
  }
  const foot = span(refWidth + (abbrev ? between + abbrevWidth : 0));

  // The dove, small, away from the reference: at the far end of its line when
  // the words sit low, in the far corner otherwise, and under centred words.
  const tall = 34 * u, d = tall / 100, doveWide = 75.7 * d, inset = card.shape === "story" ? height * 0.075 : width * 0.068;
  let doveX, doveY;
  if (side === "center") {
    doveX = width / 2 - doveWide / 2;
    doveY = refY + tall * 1.5 < height - inset - tall ? height - inset - tall : y0 - tall * 2.2 > inset ? inset : -1;
  } else {
    doveX = side === "right" ? x0 : x1 - doveWide;
    doveY = refY > height * 0.72 && refY < height - edge && measure - (foot[1] - foot[0]) > doveWide * 3 ? refY - tall + 2 * u : height - inset - tall;
  }
  const showDove = look.dove !== false && doveY >= 0;

  // What lies behind the words: under the lines and the reference.
  const rects = rows.map((row) => [row.span[0] - type.size * 0.2, row.y - type.size * (type.plain ? 1.05 : 0.8), row.span[1] + type.size * 0.2, row.y + type.size * (type.plain ? 0.5 : 0.3)]);
  rects.push(side === "left" ? [x0, refY - type.refSize, x0 + Math.max(measure * 0.5, foot[1] - foot[0]), refY + type.refSize * 0.4]
    : side === "right" ? [x1 - Math.max(measure * 0.5, foot[1] - foot[0]), refY - type.refSize, x1, refY + type.refSize * 0.4]
    : [foot[0] - type.refSize, refY - type.refSize, foot[1] + type.refSize, refY + type.refSize * 0.4]);
  const cells = rects.map((r) => r.map((value) => value * cell));

  // The picture softened behind the words, if the reader asks: a little, and
  // with no edge.
  const blur = clamp(+look.blur || 0, 0, 100) / 100;
  if (blur > 0) {
    const mask = glowCanvas(field, cells, "light", [0, 0, 0], 0.5 + blur * 0.4);
    if (mask) {
      const soft = softened(canvas, width, height, blur), pen = soft.getContext("2d");
      pen.globalCompositeOperation = "destination-in"; pen.imageSmoothingEnabled = true;
      pen.drawImage(mask, 0, 0, width, height);
      context.drawImage(soft, 0, 0);
      field = readPicture(canvas, width, height);
    }
  }

  // The veil: by itself only as deep as the picture under the words needs,
  // and never a box. The reader may set its depth, and give it another shape.
  const manual = +look.veil >= 0 ? clamp(+look.veil, 0, 100) / 100 : -1, shape = look.veilShape;
  let depth;
  context.imageSmoothingEnabled = true;
  if (shape === "band" || shape === "vignette" || shape === "whole") {
    depth = manual >= 0 ? manual * 0.94 : shape === "band" ? clamp(plan.veil * 1.15 + 0.06, 0, 0.78) : shape === "vignette" ? clamp(plan.veil * 1.3 + 0.15, 0.25, 0.86) : clamp(plan.veil * 1.05, 0, 0.72);
    if (depth > 0.01) {
      const ease = (t) => t * t * (3 - 2 * t);
      if (shape === "whole") { context.fillStyle = rgba(under, depth); context.fillRect(0, 0, width, height); }
      else if (shape === "band") {
        // Full where the words are, fading away over a line or two above and below.
        const fade = Math.max(type.size * 2.8, height * 0.1), top = y0 - fade * 0.85, bottom = y0 + type.block + fade * 0.85, all = bottom - top;
        const wash = context.createLinearGradient(0, top, 0, bottom);
        for (let i = 0; i <= 8; i++) { wash.addColorStop(fade / all * i / 8, rgba(under, depth * ease(i / 8))); wash.addColorStop(1 - fade / all * i / 8, rgba(under, depth * ease(i / 8))); }
        context.fillStyle = wash; context.fillRect(0, top, width, all);
      } else {
        // Clear away from the words, deepening to the card's corners and under them.
        const reach = Math.hypot(width, height) / 2, wash = context.createRadialGradient(0, 0, reach * 0.12, 0, 0, reach * 0.92);
        for (let i = 0; i <= 8; i++) wash.addColorStop(i / 8, rgba(under, depth * ease(i / 8)));
        const cx = width / 2 + (width / 2 - mid) * 0.45, cy = height / 2 + (height / 2 - (y0 + type.block / 2)) * 0.45;
        context.save(); context.translate(cx, cy); context.scale(width / Math.hypot(width, height) * 1.42, height / Math.hypot(width, height) * 1.42);
        context.fillStyle = wash; context.fillRect(-reach * 3, -reach * 3, reach * 6, reach * 6); context.restore();
      }
    }
  } else {
    depth = manual >= 0 ? manual : plan.veil;
    const veil = glowCanvas(field, cells, plan.tone, under, manual >= 0 ? manual * 0.9 : null);
    if (veil) context.drawImage(veil, 0, 0, width, height);
  }

  // The words, with a soft shadow of the veil's colour to hold their edges.
  const autoShade = dark ? 0.5 : clamp(0.44 + plan.veil * 0.5, 0, 0.7);
  const shade = +look.shadow >= 0 ? clamp(+look.shadow, 0, 100) / 100 : autoShade, softness = clamp(+look.shadowSoft >= 0 ? +look.shadowSoft : 36, 0, 100) / 100;
  // What is under the words now, for the editor's quiet warning.
  let contrast = 21;
  if (!card.hold) {
    const now = readPicture(canvas, width, height);
    contrast = contrastUnder(now, cells, lumOf(ink), lumOf(ink) < 0.2) * (1 + 0.3 * shade * (0.4 + 0.6 * softness));
  }
  const fall = type.size * (dark ? Math.max(0, 0.03 * (1 - softness) - 0.0192) : 0.039 * (1 - softness));
  const cast = (strength, size, draw) => {
    context.shadowColor = rgba(under, clamp(strength, 0, 1)); context.shadowBlur = size * (0.02 + softness * 0.5); context.shadowOffsetY = fall;
    draw();
    // A second pass deepens a strong shadow past what one can cast.
    if (strength > 0.5 && +look.shadow >= 0) { context.shadowColor = rgba(under, (strength - 0.5) * 2); draw(); }
  };
  context.fillStyle = rgba(ink, 1);
  context.font = type.font; context.direction = rtl ? "rtl" : "ltr";
  if (type.track) context.letterSpacing = type.track + "px";
  cast(shade, type.size, () => {
    for (const row of rows) {
      context.textAlign = row.words ? start : side;
      // Centred and ranged right, a line is moved by the spacing after its last letter.
      const nudge = rtl ? 0 : side === "center" ? type.track / 2 : side === "right" ? type.track : 0;
      if (row.words) for (const [word, x] of row.words) context.fillText(word, x, row.y);
      else context.fillText(row.line, (side === "left" ? x0 : side === "right" ? x1 : mid) + nudge, row.y);
    }
  });
  if (type.track) context.letterSpacing = "0px";

  context.globalAlpha = 0.94;
  context.font = refFont; context.textAlign = "left";
  const refX = rtl ? foot[1] - refWidth : foot[0];
  cast(shade, type.refSize * 1.5, () => {
    context.direction = rtl ? "rtl" : "ltr";
    context.fillText(card.reference, refX, refY);
  });
  if (abbrev) {
    context.font = tinyFont; context.direction = "ltr"; context.globalAlpha = 0.68;
    if ("letterSpacing" in context) context.letterSpacing = tiny * 0.18 + "px";
    cast(shade, type.refSize * 1.5, () => context.fillText(abbrev, rtl ? foot[0] : foot[0] + refWidth + between, refY));
    if ("letterSpacing" in context) context.letterSpacing = "0px";
  }

  // The dove in whichever ink shows on the picture there.
  if (showDove) {
    const perch = judgeBand(field, [(doveX - doveWide * 0.5) * cell, (doveY - tall * 0.3) * cell, (doveX + doveWide * 1.5) * cell, (doveY + tall * 1.3) * cell]);
    const onLine = Math.abs(doveY - (refY - tall + 2 * u)) < 1, doveDark = onLine || shape === "whole" ? dark : perch.pale > perch.ink + 0.12;
    context.fillStyle = rgba(onLine && own ? own : doveDark ? DARK : LIGHT, 1); context.shadowColor = rgba(doveDark ? [250, 245, 234] : [14, 11, 8], 0.45);
    context.globalAlpha = 0.62; context.shadowBlur = tall * 0.3; context.shadowOffsetY = 0;
    context.save(); context.translate(doveX, doveY); context.scale(d, d);
    context.fill(new Path2D(DOVE)); context.restore();
  }
  context.globalAlpha = 1; context.shadowColor = "transparent"; context.shadowBlur = 0; context.shadowOffsetY = 0;

  // What the editor shows of the card: where the words' box lies, the sizes
  // and depths the automatic card chose, and how readable the words are.
  canvas.artInfo = { box: [x0, y0, x1, y0 + type.block], width: width, height: height, size: type.size / u, auto: type.auto / u, align: align, tone: plan.tone, place: plan.place,
    shadow: Math.round(autoShade * 100), veil: Math.round(clamp(depth, 0, 1) * 100), contrast: card.hold ? null : contrast, plain: type.plain, tracks: "letterSpacing" in context && !(type.plain && card.lang !== "zh") };
}

// Draw at once, with whatever faces are there. For a picture being moved.
export function paintCard(canvas, card) { paint(canvas, card); }

// The faces a card is drawn in, as `document.fonts.load` is asked for them.
function facesOf(card) {
  const art = card.paper === "art" && card.art, script = SCRIPT_FONT[card.lang] || SERIF;
  if (!art) return [["40px " + script, card.text], ["italic 40px " + SERIF, card.reference], ["500 20px " + MONO, card.name]];
  const face = faceOf(Object.assign({}, LOOK, art.look));
  needFont("cormorant");
  if (isPlain(card.lang)) return [["40px " + script, card.text + card.reference], ["600 20px " + COR, card.abbrev || ""]];
  if (face.need) needFont(face.need);
  return [[face.style + " 40px " + face.family, card.text + "“”„«»"], [face.ref + " 40px " + face.refFamily, card.reference], ["600 20px " + COR, card.abbrev || ""]];
}
// Draw once with what is there, and again when the faces have arrived.
// `then` is called after that second drawing.
export function drawCard(canvas, card, then) {
  const wanted = facesOf(card);
  paint(canvas, card);
  if (document.fonts && document.fonts.load) {
    Promise.allSettled(wanted.map((face) => document.fonts.load(face[0], face[1]))).then(() => {
      if (!canvas.isConnected) return;
      paint(canvas, card); canvas.dataset.ready = "1";
      if (then) then();
    });
  } else if (then) then();
}

export function cardBlob(canvas) {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("no image")), "image/png"));
}
