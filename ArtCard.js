// The artwork share card: the verse over the reader's own painting or
// photograph, as the website sets it (web/app/share.js), and everything the
// card editor can change about it. By itself: a calligraphic italic, large,
// the reference small and upright beneath it, and no panel behind the words;
// the picture is read where the words will lie, and given only the veil it
// needs there.
//
// No QML objects here, and nothing is drawn: `compose` works out where every
// part of the card goes and how it looks, and ArtCard.qml lays its items by
// that. It is all arithmetic, which test/artcard.test.cjs runs under node.

// The card's sizes, the website's own. Every measure below is in units of a
// card 1080 wide and scaled by `width / 1080`.
var SHAPES = { portrait: [1080, 1440], square: [1080, 1080], story: [1080, 1920] };
// The look is what the editor changes and the card is set by, the same as
// the website keeps (web/app/art.js). Left as it is here, every part of the
// card is chosen automatically.
var LOOK = {
  // The picture: where it is cropped, its tone, and the dove.
  fx: 0.5, fy: 0.5, zoom: 1, bright: 0, contrast: 0, sat: 0, filter: "none", blur: 0, dove: true,
  // The words: face, size (a multiple of the automatic one), measure (a share
  // of the card's width), alignment, spacing, and where they sit. x and y are
  // the centre of their box when `place` is "free".
  face: "cormorant-italic", scale: 1, measure: 0.83, align: "auto", leading: 0, tracking: 0, place: "auto", x: 0.5, y: 0.5,
  abbrev: true, refSize: 1, quotes: true,
  // Their colour ("" follows `tone`), shadow and veil; -1 is automatic.
  tone: "auto", colour: "", shadow: -1, shadowSoft: 36, veil: -1, veilShape: "glow", veilColour: "auto"
};
// The parts of a look that belong to each section of the editor, and the ones
// that make a "style": remembered from the card last made, and given to the
// next picture added.
var PARTS = {
  text: ["face", "scale", "measure", "align", "leading", "tracking", "place", "x", "y", "abbrev", "refSize", "quotes"],
  style: ["tone", "colour", "shadow", "shadowSoft", "veil", "veilShape", "veilColour"],
  picture: ["fx", "fy", "zoom", "bright", "contrast", "sat", "filter", "blur", "dove"]
};
var STYLE = ["face", "align", "leading", "tracking", "abbrev", "refSize", "quotes", "tone", "colour", "shadow", "shadowSoft", "veil", "veilShape", "veilColour", "dove"];
// The places the `w` key walks; "free" is where the words were dragged to.
var PLACES = ["auto", "top", "middle", "bottom"];
var TONES = ["auto", "light", "dark"];
var SHAPE_NAMES = ["portrait", "square", "story"];
var ALIGNS = ["left", "center", "right", "justify"];
var VEILS = ["glow", "band", "vignette", "whole"];
var VEIL_COLOURS = ["auto", "dark", "light", "match"];
var FILTER_NAMES = ["none", "warm", "mono", "sepia", "faded"];
var INKS = [["#ffffff", "White"], ["#f7f1e4", "Warm cream"], ["#e6c98a", "Parchment gold"], ["#1b1611", "Soft black"], ["#8f1d18", "Deep red"]];
// The faces a verse may be set in. `scale` and `leading` bring each to the
// same colour on the card as the Cormorant italic the sizes were chosen for;
// `font` names the file (ArtCard.qml loads them), `ref` the upright the
// reference is set in, and `tiny` the one for the translation's initials.
var FACES = [
  { id: "cormorant-italic", name: "Cormorant", kind: "Italic", font: "cormorant", italic: true, scale: 1, leading: 1.22, ref: "cormorant", tiny: "cormorant" },
  { id: "cormorant", name: "Cormorant", kind: "Roman", font: "cormorant", italic: false, scale: 0.98, leading: 1.22, ref: "cormorant", tiny: "cormorant" },
  { id: "literata-italic", name: "Literata", kind: "Italic", font: "literata", italic: true, scale: 0.8, leading: 1.36, ref: "literata", tiny: "cormorant" },
  { id: "literata", name: "Literata", kind: "Roman", font: "literata", italic: false, scale: 0.78, leading: 1.38, ref: "literata", tiny: "cormorant" },
  { id: "newsreader", name: "Newsreader", kind: "Roman", font: "newsreader", italic: false, scale: 0.84, leading: 1.3, ref: "newsreader", tiny: "cormorant" },
  { id: "inter", name: "Inter", kind: "Sans", font: "inter", italic: false, scale: 0.7, leading: 1.4, ref: "inter", tiny: "inter" },
  { id: "pinyon", name: "Pinyon", kind: "Script", font: "pinyon", italic: false, scale: 1.04, leading: 1.26, ref: "cormorant", tiny: "cormorant" }
];
var GROUND = "#14110e";
var DOVE = "M48.7 71.9L48.2 71.5L45.5 71.7L41.0 73.4L35.8 76.1L32.9 78.0L30.5 80.2L26.6 85.8L23.9 88.2L19.9 89.6L13.8 90.5L11.1 91.5L9.9 92.9L9.9 94.2L10.4 95.1L11.9 96.9L13.2 97.8L17.1 99.5L19.3 99.9L21.9 99.9L24.0 99.5L25.6 98.8L27.4 97.5L30.0 94.5L35.0 85.6L38.2 81.0L41.4 78.1L48.3 73.2L48.8 72.5ZM14.8 28.7L14.0 29.3L13.4 31.2L13.4 33.5L14.0 36.8L16.5 43.7L18.5 47.7L20.1 50.2L23.6 53.7L29.4 58.0L35.1 60.9L36.8 61.2L37.9 61.0L38.6 59.4L37.6 57.8L29.4 53.2L28.5 52.1L28.5 50.9L29.3 50.1L30.1 49.8L36.4 49.8L37.6 49.3L37.6 48.3L30.3 43.4L26.4 39.7L24.2 37.1L20.4 30.8L19.4 29.6L17.7 28.5L16.0 28.3ZM23.2 0.0L21.7 0.3L19.5 2.4L17.7 5.3L16.0 9.8L15.3 13.2L15.3 18.0L16.0 21.1L17.2 24.2L20.3 28.7L22.9 31.2L26.1 33.5L32.9 36.9L42.1 39.8L45.1 41.5L47.1 43.1L50.5 46.8L53.1 51.1L54.2 54.9L54.0 57.8L52.9 60.4L51.0 62.5L49.1 63.8L46.7 65.0L43.1 66.0L16.7 71.7L10.7 73.7L6.6 75.6L3.0 78.1L1.5 79.8L0.0 82.2L0.0 84.0L0.4 84.7L2.2 86.0L4.2 86.8L8.5 87.4L13.3 87.4L17.0 87.0L20.1 86.1L21.9 85.2L22.6 84.3L22.6 83.6L22.2 82.9L20.3 81.1L20.1 79.5L21.4 78.0L23.6 76.6L28.2 74.7L33.1 73.2L50.8 69.3L55.7 67.5L60.3 65.3L64.0 62.8L67.8 59.1L70.5 54.7L71.4 52.8L72.5 48.7L72.7 39.8L73.5 36.1L75.6 32.7L73.2 33.3L71.7 32.4L69.8 32.2L67.1 33.2L65.3 34.6L61.3 40.7L60.4 41.6L59.1 42.3L58.5 43.1L58.9 44.3L60.8 47.5L61.2 49.6L60.9 51.9L59.8 55.5L58.8 57.5L58.0 58.0L57.8 56.6L58.3 54.6L58.0 49.1L57.0 44.9L55.0 40.5L52.9 37.4L49.9 34.5L47.1 32.7L42.9 30.5L38.7 26.2L34.4 19.8L25.8 3.0L24.5 1.1Z";

var LIGHT = [247, 241, 228], DARK = [27, 22, 17];
var UNDER_LIGHT = [14, 11, 8], UNDER_DARK = [250, 245, 234];
// The picture is read on a grid this many cells across, from a copy of the
// card twice as fine.
var CELLS = 64;
var LINEAR = (function() {
  var table = [];
  for (var i = 0; i < 256; i++) table.push(Math.pow(i / 255, 2.2));
  return table;
})();

// The same curve back again, finely enough for the darks.
var VALUE = (function() {
  var table = new Float32Array(4096);
  for (var i = 0; i < 4096; i++) table[i] = Math.pow(i / 4095, 1 / 2.2);
  return table;
})();

function clamp(value, low, high) { return Math.min(high, Math.max(low, value)); }
function rgba(c, a) { return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; }
function lumOf(c) { return 0.2126 * LINEAR[c[0]] + 0.7152 * LINEAR[c[1]] + 0.0722 * LINEAR[c[2]]; }
function rgbOf(hex) {
  var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ""));
  return m ? [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)] : null;
}
function hexOf(c) {
  var out = "#";
  for (var i = 0; i < 3; i++) { var part = Math.round(clamp(c[i], 0, 255)).toString(16); out += part.length < 2 ? "0" + part : part; }
  return out;
}
function ease(t) { return t * t * (3 - 2 * t); }

function shapeSize(shape) { return SHAPES[shape] || SHAPES.portrait; }
function faceOf(at) {
  for (var i = 0; i < FACES.length; i++) if (FACES[i].id === at.face) return FACES[i];
  return FACES[0];
}

// A look as it was saved, made whole and kept within bounds. `only` (a list
// of keys) keeps just those: a style.
function look(saved, only) {
  var from = saved && typeof saved === "object" ? saved : {};
  var number = function(key, low, high) { var value = Number(from[key]); return isFinite(value) && from[key] !== null && from[key] !== "" ? clamp(value, low, high) : LOOK[key]; };
  var one = function(key, list) { return list.indexOf(from[key]) >= 0 ? from[key] : LOOK[key]; };
  var flag = function(key) { return from[key] === undefined ? LOOK[key] : from[key] !== false; };
  var faces = FACES.map(function(face) { return face.id; }), colour = rgbOf(from.colour);
  var whole = {
    fx: number("fx", 0, 1), fy: number("fy", 0, 1), zoom: number("zoom", 1, 3),
    bright: number("bright", -100, 100), contrast: number("contrast", -100, 100), sat: number("sat", -100, 100),
    filter: one("filter", FILTER_NAMES), blur: number("blur", 0, 100), dove: flag("dove"),
    face: one("face", faces), scale: number("scale", 0.4, 2.5), measure: number("measure", 0.3, 0.94),
    align: one("align", ["auto"].concat(ALIGNS)), leading: number("leading", -0.25, 0.6), tracking: number("tracking", -0.05, 0.25),
    place: one("place", PLACES.concat(["free"])), x: number("x", 0, 1), y: number("y", 0, 1),
    abbrev: flag("abbrev"), refSize: number("refSize", 0.6, 1.8), quotes: flag("quotes"),
    tone: one("tone", TONES), colour: colour ? hexOf(colour) : "",
    shadow: number("shadow", -1, 100), shadowSoft: number("shadowSoft", 0, 100),
    veil: number("veil", -1, 100), veilShape: one("veilShape", VEILS), veilColour: one("veilColour", VEIL_COLOURS)
  };
  if (whole.shadow < 0) whole.shadow = -1;
  if (whole.veil < 0) whole.veil = -1;
  if (!only) return whole;
  var part = {};
  for (var i = 0; i < only.length; i++) part[only[i]] = whole[only[i]];
  return part;
}
// The style of a look: what the next picture added begins with.
function styleOf(saved) { return look(saved, STYLE); }
// Whether a section of the look is as the card would choose it.
function untouched(at, part) {
  var keys = PARTS[part] || [];
  for (var i = 0; i < keys.length; i++) if (at[keys[i]] !== LOOK[keys[i]]) return false;
  return true;
}
function resetPart(at, part) {
  var next = Object.assign({}, at), keys = PARTS[part] || [];
  for (var i = 0; i < keys.length; i++) next[keys[i]] = LOOK[keys[i]];
  return next;
}

// ---- The editor's sliders
// Their range, how the look is read and written through them, and how the
// value reads. `auto` is true while the card chooses for itself, and `info`
// is what the card last chose (compose's `info`). `step` is what − and +,
// and the arrow keys, move by.
function signed(value, unit) { return (value > 0 ? "+" : value < 0 ? "−" : "") + Math.abs(Math.round(value)) + (unit || ""); }
var SLIDERS = {
  scale: { label: "Size", min: 40, max: 250, step: 4, buttons: true,
    get: function(l) { return l.scale * 100; }, set: function(l, v) { l.scale = Math.abs(v - 100) < 1.5 ? 1 : v / 100; },
    text: function(l, info) { return String(Math.round(info.size || 0)); }, auto: function(l) { return l.scale === 1; }, free: function(l) { l.scale = 1; } },
  measure: { label: "Width", min: 30, max: 94, step: 2,
    get: function(l) { return l.measure * 100; }, set: function(l, v) { l.measure = v / 100; }, text: function(l) { return Math.round(l.measure * 100) + "%"; } },
  leading: { label: "Line spacing", min: -25, max: 60, step: 2,
    get: function(l) { return l.leading * 100; }, set: function(l, v) { l.leading = Math.abs(v) < 1 ? 0 : v / 100; }, text: function(l) { return signed(l.leading * 100, "%"); } },
  tracking: { label: "Letter spacing", min: -5, max: 25, step: 1,
    get: function(l) { return l.tracking * 100; }, set: function(l, v) { l.tracking = v / 100; }, text: function(l) { return signed(l.tracking * 100); } },
  refSize: { label: "Reference size", min: 60, max: 180, step: 5,
    get: function(l) { return l.refSize * 100; }, set: function(l, v) { l.refSize = Math.abs(v - 100) < 3 ? 1 : v / 100; }, text: function(l) { return Math.round(l.refSize * 100) + "%"; } },
  shadow: { label: "Shadow", min: 0, max: 100, step: 4,
    get: function(l, info) { return l.shadow < 0 ? info.shadow || 0 : l.shadow; }, set: function(l, v) { l.shadow = v; },
    text: function(l, info) { return String(Math.round(l.shadow < 0 ? info.shadow || 0 : l.shadow)); }, auto: function(l) { return l.shadow < 0; }, free: function(l) { l.shadow = -1; } },
  shadowSoft: { label: "Softness", min: 0, max: 100, step: 4,
    get: function(l) { return l.shadowSoft; }, set: function(l, v) { l.shadowSoft = v; }, text: function(l) { return String(Math.round(l.shadowSoft)); } },
  veil: { label: "Depth", min: 0, max: 100, step: 4,
    get: function(l, info) { return l.veil < 0 ? info.veil || 0 : l.veil; }, set: function(l, v) { l.veil = v; },
    text: function(l, info) { return String(Math.round(l.veil < 0 ? info.veil || 0 : l.veil)); }, auto: function(l) { return l.veil < 0; }, free: function(l) { l.veil = -1; } },
  zoom: { label: "Zoom", min: 100, max: 300, step: 5,
    get: function(l) { return l.zoom * 100; }, set: function(l, v) { l.zoom = v / 100; }, text: function(l) { return l.zoom.toFixed(2).replace(/0$/, "") + "×"; } },
  bright: { label: "Brightness", min: -100, max: 100, step: 5,
    get: function(l) { return l.bright; }, set: function(l, v) { l.bright = Math.abs(v) < 3 ? 0 : v; }, text: function(l) { return signed(l.bright); } },
  contrast: { label: "Contrast", min: -100, max: 100, step: 5,
    get: function(l) { return l.contrast; }, set: function(l, v) { l.contrast = Math.abs(v) < 3 ? 0 : v; }, text: function(l) { return signed(l.contrast); } },
  sat: { label: "Saturation", min: -100, max: 100, step: 5,
    get: function(l) { return l.sat; }, set: function(l, v) { l.sat = Math.abs(v) < 3 ? 0 : v; }, text: function(l) { return signed(l.sat); } },
  blur: { label: "Blur behind the words", min: 0, max: 100, step: 5,
    get: function(l) { return l.blur; }, set: function(l, v) { l.blur = v; }, text: function(l) { return String(Math.round(l.blur)); } }
};
// A look with one slider moved to `value` (or by `by` of its steps).
function slide(at, key, value, info, by) {
  var def = SLIDERS[key], next = Object.assign({}, at);
  if (by) value = def.get(at, info || {}) + by * def.step;
  def.set(next, clamp(value, def.min, def.max));
  return next;
}
// The look with one slider back where the card would put it.
function slideAuto(at, key) {
  var def = SLIDERS[key], next = Object.assign({}, at);
  if (def.free) def.free(next);
  else next[key] = LOOK[key];
  return next;
}

// The size of the small copy of the card the picture is read from.
function sampleSize(shape) {
  var size = shapeSize(shape);
  return [CELLS * 2, Math.round(CELLS * size[1] / size[0]) * 2];
}

// Where the picture lies on the card: it always covers it, `zoom` enlarges it,
// and fx, fy (0 to 1) say which part shows.
function artFrame(width, height, iw, ih, at) {
  var k = Math.max(width / iw, height / ih) * clamp(at.zoom || 1, 1, 4), w = iw * k, h = ih * k;
  return { x: (width - w) * clamp(at.fx, 0, 1), y: (height - h) * clamp(at.fy, 0, 1), w: w, h: h };
}

// ---- The picture's tone
// Brightness, contrast, saturation and a filter, folded into one matrix over
// the picture's sRGB values (rows for red, green and blue; the fourth column
// is added, in 0 to 255). null when nothing is changed. The website works it
// pixel by pixel; here a shader does (shaders/tone.frag), and the small copy
// the picture is read from is worked by `toned` below.
var GREY = [0.2126, 0.7152, 0.0722];
var FILTERS = {
  warm: [1.07, 0.02, 0, 5, 0, 1.01, 0, 1, 0, 0.02, 0.86, -5],
  mono: [0.2126, 0.7152, 0.0722, 0, 0.2126, 0.7152, 0.0722, 0, 0.2126, 0.7152, 0.0722, 0],
  sepia: [0.484, 0.654, 0.161, 0, 0.297, 0.733, 0.143, 0, 0.231, 0.454, 0.261, 0],
  faded: [0.8, 0.07, 0.01, 30, 0.03, 0.84, 0.01, 30, 0.03, 0.07, 0.76, 34]
};
var PLAIN = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
function chain(after, before) {
  var out = new Array(12);
  for (var row = 0; row < 3; row++) {
    for (var col = 0; col < 4; col++) {
      var value = col === 3 ? after[row * 4 + 3] : 0;
      for (var k = 0; k < 3; k++) value += after[row * 4 + k] * before[k * 4 + col];
      out[row * 4 + col] = value;
    }
  }
  return out;
}
function toneMatrix(at) {
  var m = PLAIN, changed = false;
  var b = clamp(+at.bright || 0, -100, 100), c = clamp(+at.contrast || 0, -100, 100), s = clamp(+at.sat || 0, -100, 100), k, o;
  if (s) {
    k = 1 + s / 100;
    var row = function(index) { return GREY.map(function(g, i) { return g * (1 - k) + (i === index ? k : 0); }).concat(0); };
    m = chain(row(0).concat(row(1), row(2)), m); changed = true;
  }
  if (c) { k = 1 + c * 0.005; o = 127.5 * (1 - k); m = chain([k, 0, 0, o, 0, k, 0, o, 0, 0, k, o], m); changed = true; }
  if (b) { k = 1 + b * 0.004; m = chain([k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0], m); changed = true; }
  if (FILTERS[at.filter]) { m = chain(FILTERS[at.filter], m); changed = true; }
  return changed ? m : null;
}
// The small copy as numbers: red, green and blue of each point, from RGBA.
function sampleOf(data, fw, fh) {
  var count = fw * fh, pic = new Float32Array(count * 3);
  for (var i = 0; i < count; i++) { pic[i * 3] = data[i * 4]; pic[i * 3 + 1] = data[i * 4 + 1]; pic[i * 3 + 2] = data[i * 4 + 2]; }
  return pic;
}
// The small copy with the picture's tone worked into it.
function toned(pic, matrix) {
  if (!matrix) return pic;
  var out = new Float32Array(pic.length), a = matrix;
  for (var i = 0; i < pic.length; i += 3) {
    var R = pic[i], G = pic[i + 1], B = pic[i + 2];
    out[i] = clamp(Math.round(a[0] * R + a[1] * G + a[2] * B + a[3]), 0, 255);
    out[i + 1] = clamp(Math.round(a[4] * R + a[5] * G + a[6] * B + a[7]), 0, 255);
    out[i + 2] = clamp(Math.round(a[8] * R + a[9] * G + a[10] * B + a[11]), 0, 255);
  }
  return out;
}

// The marks a verse is quoted in. A verse that already carries quotation
// marks is left as it is.
function quoted(text, lang) {
  if (/["“”„«»]/.test(text)) return text;
  var marks = lang === "de" ? "„“" : lang === "pl" ? "„”" : lang === "ru" ? "«»" : "“”";
  return marks[0] + text + marks[1];
}

// Words wrap at spaces; a script written without them wraps by the character,
// and so does any run too long for a line by itself (Chinese with a stray
// space in it would otherwise run off the card).
function wrap(measure, text, width) {
  var spaced = /\s/.test(text);
  var tokens = spaced ? text.split(/\s+/) : Array.from(text);
  var lines = [], line = "";
  for (var i = 0; i < tokens.length; i++) {
    if (tokens[i] === "") continue;
    var next = line ? line + (spaced ? " " : "") + tokens[i] : tokens[i];
    if (line && measure(next) > width && measure(tokens[i]) <= width) { lines.push(line); line = tokens[i]; }
    else line = next;
    while (spaced && measure(line) > width) {
      var letters = Array.from(line), fits = 1;
      if (letters.length < 2) break;
      while (fits < letters.length - 1 && measure(letters.slice(0, fits + 1).join("")) <= width) fits++;
      // A line does not begin with a mark that closes the one before.
      if (fits > 1 && "，。、；：！？」』）,.;:!?".indexOf(letters[fits]) >= 0) fits--;
      lines.push(letters.slice(0, fits).join(""));
      line = letters.slice(fits).join("");
    }
  }
  if (line) lines.push(line);
  return lines;
}

// `pic` is the small copy (sampleOf), 2w by 2h. Each cell is given the least
// veil that makes words readable on it, for light ink and for dark:
//  - contrast: 4 to 1 between the ink and what is left of the picture, taken
//    halfway between the cell's mean and its brightest (or darkest) point.
//    Black over a picture scales its values; white lifts them;
//  - quiet: where the picture is busy at the scale of the letters (pen lines,
//    hatching, foliage), enough veil to calm it.
// `bright` and `deep` keep those two measures of each cell (linear light), for
// the check of what the reader's own choices leave under the words; `shade`
// and `shine` are the picture's own darks and lights, for a veil of its colour.
function readPicture(pic, w, h) {
  var fw = w * 2, fh = h * 2, count = fw * fh, lum = new Float32Array(count), val = new Float32Array(count);
  var pale = new Float32Array(w * h), ink = new Float32Array(w * h), brights = new Float32Array(w * h), deeps = new Float32Array(w * h), x, y, i, l;
  var shade = [0, 0, 0, 0], shine = [0, 0, 0, 0];
  for (i = 0; i < count; i++) {
    l = 0.2126 * LINEAR[pic[i * 3] | 0] + 0.7152 * LINEAR[pic[i * 3 + 1] | 0] + 0.0722 * LINEAR[pic[i * 3 + 2] | 0];
    lum[i] = l; val[i] = VALUE[Math.round(l * 4095)];
  }
  for (y = 0; y < h; y++) {
    var top = Math.max(0, y * 2 - 1), bottom = Math.min(fh, y * 2 + 3);
    for (x = 0; x < w; x++) {
      var left = Math.max(0, x * 2 - 1), right = Math.min(fw, x * 2 + 3);
      var sum = 0, values = 0, squares = 0, low = 1, high = 0, v;
      for (var fy = top; fy < bottom; fy++) {
        for (i = fy * fw + left; i < fy * fw + right; i++) {
          l = lum[i]; v = val[i];
          sum += l; values += v; squares += v * v;
          if (l < low) low = l;
          if (l > high) high = l;
        }
      }
      var n = (bottom - top) * (right - left);
      var mean = sum / n, quiet = clamp((Math.sqrt(Math.max(0, squares / n - (values / n) * (values / n))) - 0.05) * 2.6, 0, 0.55);
      var bright = (mean + high) / 2, deep = Math.pow((mean + low) / 2, 1 / 2.2);
      pale[y * w + x] = Math.max(quiet, bright <= 0.17 ? 0 : Math.min(0.74, 1 - Math.pow(0.17 / bright, 1 / 2.2)));
      ink[y * w + x] = Math.max(quiet, deep >= 0.5 ? 0 : Math.min(0.78, (0.5 - deep) / (1 - deep)));
      brights[y * w + x] = bright; deeps[y * w + x] = (mean + low) / 2;
      // The picture's own shadows and lights: the mean colour of its darker and paler cells.
      var tone = values / n, into = tone < 0.3 ? shade : tone > 0.7 ? shine : null;
      if (into) {
        var r = 0, g = 0, b = 0;
        for (fy = top; fy < bottom; fy++) for (i = fy * fw + left; i < fy * fw + right; i++) { r += pic[i * 3]; g += pic[i * 3 + 1]; b += pic[i * 3 + 2]; }
        into[0] += r / n; into[1] += g / n; into[2] += b / n; into[3]++;
      }
    }
  }
  var mix = function(total, fallback, k) {
    if (total[3] < 8) return fallback;
    return [0, 1, 2].map(function(at) { return Math.round(clamp(total[at] / total[3] * k + (k > 1 ? 20 : 0), 0, 255)); });
  };
  return { w: w, h: h, light: pale, dark: ink, bright: brights, deep: deeps, shade: mix(shade, UNDER_LIGHT, 0.5), shine: mix(shine, UNDER_DARK, 1.06) };
}

function cellsOf(field, r) {
  return [clamp(Math.floor(r[0]), 0, field.w - 1), clamp(Math.floor(r[1]), 0, field.h - 1), clamp(Math.ceil(r[2]), 1, field.w), clamp(Math.ceil(r[3]), 1, field.h)];
}

// The veil a band of the card (in cells) would need on average, in either ink.
function judgeBand(field, rect) {
  var c = cellsOf(field, rect), pale = 0, ink = 0, n = 0;
  for (var y = c[1]; y < c[3]; y++) for (var x = c[0]; x < c[2]; x++) { pale += field.light[y * field.w + x]; ink += field.dark[y * field.w + x]; n++; }
  return { pale: pale / (n || 1), ink: ink / (n || 1) };
}

// One pass of a box blur (or, with `pick`, of taking the most) over the part
// of the grid between x0, y0 and x1, y1, across and then down. Cells past the
// edge of the grid are left out of the average; cells outside the part count
// as nothing.
function blurPass(source, w, h, radius, pick, x0, y0, x1, y1) {
  var across = new Float32Array(w * h), out = new Float32Array(w * h), x, y, k, value, from, to, row;
  for (y = y0; y < y1; y++) {
    row = y * w;
    for (x = x0; x < x1; x++) {
      from = Math.max(0, x - radius); to = Math.min(w - 1, x + radius); value = 0;
      if (pick) { for (k = from; k <= to; k++) if (source[row + k] > value) value = source[row + k]; across[row + x] = value; }
      else { for (k = from; k <= to; k++) value += source[row + k]; across[row + x] = value / (to - from + 1); }
    }
  }
  for (y = y0; y < y1; y++) {
    from = Math.max(0, y - radius); to = Math.min(h - 1, y + radius);
    for (x = x0; x < x1; x++) {
      value = 0;
      if (pick) { for (k = from; k <= to; k++) if (across[k * w + x] > value) value = across[k * w + x]; out[y * w + x] = value; }
      else { for (k = from; k <= to; k++) value += across[k * w + x]; out[y * w + x] = value / (to - from + 1); }
    }
  }
  return out;
}

// A soft shape over the words: what each cell under them is given (`level`,
// or what the picture there needs when it is null), spread to its neighbours
// and blurred, so it deepens only where it must and has no edge anywhere. One
// opacity per cell, or null where there is nothing to lay: the "glow" veil,
// and the mask of the blur behind the words.
function glowMap(field, rects, tone, level) {
  var w = field.w, h = field.h, needs = field[tone], map = new Float32Array(w * h), most = 0;
  var x0 = w, y0 = h, x1 = 0, y1 = 0, fixed = level !== null && level !== undefined;
  for (var r = 0; r < rects.length; r++) {
    // Wider than the words by the reach of the blur, so it is whole at their edges.
    var c = cellsOf(field, [rects[r][0] - 2.5, rects[r][1] - 2, rects[r][2] + 2.5, rects[r][3] + 2]);
    for (var y = c[1]; y < c[3]; y++) for (var x = c[0]; x < c[2]; x++) { var need = fixed ? level : needs[y * w + x]; map[y * w + x] = need; if (need > most) most = need; }
    x0 = Math.min(x0, c[0]); y0 = Math.min(y0, c[1]); x1 = Math.max(x1, c[2]); y1 = Math.max(y1, c[3]);
  }
  if (most < 0.02) return null;
  // Nothing spreads further than the seven cells the four passes reach.
  x0 = Math.max(0, x0 - 7); y0 = Math.max(0, y0 - 7); x1 = Math.min(w, x1 + 7); y1 = Math.min(h, y1 + 7);
  map = blurPass(map, w, h, 1, true, x0, y0, x1, y1);
  for (var i = 0; i < 3; i++) map = blurPass(map, w, h, 2, false, x0, y0, x1, y1);
  var top = fixed ? 0.96 : 0.8;
  for (var j = 0; j < w * h; j++) map[j] = Math.min(top, map[j] * 1.1);
  return map;
}
function veilMap(field, rects, tone) { return glowMap(field, rects, tone, null); }

// A map of cells as it lies on the small copy: each of its points taken
// between the middles of the four cells around it, as the card enlarges it.
function fineMap(map, w, h) {
  var fw = w * 2, fh = h * 2, out = new Float32Array(fw * fh);
  for (var y = 0; y < fh; y++) {
    var ay = (y + 0.5) / 2 - 0.5, iy = Math.floor(ay), ty = ay - iy, up = clamp(iy, 0, h - 1) * w, down = clamp(iy + 1, 0, h - 1) * w;
    for (var x = 0; x < fw; x++) {
      var ax = (x + 0.5) / 2 - 0.5, ix = Math.floor(ax), tx = ax - ix, left = clamp(ix, 0, w - 1), right = clamp(ix + 1, 0, w - 1);
      out[y * fw + x] = (map[up + left] * (1 - tx) + map[up + right] * tx) * (1 - ty) + (map[down + left] * (1 - tx) + map[down + right] * tx) * ty;
    }
  }
  return out;
}

// The other shapes of veil, as an opacity for each point of the small copy
// (`scale` is its size against the card's). A band is full where the words
// are and fades away over a line or two above and below; a vignette is clear
// away from the words and deepens to the card's corners and under them.
function washMap(veil, fw, fh, scale) {
  var out = new Float32Array(fw * fh), x, y, at;
  if (veil.shape === "band") {
    var b = veil.band;
    for (y = 0; y < fh; y++) {
      var cy = (y + 0.5) / scale, d = Math.min(cy - b.top, b.bottom - cy);
      at = d <= 0 ? 0 : veil.depth * ease(Math.min(1, d / b.fade));
      for (x = 0; x < fw; x++) out[y * fw + x] = at;
    }
  } else if (veil.shape === "vignette") {
    var v = veil.vignette;
    for (y = 0; y < fh; y++) for (x = 0; x < fw; x++) {
      var dx = ((x + 0.5) / scale - v.cx) / v.sx, dy = ((y + 0.5) / scale - v.cy) / v.sy;
      out[y * fw + x] = veil.depth * ease(clamp((Math.sqrt(dx * dx + dy * dy) - v.r0) / (v.r1 - v.r0), 0, 1));
    }
  } else {
    for (at = 0; at < fw * fh; at++) out[at] = veil.depth;
  }
  return out;
}

// The small copy with a colour laid over it, as deep at each point as `alpha`.
function laid(pic, alpha, colour) {
  var out = new Float32Array(pic.length);
  for (var i = 0, p = 0; p < alpha.length; i += 3, p++) {
    var a = alpha[p], k = 1 - a;
    out[i] = pic[i] * k + colour[0] * a; out[i + 1] = pic[i + 1] * k + colour[1] * a; out[i + 2] = pic[i + 2] * k + colour[2] * a;
  }
  return out;
}
// The small copy softened where `alpha` says, by a blur `radius` points wide.
function softened(pic, fw, fh, alpha, radius) {
  var across = new Float32Array(pic.length), blurred = new Float32Array(pic.length), out = new Float32Array(pic.length), x, y, k, c, from, to, sum;
  for (y = 0; y < fh; y++) for (x = 0; x < fw; x++) {
    from = Math.max(0, x - radius); to = Math.min(fw - 1, x + radius);
    for (c = 0; c < 3; c++) { sum = 0; for (k = from; k <= to; k++) sum += pic[(y * fw + k) * 3 + c]; across[(y * fw + x) * 3 + c] = sum / (to - from + 1); }
  }
  for (y = 0; y < fh; y++) {
    from = Math.max(0, y - radius); to = Math.min(fh - 1, y + radius);
    for (x = 0; x < fw; x++) for (c = 0; c < 3; c++) { sum = 0; for (k = from; k <= to; k++) sum += across[(k * fw + x) * 3 + c]; blurred[(y * fw + x) * 3 + c] = sum / (to - from + 1); }
  }
  for (var i = 0, p = 0; p < alpha.length; i += 3, p++) {
    var a = alpha[p];
    out[i] = pic[i] * (1 - a) + blurred[i] * a; out[i + 1] = pic[i + 1] * (1 - a) + blurred[i + 1] * a; out[i + 2] = pic[i + 2] * (1 - a) + blurred[i + 2] * a;
  }
  return out;
}

// The contrast the words have with what lies under them now, veil and all:
// the ratio a quarter of the cells under them fall below. The same measure the
// automatic veil aims by, so a card left to itself is never called hard to read.
function contrastUnder(field, rects, inkLum, darkInk) {
  var found = [];
  for (var r = 0; r < rects.length; r++) {
    var c = cellsOf(field, rects[r]);
    for (var y = c[1]; y < c[3]; y++) for (var x = c[0]; x < c[2]; x++) {
      var under = darkInk ? field.deep[y * field.w + x] : field.bright[y * field.w + x];
      found.push((Math.max(under, inkLum) + 0.05) / (Math.min(under, inkLum) + 0.05));
    }
  }
  found.sort(function(a, b) { return a - b; });
  return found.length ? found[Math.floor(found.length * 0.25)] : 21;
}

// Type is set in whole pixels.
function px(size) { return Math.max(1, Math.round(size)); }
function lengthOf(text) { return Array.from(text).length; }

// The words set for a card of this size: as large as suits their length, and
// smaller until they fit. Short verses keep to half the card; a long passage
// may take all of it. The reader's `scale` then enlarges or reduces that.
// `measure(kind, text)` is the width of `text` in the face for "words", "ref"
// or "tiny", for a size of 1: a line's width grows evenly with its size.
var fitted = { key: "", size: 0 };
function setType(card, at, width, height, measure) {
  var plain = card.plain === true, u = width / 1080, story = card.shape === "story", lang = card.lang, face = faceOf(at);
  var text = plain || at.quotes === false ? card.text : quoted(card.text, lang), n = card.text.length;
  var wide = Math.round(width * clamp(+at.measure || LOOK.measure, 0.3, 0.94));
  var padTop = story ? height * 0.13 : width * 0.095, padBottom = story ? height * 0.14 : width * 0.105;
  var room = height - padTop - padBottom, soft = Math.min(room, height * 0.5);
  var scale = plain ? (lang === "zh" ? 0.7 : lang === "ur" ? 0.66 : 0.78) : face.scale;
  var leading = (plain ? (lang === "ur" ? 2.1 : lang === "zh" ? 1.6 : 1.7) : face.leading) * (1 + clamp(+at.leading || 0, -0.25, 0.6)), ascent = plain ? 1 : 0.74;
  // Letters that join cannot be spaced apart.
  var tracks = !(plain && lang !== "zh"), track = tracks ? clamp(+at.tracking || 0, -0.06, 0.3) : 0;
  var refScale = clamp(+at.refSize || 1, 0.5, 2);
  var size = (n <= 70 ? 80 : n <= 130 ? 70 : n <= 220 ? 60 : n <= 360 ? 52 : 46) * u * (story ? 1.06 : 1) * scale;
  var floor = 42 * u * scale, lines, refSize, gap, block;
  var set = function() {
    var widthOf = function(words) { return (measure("words", words) + track * lengthOf(words)) * size; };
    lines = wrap(widthOf, text, wide);
    refSize = clamp(size * 0.46, 25 * u, 37 * u) * (plain ? 0.92 : 1) * refScale;
    gap = size * (lang === "ur" ? 0.95 : plain ? 0.5 : 0.42);
    block = size * ascent + (lines.length - 1) * size * leading + gap + refSize * 1.25;
  };
  // The automatic size is found once for a setting, and kept while only the
  // reader's own scale changes.
  var key = [text, face.id, plain, lang, wide, height, leading, track, refScale, card.shape, measure("words", "n")].join("\u0001");
  if (fitted.key === key) size = fitted.size;
  else {
    for (;;) {
      set();
      if (block <= soft || (size <= floor && block <= room) || size <= 11 * u) break;
      size *= 0.96;
    }
    fitted = { key: key, size: size };
  }
  var auto = size, by = clamp(+at.scale || 1, 0.3, 4);
  size = px(Math.abs(by - 1) > 0.004 ? clamp(auto * by, 11 * u, 420 * u) : auto);
  set();
  return { plain: plain, face: face, u: u, measure: wide, padTop: padTop, padBottom: padBottom, size: size, auto: auto, track: track * size, tracks: tracks,
    lines: lines, leading: leading, ascent: ascent, refSize: px(refSize), gap: gap, block: block };
}

// Where the words go and in which ink, unless the reader has said. `tops` is
// where their block would begin in each place, x0 to x1 its sides; while the
// picture is being moved (`held` is the last plan) the choice is kept still.
function plan(field, type, at, wanted, tops, x0, x1, width, held) {
  var cell = field.w / width;
  var judge = function(place, tone) {
    var band = judgeBand(field, [x0 * cell, tops[place] * cell, x1 * cell, (tops[place] + type.block) * cell]);
    var chosen = tone !== "auto" ? tone : (band.pale > 0.3 && band.ink < band.pale * 0.6 ? "dark" : "light");
    var veil = chosen === "dark" ? band.ink : band.pale;
    return { place: place, tone: chosen, veil: veil, cost: veil + (chosen === "dark" ? 0.03 : 0), top: tops[place] };
  };
  if (held) return judge(at.place === "auto" ? (tops[held.place] === undefined ? "bottom" : held.place) : at.place, wanted === "auto" ? held.tone : wanted);
  if (at.place !== "auto") return judge(at.place, wanted);
  // The lower third is the plate's home; the words move only for a clearly calmer place.
  var lean = { bottom: 0, middle: 0.08, top: 0.1 }, best = null;
  ["bottom", "middle", "top"].forEach(function(place) {
    var next = judge(place, wanted);
    if (!best || next.cost + lean[next.place] < best.cost + lean[best.place]) best = next;
  });
  return best;
}

// The whole card, worked out. `card` is { text, reference, abbrev, lang, rtl,
// plain, shape, look }; `sample` is { pic, w, h }, the small copy of the
// picture as it lies on the card (toned), w by h cells; `measure` is as for
// setType; `held` is the plan to keep while something is being moved. What
// comes back is everything ArtCard.qml lays out: the lines, the reference,
// the dove, the veil, the shadow and the blur, and `info`, what the editor
// shows of the card's own choices.
function compose(card, width, height, sample, measure, held) {
  var at = card.look, rtl = card.rtl === true, w = sample.w, h = sample.h;
  var field = sample.field || (sample.field = readPicture(sample.pic, w, h));
  var type = setType(card, at, width, height, measure), u = type.u, wide = type.measure, cell = w / width;
  var free = at.place === "free";
  // The words' box: as wide as the measure, centred unless the reader has moved it.
  var x0 = clamp(Math.round(width * (free ? clamp(+at.x, 0, 1) : 0.5) - wide / 2), 0, width - wide), x1 = x0 + wide, mid = x0 + wide / 2;
  var edge = Math.round(height * 0.02), lowest = Math.max(edge, height - edge - type.block);
  var tops = { top: Math.min(type.padTop, lowest), middle: (height - type.block) / 2, bottom: Math.max(edge, height - type.padBottom - type.block),
    free: clamp(height * clamp(+at.y, 0, 1) - type.block / 2, Math.min(edge, lowest), lowest) };

  var own = rgbOf(at.colour), wanted = own ? (lumOf(own) > 0.2 ? "light" : "dark") : at.tone;
  var chosen = plan(field, type, at, wanted, tops, x0, x1, width, held);
  var dark = chosen.tone === "dark", y0 = chosen.top, ink = own || (dark ? DARK : LIGHT);
  var under = at.veilColour === "dark" ? UNDER_LIGHT : at.veilColour === "light" ? UNDER_DARK
    : at.veilColour === "match" ? (dark ? field.shine : field.shade) : dark ? UNDER_DARK : UNDER_LIGHT;

  // Where each line falls, and how it is spaced. A justified line is spaced
  // word by word, and only when it is nearly full; the last never is.
  var start = rtl ? "right" : "left";
  var align = ALIGNS.indexOf(at.align) >= 0 ? at.align : rtl ? "right" : type.plain ? "left" : "justify";
  var side = align === "justify" ? start : align;
  var widthOf = function(words) { return Math.max(0, (measure("words", words) + type.track / type.size * lengthOf(words)) * type.size - type.track); };
  var span = function(across) { return side === "left" ? [x0, x0 + across] : side === "right" ? [x1 - across, x1] : [mid - across / 2, mid + across / 2]; };
  // Centred and ranged right, a line is moved by the spacing after its last letter.
  var nudge = rtl ? 0 : side === "center" ? type.track / 2 : side === "right" ? type.track : 0;
  var y = y0 + type.size * type.ascent, rows = [];
  for (var index = 0; index < type.lines.length; index++) {
    var line = type.lines[index], row = { text: line, y: y, wide: widthOf(line), spacing: 0, side: side, at: (side === "left" ? x0 : side === "right" ? x1 : mid) + nudge };
    if (align === "justify" && index < type.lines.length - 1 && /\s/.test(line)) {
      var gaps = line.split(" ").length - 1, extra = (wide - row.wide) / Math.max(1, gaps);
      if (gaps > 0 && row.wide >= wide * 0.8 && extra <= type.size * 0.38 && extra > -type.size * 0.05) {
        row.spacing = extra; row.wide = wide; row.side = start; row.at = rtl ? x1 : x0;
      }
    }
    row.span = span(row.wide);
    y += type.size * type.leading;
    rows.push(row);
  }
  var refY = y - type.size * type.leading + type.gap + type.refSize;

  // The reference, small and upright, and the translation's initials beside it.
  var tiny = px(type.refSize * 0.54), between = type.refSize * 0.62, refWidth = measure("ref", card.reference) * type.refSize;
  var abbrev = at.abbrev === false ? "" : String(card.abbrev || "").toUpperCase(), abbrevWidth = 0;
  if (abbrev) {
    abbrevWidth = (measure("tiny", abbrev) + 0.18 * lengthOf(abbrev)) * tiny;
    if (refWidth + between + abbrevWidth > wide * 0.8) { abbrev = ""; abbrevWidth = 0; }
  }
  var foot = span(refWidth + (abbrev ? between + abbrevWidth : 0));

  // The dove, small, away from the reference: at the far end of its line when
  // the words sit low, in the far corner otherwise, and under centred words.
  var tall = 34 * u, d = tall / 100, doveWide = 75.7 * d, inset = card.shape === "story" ? height * 0.075 : width * 0.068, doveX, doveY;
  if (side === "center") {
    doveX = width / 2 - doveWide / 2;
    doveY = refY + tall * 1.5 < height - inset - tall ? height - inset - tall : y0 - tall * 2.2 > inset ? inset : -1;
  } else {
    doveX = side === "right" ? x0 : x1 - doveWide;
    doveY = refY > height * 0.72 && refY < height - edge && wide - (foot[1] - foot[0]) > doveWide * 3 ? refY - tall + 2 * u : height - inset - tall;
  }
  var showDove = at.dove !== false && doveY >= 0;

  // What lies behind the words: under the lines and the reference.
  var rects = rows.map(function(each) {
    return [each.span[0] - type.size * 0.2, each.y - type.size * (type.plain ? 1.05 : 0.8), each.span[1] + type.size * 0.2, each.y + type.size * (type.plain ? 0.5 : 0.3)];
  });
  rects.push(side === "left" ? [x0, refY - type.refSize, x0 + Math.max(wide * 0.5, foot[1] - foot[0]), refY + type.refSize * 0.4]
    : side === "right" ? [x1 - Math.max(wide * 0.5, foot[1] - foot[0]), refY - type.refSize, x1, refY + type.refSize * 0.4]
    : [foot[0] - type.refSize, refY - type.refSize, foot[1] + type.refSize, refY + type.refSize * 0.4]);
  var cells = rects.map(function(r) { return r.map(function(value) { return value * cell; }); });

  // The picture softened behind the words, if the reader asks: a little, and
  // with no edge. The website halves the card a few times and draws it back
  // up; a blur this wide comes to the same.
  var amount = clamp(+at.blur || 0, 0, 100) / 100, soft = null, pic = sample.pic;
  if (amount > 0) {
    var mask = glowMap(field, cells, "light", 0.5 + amount * 0.4);
    if (mask) {
      var halvings = clamp(Math.round(2 + amount * 3), 2, 5), sigma = 0.45 * Math.pow(2, halvings) * u;
      soft = { mask: mask, sigma: sigma };
      // The small copy is softened too, and read again, for the veil and the
      // warning; not while something is moving, when the last reading will do.
      if (!held) {
        var shade = field.shade, shine = field.shine;
        pic = softened(pic, w * 2, h * 2, fineMap(mask, w, h), Math.max(1, Math.round(sigma * cell * 2 * 1.7)));
        field = readPicture(pic, w, h);
        field.shade = shade; field.shine = shine;
      }
    }
  }

  // The veil: by itself only as deep as the picture under the words needs,
  // and never a box. The reader may set its depth, and give it another shape.
  var manual = +at.veil >= 0 ? clamp(+at.veil, 0, 100) / 100 : -1, shape = at.veilShape, depth;
  var veil = { shape: shape, colour: under, depth: 0, map: null, cells: null, band: null, vignette: null };
  if (shape === "band" || shape === "vignette" || shape === "whole") {
    depth = manual >= 0 ? manual * 0.94 : shape === "band" ? clamp(chosen.veil * 1.15 + 0.06, 0, 0.78) : shape === "vignette" ? clamp(chosen.veil * 1.3 + 0.15, 0.25, 0.86) : clamp(chosen.veil * 1.05, 0, 0.72);
    veil.depth = depth > 0.01 ? depth : 0;
    if (shape === "band") {
      var fade = Math.max(type.size * 2.8, height * 0.1);
      veil.band = { top: y0 - fade * 0.85, bottom: y0 + type.block + fade * 0.85, fade: fade };
    } else if (shape === "vignette") {
      var reach = Math.sqrt(width * width + height * height) / 2;
      veil.vignette = { cx: width / 2 + (width / 2 - mid) * 0.45, cy: height / 2 + (height / 2 - (y0 + type.block / 2)) * 0.45,
        sx: width / (reach * 2) * 1.42, sy: height / (reach * 2) * 1.42, r0: reach * 0.12, r1: reach * 0.92 };
    }
  } else {
    depth = manual >= 0 ? manual : chosen.veil;
    veil.shape = "glow";
    veil.map = glowMap(field, cells, chosen.tone, manual >= 0 ? manual * 0.9 : null);
    veil.depth = veil.map ? 1 : 0;
  }
  // As the card lays it: an opacity for each cell, enlarged smoothly.
  veil.cells = veil.depth <= 0 ? null : veil.map || washMap(veil, w, h, cell);

  // The words' shadow, of the veil's colour, to hold their edges. A strong
  // one the reader asks for is deepened past what one shadow can cast.
  var autoShade = dark ? 0.5 : clamp(0.44 + chosen.veil * 0.5, 0, 0.7);
  var shade = +at.shadow >= 0 ? clamp(+at.shadow, 0, 100) / 100 : autoShade, softness = clamp(+at.shadowSoft >= 0 ? +at.shadowSoft : 36, 0, 100) / 100;
  var spread = 0.02 + softness * 0.5;
  var shadow = { colour: under, strength: clamp(shade, 0, 1), again: shade > 0.5 && +at.shadow >= 0 ? (shade - 0.5) * 2 : 0,
    fall: type.size * (dark ? Math.max(0, 0.03 * (1 - softness) - 0.0192) : 0.039 * (1 - softness)),
    words: type.size * spread, foot: type.refSize * 1.5 * spread };

  // What is under the words now, for the editor's quiet warning.
  var contrast = null;
  if (!held) {
    var alpha = veil.depth <= 0 ? null : veil.map ? fineMap(veil.map, w, h) : washMap(veil, w * 2, h * 2, cell * 2);
    var now = alpha ? readPicture(laid(pic, alpha, under), w, h) : field;
    contrast = contrastUnder(now, cells, lumOf(ink), lumOf(ink) < 0.2) * (1 + 0.3 * shade * (0.4 + 0.6 * softness));
  }

  // The dove in whichever ink shows on the picture there.
  var dove = null;
  if (showDove) {
    var perch = judgeBand(field, [(doveX - doveWide * 0.5) * cell, (doveY - tall * 0.3) * cell, (doveX + doveWide * 1.5) * cell, (doveY + tall * 1.3) * cell]);
    var onLine = Math.abs(doveY - (refY - tall + 2 * u)) < 1, doveDark = onLine || shape === "whole" ? dark : perch.pale > perch.ink + 0.12;
    dove = { x: doveX, y: doveY, scale: d, tall: tall, wide: doveWide, colour: onLine && own ? own : doveDark ? DARK : LIGHT, shadow: doveDark ? UNDER_DARK : UNDER_LIGHT, blur: tall * 0.3 };
  }

  var left = width, right = 0;
  rows.forEach(function(each) { left = Math.min(left, each.span[0]); right = Math.max(right, each.span[1]); });
  return {
    width: width, height: height, plan: { place: chosen.place, tone: chosen.tone, veil: chosen.veil },
    ink: ink, size: type.size, track: type.track, face: type.face, plain: type.plain, rows: rows,
    // The lines' own reach, for the layer they are drawn in.
    reach: [left, y0, right, rows.length ? rows[rows.length - 1].y + type.size * 0.5 : y0],
    ref: { text: card.reference, size: type.refSize, x: rtl ? foot[1] - refWidth : foot[0], y: refY, wide: refWidth },
    abbrev: abbrev ? { text: abbrev, size: tiny, x: rtl ? foot[0] : foot[0] + refWidth + between, y: refY, spacing: tiny * 0.18, wide: abbrevWidth } : null,
    dove: dove, soft: soft, veil: veil, shadow: shadow,
    info: { box: [x0, y0, x1, y0 + type.block], width: width, height: height, size: type.size / u, auto: type.auto / u, align: align, tone: chosen.tone, place: chosen.place,
      shadow: Math.round(autoShade * 100), veil: Math.round(clamp(depth, 0, 1) * 100), contrast: contrast, plain: type.plain, tracks: type.tracks }
  };
}

// ---- Placing the words by hand
// Where the words' box goes when it is dragged to x, y (its centre, 0 to 1 of
// the card), with a gentle pull to the centre line and the thirds. `info` is
// the card's own account of the box. Returns the look's new place and the
// guides to show (null where none is met).
var SNAP = 0.014;
function moveWords(info, x, y, snap) {
  var bw = (info.box[2] - info.box[0]) / info.width, bh = (info.box[3] - info.box[1]) / info.height, sx = null, sy = null, i;
  if (snap) {
    var across = bw < 0.62 ? [0.5, 1 / 3, 2 / 3] : [0.5], down = [0.5, 1 / 3, 2 / 3];
    for (i = 0; i < across.length; i++) if (sx === null && Math.abs(x - across[i]) < SNAP) sx = across[i];
    for (i = 0; i < down.length; i++) if (sy === null && Math.abs(y - down[i]) < SNAP) sy = down[i];
  }
  return { place: "free", x: clamp(sx === null ? x : sx, bw / 2, 1 - bw / 2),
    y: bh < 0.96 ? clamp(sy === null ? y : sy, 0.02 + bh / 2, 0.98 - bh / 2) : 0.5, guideX: sx, guideY: sy };
}
function centreOf(info) { return [(info.box[0] + info.box[2]) / 2 / info.width, (info.box[1] + info.box[3]) / 2 / info.height]; }

// ---- A colour of the reader's own, from a hue (0 to 360) and a lightness
// (0 to 1): the hue at a painter's strength, mixed toward white above the
// middle and toward black below it.
function hueColour(hue, light) {
  var h = ((hue % 360) + 360) % 360 / 60, x = 1 - Math.abs(h % 2 - 1), s = 0.82;
  var base = h < 1 ? [1, x, 0] : h < 2 ? [x, 1, 0] : h < 3 ? [0, 1, x] : h < 4 ? [0, x, 1] : h < 5 ? [x, 0, 1] : [1, 0, x];
  var t = clamp(light, 0, 1), out = [];
  for (var i = 0; i < 3; i++) {
    var c = (0.5 + (base[i] - 0.5) * s) * 255;
    out.push(t >= 0.5 ? c + (255 - c) * (t - 0.5) * 2 : c * t * 2);
  }
  return hexOf(out);
}
// The hue and lightness nearest a colour, for the picker to open on.
function hueOf(hex) {
  var c = rgbOf(hex) || LIGHT, r = c[0] / 255, g = c[1] / 255, b = c[2] / 255, high = Math.max(r, g, b), low = Math.min(r, g, b), d = high - low, hue = 0;
  if (d > 0.001) hue = high === r ? ((g - b) / d + 6) % 6 : high === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { hue: hue * 60, light: (high + low) / 2 };
}
