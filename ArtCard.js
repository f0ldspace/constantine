// The artwork share card: the verse over the reader's own painting or
// photograph, as the website sets it (web/app/share.js). A calligraphic
// italic, large and ranged left, the reference small and upright beneath it,
// and no panel behind the words: the picture is read where the words will
// lie, and given only the veil it needs there.
//
// No QML objects here. `paint` draws on any 2D canvas context; everything
// before it is arithmetic, which test/artcard.test.cjs runs under node.

// The card is drawn at these sizes. The website's are 1080 wide; every
// measure below is in its units and scaled by `width / 1080`.
var SHAPES = { portrait: [900, 1200], square: [900, 900], story: [900, 1600] };
var LOOK = { fx: 0.5, fy: 0.5, zoom: 1, place: "auto", tone: "auto" };
var PLACES = ["auto", "top", "middle", "bottom"];
var TONES = ["auto", "light", "dark"];
var SHAPE_NAMES = ["portrait", "square", "story"];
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

function shapeSize(shape) { return SHAPES[shape] || SHAPES.portrait; }

// A look as it was saved, made whole and kept within bounds.
function look(saved) {
  var from = saved && typeof saved === "object" ? saved : {};
  var number = function(value, fallback) { value = Number(value); return isFinite(value) ? value : fallback; };
  return {
    fx: clamp(number(from.fx, 0.5), 0, 1),
    fy: clamp(number(from.fy, 0.5), 0, 1),
    zoom: clamp(number(from.zoom, 1), 1, 3),
    place: PLACES.indexOf(from.place) >= 0 ? from.place : "auto",
    tone: TONES.indexOf(from.tone) >= 0 ? from.tone : "auto"
  };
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

// `data` is the RGBA of the small copy, 2w by 2h. Each cell is given the least
// veil that makes words readable on it, for light ink and for dark:
//  - contrast: 4 to 1 between the ink and what is left of the picture, taken
//    halfway between the cell's mean and its brightest (or darkest) point.
//    Black over a picture scales its values; white lifts them;
//  - quiet: where the picture is busy at the scale of the letters (pen lines,
//    hatching, foliage), enough veil to calm it.
function readPicture(data, w, h) {
  var fw = w * 2, fh = h * 2, count = fw * fh, lum = new Float32Array(count), val = new Float32Array(count);
  var pale = new Float32Array(w * h), ink = new Float32Array(w * h), x, y, i, l;
  for (i = 0; i < count; i++) {
    l = 0.2126 * LINEAR[data[i * 4]] + 0.7152 * LINEAR[data[i * 4 + 1]] + 0.0722 * LINEAR[data[i * 4 + 2]];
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
    }
  }
  return { w: w, h: h, light: pale, dark: ink };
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

// The veil itself: what each cell under the words needs, spread to its
// neighbours and blurred, so it deepens only where the picture fights the
// words and has no edge anywhere. One opacity (0 to 0.8) per cell, or null
// where the picture needs nothing.
function veilMap(field, rects, tone) {
  var w = field.w, h = field.h, needs = field[tone], map = new Float32Array(w * h), most = 0;
  var x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (var r = 0; r < rects.length; r++) {
    // Wider than the words by the reach of the blur, so it is whole at their edges.
    var c = cellsOf(field, [rects[r][0] - 2.5, rects[r][1] - 2, rects[r][2] + 2.5, rects[r][3] + 2]);
    for (var y = c[1]; y < c[3]; y++) for (var x = c[0]; x < c[2]; x++) { var need = needs[y * w + x]; map[y * w + x] = need; if (need > most) most = need; }
    x0 = Math.min(x0, c[0]); y0 = Math.min(y0, c[1]); x1 = Math.max(x1, c[2]); y1 = Math.max(y1, c[3]);
  }
  if (most < 0.02) return null;
  // Nothing spreads further than the seven cells the four passes reach.
  x0 = Math.max(0, x0 - 7); y0 = Math.max(0, y0 - 7); x1 = Math.min(w, x1 + 7); y1 = Math.min(h, y1 + 7);
  map = blurPass(map, w, h, 1, true, x0, y0, x1, y1);
  for (var i = 0; i < 3; i++) map = blurPass(map, w, h, 2, false, x0, y0, x1, y1);
  for (var j = 0; j < w * h; j++) map[j] = Math.min(0.8, map[j] * 1.1);
  return map;
}

// The veil as an image to lay on the card. The canvas enlarges a small image
// in blocks, so the veil is enlarged here instead, each point taken between
// the middles of the four cells around it, `fine` points to a cell, and only
// over the part of the card it covers. Null where there is nothing to lay.
function veilImage(context, veil, field, colour, fine) {
  var w = field.w, h = field.h, x0 = w, y0 = h, x1 = -1, y1 = -1, x, y, i, at;
  for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
    if (veil[y * w + x] < 0.003) continue;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  if (x1 < 0) return null;
  x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(w, x1 + 2); y1 = Math.min(h, y1 + 2);
  var across = (x1 - x0) * fine, down = (y1 - y0) * fine;
  // Across first: every row of cells the image touches, at the image's width.
  var first = Math.max(0, y0 - 1), last = Math.min(h - 1, y1), rows = new Float32Array((last - first + 1) * across);
  for (x = 0; x < across; x++) {
    at = x0 + (x + 0.5) / fine - 0.5;
    i = Math.floor(at);
    var left = clamp(i, 0, w - 1), right = clamp(i + 1, 0, w - 1), s = at - i;
    for (y = first; y <= last; y++) rows[(y - first) * across + x] = (veil[y * w + left] * (1 - s) + veil[y * w + right] * s) * 255;
  }
  var image = context.createImageData(across, down), pixels = image.data, r = colour[0], g = colour[1], b = colour[2], p = 0;
  for (y = 0; y < down; y++) {
    at = y0 + (y + 0.5) / fine - 0.5;
    i = Math.floor(at);
    var upper = (clamp(i, first, last) - first) * across, lower = (clamp(i + 1, first, last) - first) * across, t = at - i, u = 1 - t;
    for (x = 0; x < across; x++) {
      pixels[p] = r; pixels[p + 1] = g; pixels[p + 2] = b;
      pixels[p + 3] = rows[upper + x] * u + rows[lower + x] * t + 0.5;
      p += 4;
    }
  }
  return { image: image, x: x0 / w, y: y0 / h, w: (x1 - x0) / w, h: (y1 - y0) / h };
}

// Canvas text is set in whole pixels here, so sizes are whole too.
function px(size) { return Math.max(1, Math.round(size)); }
function face(family) { return '"' + String(family).replace(/"/g, "") + '"'; }

// The words set for a card of this size: as large as suits their length, and
// smaller until they fit. Short verses keep to half the card; a long passage
// may take all of it. `card.fonts` names the faces: italic and upright (the
// calligraphic pair) and script (the translation's own, for a script with no
// italic).
function setType(context, card, width, height) {
  var plain = card.plain === true, u = width / 1080, story = card.shape === "story", lang = card.lang;
  var text = plain ? card.text : quoted(card.text, lang), n = card.text.length;
  var mx = Math.round(width * 0.085), measure = width - 2 * mx;
  var padTop = story ? height * 0.13 : width * 0.095, padBottom = story ? height * 0.14 : width * 0.105;
  var room = height - padTop - padBottom, soft = Math.min(room, height * 0.5);
  var scale = plain ? (lang === "zh" ? 0.7 : lang === "ur" ? 0.66 : 0.78) : 1;
  var leading = plain ? (lang === "ur" ? 2.1 : lang === "zh" ? 1.6 : 1.7) : 1.22, ascent = plain ? 1 : 0.74;
  var font = function(size) { return plain ? px(size) + "px " + face(card.fonts.script) : "italic " + px(size) + "px " + face(card.fonts.italic); };
  var width_of = function(words) { return context.measureText(words).width; };
  var size = (n <= 70 ? 80 : n <= 130 ? 70 : n <= 220 ? 60 : n <= 360 ? 52 : 46) * u * (story ? 1.06 : 1) * scale;
  var floor = 42 * u * scale, lines, refSize, gap, block;
  for (;;) {
    context.font = font(size);
    lines = wrap(width_of, text, measure);
    refSize = clamp(size * 0.46, 25 * u, 37 * u) * (plain ? 0.92 : 1);
    gap = size * (lang === "ur" ? 0.95 : plain ? 0.5 : 0.42);
    block = size * ascent + (lines.length - 1) * size * leading + gap + refSize * 1.25;
    if (block <= soft || (size <= floor && block <= room) || size <= 11 * u) break;
    size *= 0.96;
  }
  size = px(size);
  return { plain: plain, u: u, mx: mx, measure: measure, padTop: padTop, padBottom: padBottom, size: size, font: font(size),
    lines: lines, leading: leading, ascent: ascent, refSize: refSize, gap: gap, block: block };
}

// Where the words go and in which ink, unless the reader has said. While the
// picture is being moved (`held` is the last plan) the choice is kept still.
function plan(field, type, at, width, height, held) {
  var cell = field.w / width, mx = type.mx;
  var tops = { top: type.padTop, middle: (height - type.block) / 2, bottom: height - type.padBottom - type.block };
  var judge = function(place, tone) {
    var band = judgeBand(field, [mx * cell, tops[place] * cell, (width - mx) * cell, (tops[place] + type.block) * cell]);
    var chosen = tone !== "auto" ? tone : (band.pale > 0.3 && band.ink < band.pale * 0.6 ? "dark" : "light");
    var veil = chosen === "dark" ? band.ink : band.pale;
    return { place: place, tone: chosen, veil: veil, cost: veil + (chosen === "dark" ? 0.03 : 0), top: tops[place] };
  };
  if (held) return judge(at.place === "auto" ? held.place : at.place, at.tone === "auto" ? held.tone : at.tone);
  if (at.place !== "auto") return judge(at.place, at.tone);
  // The lower third is the plate's home; the words move only for a clearly calmer place.
  var lean = { bottom: 0, middle: 0.08, top: 0.1 }, best = null;
  ["bottom", "middle", "top"].forEach(function(place) {
    var next = judge(place, at.tone);
    if (!best || next.cost + lean[next.place] < best.cost + lean[best.place]) best = next;
  });
  return best;
}

// Draws the card. `card` is { text, reference, abbrev, lang, rtl, plain,
// shape, look, fonts, image, iw, ih }; `field` is readPicture's reading of
// this picture in this place (its `cell` is set here); `held` is the plan to
// keep. Returns the plan it drew.
function paint(context, card, width, height, field, held) {
  var at = card.look, rtl = card.rtl === true;
  context.save();
  context.globalAlpha = 1;
  context.shadowColor = "transparent"; context.shadowBlur = 0; context.shadowOffsetX = 0; context.shadowOffsetY = 0;
  context.fillStyle = GROUND; context.fillRect(0, 0, width, height);
  var frame = artFrame(width, height, card.iw, card.ih, at);
  context.drawImage(card.image, frame.x, frame.y, frame.w, frame.h);

  var type = setType(context, card, width, height), mx = type.mx, u = type.u, cell = field.w / width;
  var chosen = plan(field, type, at, width, height, held);
  var dark = chosen.tone === "dark", y0 = chosen.top, ink = dark ? DARK : LIGHT, under = dark ? UNDER_DARK : UNDER_LIGHT;

  // Where each line falls, and how it is spaced. Latin and Cyrillic are
  // justified, word by word, when a line is nearly full.
  context.textBaseline = "alphabetic"; context.font = type.font;
  var space = context.measureText(" ").width, y = y0 + type.size * type.ascent, rows = [];
  for (var index = 0; index < type.lines.length; index++) {
    var line = type.lines[index], row = { line: line, y: y, wide: context.measureText(line).width, words: null };
    if (!type.plain && !rtl && index < type.lines.length - 1) {
      var words = line.split(" "), widths = [], natural = 0;
      for (var w = 0; w < words.length; w++) { widths.push(context.measureText(words[w]).width); natural += widths[w]; }
      natural += space * (words.length - 1);
      var extra = (type.measure - natural) / Math.max(1, words.length - 1);
      if (words.length > 1 && natural >= type.measure * 0.8 && extra <= type.size * 0.38) {
        var x = mx;
        row.words = [];
        for (w = 0; w < words.length; w++) { row.words.push([words[w], x]); x += widths[w] + space + extra; }
        row.wide = type.measure;
      }
    }
    y += type.size * type.leading;
    rows.push(row);
  }
  var refY = y - type.size * type.leading + type.gap + type.refSize;
  var tall = 34 * u, d = tall / 100, wide = 75.7 * d, inset = card.shape === "story" ? height * 0.075 : mx * 0.8;
  var doveX = rtl ? mx : width - mx - wide, doveY = chosen.place === "bottom" ? refY - tall + 2 * u : height - inset - tall;

  // The veil: under the lines and the reference, and only as deep as the
  // picture there needs. Never a box.
  var rects = rows.map(function(each) {
    var left = rtl ? width - mx - each.wide : mx, right = rtl ? width - mx : mx + each.wide;
    return [(left - type.size * 0.2) * cell, (each.y - type.size * (type.plain ? 1.05 : 0.8)) * cell, (right + type.size * 0.2) * cell, (each.y + type.size * (type.plain ? 0.5 : 0.3)) * cell];
  });
  rects.push(rtl ? [(width - mx - type.measure * 0.5) * cell, (refY - type.refSize) * cell, (width - mx) * cell, (refY + type.refSize * 0.4) * cell]
    : [mx * cell, (refY - type.refSize) * cell, (mx + type.measure * 0.5) * cell, (refY + type.refSize * 0.4) * cell]);
  // While the picture is being moved the veil that was laid is kept; it is
  // read again when the hand lets go.
  if (held) chosen.veiled = held.veiled || null;
  else {
    var veil = veilMap(field, rects, chosen.tone);
    chosen.veiled = veil ? veilImage(context, veil, field, under, 5) : null;
  }
  if (chosen.veiled) {
    context.imageSmoothingEnabled = true;
    context.drawImage(chosen.veiled.image, chosen.veiled.x * width, chosen.veiled.y * height, chosen.veiled.w * width, chosen.veiled.h * height);
  }

  // The words, with a soft shadow of the veil's colour to hold their edges.
  context.fillStyle = rgba(ink, 1);
  context.shadowColor = rgba(under, dark ? 0.5 : clamp(0.44 + chosen.veil * 0.5, 0, 0.7));
  context.shadowBlur = type.size * 0.2; context.shadowOffsetX = 0; context.shadowOffsetY = dark ? 0 : type.size * 0.025;
  context.textAlign = rtl ? "right" : "left";
  rows.forEach(function(each) {
    if (each.words) each.words.forEach(function(word) { context.fillText(word[0], word[1], each.y); });
    else context.fillText(each.line, rtl ? width - mx : mx, each.y);
  });

  // The reference, small and upright, and the translation's initials beside it.
  var refFont = px(type.refSize);
  context.shadowBlur = type.refSize * 0.3;
  context.globalAlpha = 0.94;
  context.font = refFont + "px " + face(type.plain ? (card.fonts.label || card.fonts.script) : card.fonts.upright);
  context.fillText(card.reference, rtl ? width - mx : mx, refY);
  var refWidth = context.measureText(card.reference).width, tiny = px(type.refSize * 0.54), track = tiny * 0.18;
  var abbrev = String(card.abbrev || "").toUpperCase(), between = type.refSize * 0.62, letters = Array.from(abbrev), advances = [], run = 0;
  context.font = "bold " + tiny + "px " + face(card.fonts.upright);
  for (var a = 0; a < letters.length; a++) { advances.push(context.measureText(letters[a]).width + track); run += advances[a]; }
  if (abbrev && refWidth + between + run <= type.measure * 0.8) {
    context.globalAlpha = 0.68;
    context.textAlign = "left";
    var pen = rtl ? width - mx - refWidth - between - run : mx + refWidth + between;
    for (a = 0; a < letters.length; a++) { context.fillText(letters[a], pen, refY); pen += advances[a]; }
  }

  // The dove, small, in the corner away from the reference, in whichever ink
  // shows on the picture there.
  var perch = judgeBand(field, [(doveX - wide * 0.5) * cell, (doveY - tall * 0.3) * cell, (doveX + wide * 1.5) * cell, (doveY + tall * 1.3) * cell]);
  var doveDark = perch.pale > perch.ink + 0.12;
  context.fillStyle = rgba(doveDark ? DARK : LIGHT, 1); context.shadowColor = rgba(doveDark ? UNDER_DARK : UNDER_LIGHT, 0.45);
  context.globalAlpha = 0.62; context.shadowBlur = tall * 0.3; context.shadowOffsetY = 0;
  context.translate(doveX, doveY); context.scale(d, d);
  context.beginPath();
  context.path = DOVE;
  context.fill();
  context.restore();
  return chosen;
}
