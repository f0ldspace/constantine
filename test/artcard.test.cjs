const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const context = { console, Math, String, Number, Array, Object, Float32Array, isFinite, parseInt };
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "ArtCard.js"), "utf8"), context, { filename: "ArtCard.js" });
const A = context;

// A small copy of a card, 2w by 2h, filled by `shade(x, y)` with a grey 0-255
// (or a colour, [r, g, b]): pixels as a canvas gives them, read as the card does.
function picture(w, h, shade) {
  const data = new Uint8ClampedArray(w * 2 * h * 2 * 4);
  for (let y = 0; y < h * 2; y++) for (let x = 0; x < w * 2; x++) {
    const v = shade(x, y), i = (y * w * 2 + x) * 4, c = Array.isArray(v) ? v : [v, v, v];
    data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255;
  }
  return A.sampleOf(data, w * 2, h * 2);
}
// Every letter as wide as half its size: `measure(kind, text)` for a size of 1.
const measure = (kind, text) => Array.from(text).length * 0.5;
const VERSE = "For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.";
function card(look, more) {
  return Object.assign({ text: VERSE, reference: "John 3:16", abbrev: "kjv", lang: "en", rtl: false, plain: false, shape: "portrait", look: A.look(look) }, more || {});
}
function composed(look, shade, more) {
  const c = card(look, more), size = A.shapeSize(c.shape), w = 64, h = Math.round(64 * size[1] / size[0]);
  return A.compose(c, size[0], size[1], { pic: picture(w, h, shade || (() => 18)), w, h }, measure, null);
}
const mean = (list) => Array.from(list).reduce((a, b) => a + b, 0) / list.length;

test("the picture always covers the card, and fx, fy say which part shows", () => {
  const wide = A.artFrame(900, 1200, 3000, 2000, { fx: 0.5, fy: 0.5, zoom: 1 });
  assert.equal(Math.round(wide.h), 1200);
  assert.equal(Math.round(wide.w), 1800);
  assert.equal(Math.round(wide.x), -450);
  assert.equal(Math.round(A.artFrame(900, 1200, 3000, 2000, { fx: 0, fy: 0.5, zoom: 1 }).x) + 0, 0);
  assert.equal(Math.round(A.artFrame(900, 1200, 3000, 2000, { fx: 1, fy: 0.5, zoom: 1 }).x), -900);
  const near = A.artFrame(900, 1200, 900, 1200, { fx: 0.5, fy: 1, zoom: 2 });
  assert.equal(Math.round(near.w), 1800);
  assert.equal(Math.round(near.y), -1200);
});

test("a saved look is made whole and kept within bounds", () => {
  assert.deepEqual({ ...A.look(null) }, { ...A.LOOK });
  // A card saved before the editor carries only its crop, place and tone.
  assert.deepEqual({ ...A.look({ fx: 0.2, fy: 0.9, zoom: 1.5, place: "top", tone: "dark" }) }, { ...A.LOOK, fx: 0.2, fy: 0.9, zoom: 1.5, place: "top", tone: "dark" });
  const wild = A.look({ fx: 7, fy: -1, zoom: 99, place: "sideways", tone: "purple", face: "comic", scale: 40, measure: 2, align: "up", leading: 9, tracking: -4,
    colour: "red", shadow: -7, shadowSoft: 400, veil: 250, veilShape: "box", veilColour: "pink", filter: "x", blur: -3, bright: 900, dove: 0, quotes: false, refSize: "big" });
  assert.deepEqual({ ...wild }, { ...A.LOOK, fx: 1, fy: 0, zoom: 3, scale: 2.5, measure: 0.94, leading: 0.6, tracking: -0.05, shadowSoft: 100, veil: 100, bright: 100, quotes: false });
  assert.equal(A.look({ fx: "x", zoom: "1.5" }).zoom, 1.5);
  assert.equal(A.look({ colour: "E6C98A" }).colour, "#e6c98a");
  assert.equal(A.look({ place: "free", x: 0.3, y: 0.7 }).place, "free");
});

test("the schema is the website's: the same keys, defaults and choices", () => {
  const web = fs.readFileSync(path.join(__dirname, "..", "web", "app", "art.js"), "utf8");
  const block = /export const LOOK = (\{[\s\S]*?\n\});/.exec(web);
  assert.ok(block, "web/app/art.js keeps LOOK");
  const theirs = vm.runInNewContext("(" + block[1] + ")");
  assert.deepEqual({ ...A.LOOK }, { ...theirs });
});

test("a style is the part of a look the next picture begins with", () => {
  const style = A.styleOf({ face: "inter", fx: 0.1, zoom: 2, place: "free", x: 0.2, scale: 1.6, veilShape: "band", colour: "#8f1d18", dove: false });
  assert.deepEqual(Object.keys(style).sort(), [...A.STYLE].sort());
  assert.equal(style.face, "inter");
  assert.equal(style.veilShape, "band");
  assert.equal(style.dove, false);
  // Where this picture is cropped and where its words were dragged stay with it.
  for (const key of ["fx", "fy", "zoom", "place", "x", "y", "scale", "measure", "bright", "filter", "blur"]) assert.equal(key in style, false, key);
  const next = A.look(style);
  assert.equal(next.zoom, 1);
  assert.equal(next.colour, "#8f1d18");
});

test("a section goes back to automatic without touching the others", () => {
  const at = A.look({ face: "pinyon", scale: 1.4, place: "free", x: 0.2, colour: "#ffffff", veil: 40, zoom: 2, filter: "mono" });
  assert.equal(A.untouched(at, "text"), false);
  const text = A.resetPart(at, "text");
  assert.equal(A.untouched(text, "text"), true);
  assert.equal(text.colour, "#ffffff");
  assert.equal(text.zoom, 2);
  const style = A.resetPart(at, "style");
  assert.equal(A.untouched(style, "style"), true);
  assert.equal(style.face, "pinyon");
  assert.equal(A.untouched(A.resetPart(at, "picture"), "picture"), true);
  assert.equal(at.face, "pinyon", "the look given is not changed");
  // Every key of the look belongs to exactly one section.
  const all = [...A.PARTS.text, ...A.PARTS.style, ...A.PARTS.picture];
  assert.deepEqual(all.slice().sort(), Object.keys(A.LOOK).sort());
});

test("sliders read and write the look, step by the keys, and keep within range", () => {
  const at = A.look(null), info = { size: 60, shadow: 45, veil: 12 };
  assert.equal(A.slide(at, "scale", 150).scale, 1.5);
  assert.equal(A.slide(at, "scale", 101).scale, 1, "near the automatic size it takes it");
  assert.equal(A.slide(at, "scale", 999).scale, 2.5);
  assert.equal(A.slide(at, "scale", 0, info, 1).scale, 1.04);
  assert.equal(A.slide(at, "measure", 0, info, -1).measure, 0.81);
  assert.equal(A.slide(at, "bright", 2).bright, 0, "a touch off the middle is the middle");
  assert.equal(A.slide(at, "bright", -40).bright, -40);
  // An automatic slider steps from what the card chose.
  assert.equal(A.slide(at, "shadow", 0, info, 1).shadow, 49);
  assert.equal(A.slide(at, "veil", 0, info, -1).veil, 8);
  assert.equal(A.SLIDERS.shadow.auto(at), true);
  const set = A.slide(at, "veil", 30);
  assert.equal(A.SLIDERS.veil.auto(set), false);
  assert.equal(A.slideAuto(set, "veil").veil, -1);
  assert.equal(A.slideAuto(A.slide(at, "scale", 180), "scale").scale, 1);
  assert.equal(A.slideAuto(A.slide(at, "blur", 60), "blur").blur, 0);
  assert.equal(A.SLIDERS.scale.text(at, info), "60");
  assert.equal(A.SLIDERS.veil.text(at, info), "12");
  assert.equal(A.SLIDERS.bright.text(A.slide(at, "bright", -40)), "−40");
  assert.equal(at.scale, 1, "the look given is not changed");
  for (const key of Object.keys(A.SLIDERS)) {
    const def = A.SLIDERS[key];
    assert.ok(def.min < def.max && def.step > 0 && def.label, key);
    const low = def.get(A.slide(at, key, -1e6), info), high = def.get(A.slide(at, key, 1e6), info);
    assert.ok(Math.abs(low - def.min) < 1e-9 && Math.abs(high - def.max) < 1e-9, key);
  }
});

test("the picture's tone is one matrix: none when untouched, the website's when not", () => {
  assert.equal(A.toneMatrix(A.look(null)), null);
  const mono = A.toneMatrix(A.look({ filter: "mono" }));
  assert.deepEqual([...A.toned(new Float32Array([200, 100, 50]), mono)], [118, 118, 118]);
  // Saturation at its least is grey by the same weights.
  assert.deepEqual([...A.toned(new Float32Array([200, 100, 50]), A.toneMatrix(A.look({ sat: -100 })))], [118, 118, 118]);
  // Brightness scales, contrast turns about the middle, and nothing leaves 0 to 255.
  assert.deepEqual([...A.toned(new Float32Array([100, 100, 100]), A.toneMatrix(A.look({ bright: 50 })))], [120, 120, 120]);
  assert.deepEqual([...A.toned(new Float32Array([27.5, 127.5, 227.5]), A.toneMatrix(A.look({ contrast: 100 })))].map(Math.round), [0, 128, 255]);
  assert.deepEqual([...A.toned(new Float32Array([250, 250, 250]), A.toneMatrix(A.look({ bright: 100 })))], [255, 255, 255]);
  const same = new Float32Array([1, 2, 3]);
  assert.equal(A.toned(same, null), same);
  // Sepia warms: more red than blue from a grey.
  const sepia = A.toned(new Float32Array([128, 128, 128]), A.toneMatrix(A.look({ filter: "sepia" })));
  assert.ok(sepia[0] > sepia[1] && sepia[1] > sepia[2]);
});

test("a verse is quoted in the marks of its language, once", () => {
  assert.equal(A.quoted("Jesus wept.", "en"), "“Jesus wept.”");
  assert.equal(A.quoted("Jesus weinte.", "de"), "„Jesus weinte.“");
  assert.equal(A.quoted("Jezus zapłakał.", "pl"), "„Jezus zapłakał.”");
  assert.equal(A.quoted("Иисус прослезился.", "ru"), "«Иисус прослезился.»");
  assert.equal(A.quoted("He said, “Come.”", "en"), "He said, “Come.”");
});

test("words wrap to the measure; a script without spaces wraps by the character", () => {
  const width = (text) => text.length * 10;
  assert.deepEqual([...A.wrap(width, "In the beginning God created", 120)], ["In the", "beginning", "God created"]);
  assert.deepEqual([...A.wrap(width, "太初有道道与神同在", 40)], ["太初有道", "道与神同", "在"]);
  // A run with no break in it that is longer than the line is cut to fit.
  assert.deepEqual([...A.wrap(width, "「 神爱世人甚至将他的独生子", 40)], ["「 神爱", "世人甚至", "将他的独", "生子"]);
});

test("a dark picture needs no veil for light ink, a pale one needs a deep one", () => {
  const dark = A.readPicture(picture(16, 20, () => 18), 16, 20);
  assert.ok(mean(dark.light) < 0.01);
  assert.ok(mean(dark.dark) > 0.4);
  const pale = A.readPicture(picture(16, 20, () => 240), 16, 20);
  assert.ok(mean(pale.light) > 0.5);
  assert.ok(mean(pale.dark) < 0.01);
});

test("a busy picture asks for a veil in either ink", () => {
  const busy = A.readPicture(picture(16, 20, (x, y) => (x + y) % 2 ? 235 : 20), 16, 20);
  assert.ok(mean(busy.light) > 0.4);
  assert.ok(mean(busy.dark) > 0.4);
});

test("the words go where the picture is calm, in the ink that shows there", () => {
  // Pale above, dark below: light ink at the foot, with no veil to speak of.
  const split = (x, y) => y < 85 ? 235 : 20;
  const auto = composed(null, split);
  assert.equal(auto.plan.place, "bottom");
  assert.equal(auto.plan.tone, "light");
  assert.ok(auto.plan.veil < 0.05);
  assert.equal(auto.veil.cells, null);
  // Sent to the top, the words turn dark; told to stay light, they get a veil.
  const top = composed({ place: "top" }, split);
  assert.equal(top.plan.tone, "dark");
  assert.deepEqual([...top.ink], [27, 22, 17]);
  const forced = composed({ place: "top", tone: "light" }, split);
  assert.equal(forced.plan.tone, "light");
  assert.ok(forced.plan.veil > 0.5);
  assert.ok(forced.veil.cells);
  // Dark below and pale above, the other way up: the words leave the foot.
  assert.notEqual(composed(null, (x, y) => y < 85 ? 20 : ((x + y) % 2 ? 235 : 20)).plan.place, "bottom");
  // While something is being moved the last choice is kept, and the costly
  // reading of what is under the words is left for when it stops.
  const c = card(null), field = { pic: picture(64, 85, split), w: 64, h: 85 };
  const held = A.compose(c, 1080, 1440, field, measure, { place: "middle", tone: "dark" });
  assert.equal(held.plan.place, "middle");
  assert.equal(held.plan.tone, "dark");
  assert.equal(held.info.contrast, null);
});

test("the veil lies under the words alone, has no edge, and is absent where none is needed", () => {
  const pale = A.readPicture(picture(64, 85, () => 240), 64, 85);
  const veil = A.veilMap(pale, [[10, 60, 54, 70]], "light");
  assert.ok(veil[65 * 64 + 32] > 0.5);
  assert.ok(veil[65 * 64 + 32] <= 0.8);
  assert.equal(veil[10 * 64 + 32], 0);
  // It falls away over several cells, not in one step.
  let steepest = 0;
  for (let y = 40; y < 84; y++) steepest = Math.max(steepest, Math.abs(veil[(y + 1) * 64 + 32] - veil[y * 64 + 32]));
  assert.ok(steepest < 0.3);
  const dark = A.readPicture(picture(64, 85, () => 12), 64, 85);
  assert.equal(A.veilMap(dark, [[10, 60, 54, 70]], "light"), null);
  // A depth the reader sets is laid whatever the picture needs.
  const set = A.glowMap(dark, [[10, 60, 54, 70]], "light", 0.5);
  assert.ok(set[65 * 64 + 32] > 0.45 && set[65 * 64 + 32] <= 0.96);
  assert.equal(set[10 * 64 + 32], 0);
});

test("the other veils: a band across, a vignette from the corners, the whole card", () => {
  const band = composed({ veilShape: "band", veil: 60, place: "bottom" }, () => 120);
  assert.equal(band.veil.shape, "band");
  assert.ok(Math.abs(band.veil.depth - 0.6 * 0.94) < 1e-9);
  const w = 64, h = 85, row = (map, y) => map[y * w + 20];
  const middle = Math.round((band.info.box[1] + band.info.box[3]) / 2 * w / 1080);
  assert.ok(Math.abs(row(band.veil.cells, middle) - band.veil.depth) < 1e-6, "full under the words");
  assert.equal(row(band.veil.cells, 2), 0, "and none far above them");
  assert.equal(band.veil.cells[middle * w + 3], band.veil.cells[middle * w + 60], "the same all the way across");
  const vignette = composed({ veilShape: "vignette", veil: 80, place: "middle" }, () => 120);
  assert.ok(vignette.veil.cells[42 * w + 32] < 0.05, "clear at the words");
  assert.ok(vignette.veil.cells[0] > 0.6, "deep in the corner");
  const whole = composed({ veilShape: "whole", veil: 50 }, () => 120);
  assert.ok(Array.from(whole.veil.cells).every((v) => Math.abs(v - 0.47) < 1e-6));
  assert.equal(composed({ veilShape: "whole", veil: 0 }, () => 120).veil.cells, null);
  // Its colour: the card's choice, the reader's, or the picture's own darks.
  assert.deepEqual([...composed({ veil: 50, veilColour: "light" }).veil.colour], [250, 245, 234]);
  assert.deepEqual([...composed({ veil: 50, veilColour: "dark", tone: "dark" }, () => 230).veil.colour], [14, 11, 8]);
  const own = composed({ veil: 50, veilColour: "match" }, (x, y) => y % 2 ? [90, 20, 10] : [200, 60, 30]).veil.colour;
  assert.ok(own[0] > own[1] && own[1] > own[2], "a red picture gives a red-brown veil");
});

test("the words are set in the chosen face, size, measure and alignment", () => {
  const auto = composed(null);
  assert.equal(auto.face.id, "cormorant-italic");
  assert.equal(auto.info.size, 60, "a verse of this length begins at 60");
  assert.equal(auto.info.align, "justify");
  assert.deepEqual([auto.info.box[0], auto.info.box[2]], [92, 988], "83% of the card, centred");
  assert.equal(auto.rows.map((r) => r.text).join(" "), "“" + VERSE + "”");
  for (const row of auto.rows) assert.ok(row.wide <= 896 + 1e-6);
  assert.ok(auto.rows[0].spacing > 0, "a full line is spaced out to the measure");
  assert.equal(auto.rows[auto.rows.length - 1].spacing, 0, "the last line never is");
  // Larger by the reader's hand: the automatic size is kept beside it.
  const large = composed({ scale: 1.5 });
  assert.equal(large.info.size, 90);
  assert.equal(large.info.auto, 60);
  assert.ok(large.rows.length > auto.rows.length);
  // A narrower measure makes more lines, within its box.
  const narrow = composed({ measure: 0.5 });
  assert.equal(narrow.info.box[2] - narrow.info.box[0], 540);
  assert.ok(narrow.rows.length > auto.rows.length);
  // Each face is brought to the same colour by its own scale.
  assert.equal(composed({ face: "inter" }).info.size, 42);
  assert.equal(composed({ face: "inter" }).face.font, "inter");
  // Alignment: where each line is held, and no spacing unless justified.
  const centred = composed({ align: "center" });
  assert.ok(centred.rows.every((r) => r.side === "center" && r.at === 540 && r.spacing === 0));
  const right = composed({ align: "right" });
  assert.ok(right.rows.every((r) => r.side === "right" && r.at === 988 && Math.abs(r.span[1] - 988) < 1e-6));
  // Line spacing opens the lines; letter spacing widens them.
  const open = composed({ leading: 0.4, align: "left" }), shut = composed({ align: "left" });
  assert.ok(Math.abs((open.rows[1].y - open.rows[0].y) / (shut.rows[1].y - shut.rows[0].y) - 1.4) < 1e-6);
  const tracked = composed({ tracking: 0.1, align: "left" });
  assert.equal(tracked.track, 6);
  assert.ok(tracked.rows.length >= shut.rows.length);
  // Without its marks, and without the translation's initials.
  const bare = composed({ quotes: false, abbrev: false });
  assert.equal(bare.rows[0].text.startsWith("For God"), true);
  assert.equal(bare.abbrev, null);
  assert.equal(auto.abbrev.text, "KJV");
  assert.ok(Math.abs(composed({ refSize: 1.5 }).ref.size / auto.ref.size - 1.5) < 0.05);
});

test("scripts the calligraphic faces cannot write are set plainly, and from their own side", () => {
  const arabic = composed(null, null, { text: "لأنه هكذا أحب الله العالم حتى بذل ابنه الوحيد", lang: "ar", rtl: true, plain: true });
  assert.equal(arabic.info.plain, true);
  assert.equal(arabic.info.align, "right");
  assert.equal(arabic.info.tracks, false, "joined letters are not spaced apart");
  assert.equal(composed({ tracking: 0.2 }, null, { text: "لأنه هكذا أحب الله العالم", lang: "ar", rtl: true, plain: true }).track, 0);
  assert.ok(arabic.rows.every((r) => r.side === "right"));
  assert.ok(arabic.ref.x + arabic.ref.wide <= 988 + 1e-6 && arabic.ref.x > 540);
  assert.equal(arabic.rows[0].text.startsWith("“"), false);
  const chinese = composed(null, null, { text: "神爱世人甚至将他的独生子赐给他们叫一切信他的不致灭亡反得永生因为神差他的儿子降世不是要定世人的罪", lang: "zh", plain: true });
  assert.equal(chinese.info.align, "left");
  assert.equal(chinese.info.tracks, true);
  assert.ok(chinese.rows.length > 1);
});

test("dragged words are placed by their centre, kept on the card, and drawn to the guides", () => {
  const at = composed({ place: "free", x: 0.3, y: 0.4, measure: 0.4 });
  const centre = A.centreOf(at.info);
  assert.ok(Math.abs(centre[0] - 0.3) < 0.002 && Math.abs(centre[1] - 0.4) < 0.002);
  assert.equal(at.info.place, "free");
  // Near the centre line and a third, the words take them, and say so.
  const snapped = A.moveWords(at.info, 0.507, 0.34, true);
  assert.deepEqual([snapped.place, snapped.x, snapped.guideX], ["free", 0.5, 0.5]);
  assert.ok(Math.abs(snapped.y - 1 / 3) < 1e-9 && Math.abs(snapped.guideY - 1 / 3) < 1e-9);
  // Held free (Alt), they go exactly where they are put.
  const loose = A.moveWords(at.info, 0.507, 0.34, false);
  assert.deepEqual([loose.x, loose.y, loose.guideX, loose.guideY], [0.507, 0.34, null, null]);
  // They never leave the card.
  const out = A.moveWords(at.info, -3, 9, true);
  assert.ok(Math.abs(out.x - 0.2) < 1e-9);
  assert.ok(out.y < 0.98 && out.y > 0.5);
  const edge = composed({ place: "free", x: 0, y: 0, measure: 0.4 });
  assert.ok(edge.info.box[0] >= 0 && edge.info.box[1] >= 0);
  // A wide box has only the centre line to meet.
  assert.equal(A.moveWords(composed(null).info, 0.34, 0.2, true).guideX, null);
});

test("the ink is the reader's colour when one is chosen, and the shadow as strong as asked", () => {
  const red = composed({ colour: "#8f1d18" }, () => 230);
  assert.deepEqual([...red.ink], [143, 29, 24]);
  assert.equal(red.plan.tone, "dark", "a deep colour is dark ink");
  assert.equal(composed({ colour: "#e6c98a" }, () => 30).plan.tone, "light");
  const auto = composed(null);
  assert.ok(auto.shadow.strength > 0.4 && auto.shadow.strength <= 0.7);
  assert.equal(auto.info.shadow, Math.round(auto.shadow.strength * 100));
  assert.equal(composed({ shadow: 0 }).shadow.strength, 0);
  const strong = composed({ shadow: 100 });
  assert.equal(strong.shadow.strength, 1);
  assert.equal(strong.shadow.again, 1, "past what one shadow can cast, it is cast again");
  assert.ok(composed({ shadowSoft: 100 }).shadow.words > composed({ shadowSoft: 0 }).shadow.words);
});

test("what is left under the words is measured, for the warning", () => {
  // Light words on a pale picture with the veil taken away: hard to read.
  const hard = composed({ tone: "light", veil: 0, shadow: 0 }, () => 235);
  assert.ok(hard.info.contrast < 3, String(hard.info.contrast));
  // The card's own veil mends it, and so does dark ink.
  assert.ok(composed({ tone: "light" }, () => 235).info.contrast >= 3);
  assert.ok(composed({ tone: "dark", veil: 0 }, () => 235).info.contrast > 7);
  assert.ok(composed(null).info.contrast > 7);
  // The picture's tone counts: the small copy is read as the card shows it.
  const dim = A.toned(picture(64, 85, () => 235), A.toneMatrix(A.look({ bright: -90 })));
  const c = card({ tone: "light", veil: 0, shadow: 0 });
  assert.ok(A.compose(c, 1080, 1440, { pic: dim, w: 64, h: 85 }, measure, null).info.contrast > hard.info.contrast * 1.5);
});

test("blur behind the words is a soft mask over them, wider the more is asked", () => {
  assert.equal(composed(null).soft, null);
  const little = composed({ blur: 20 }), much = composed({ blur: 100 });
  assert.ok(little.soft.sigma < much.soft.sigma);
  const w = 64, middle = Math.round((much.info.box[1] + much.info.box[3]) / 2 * w / 1080);
  assert.ok(much.soft.mask[middle * w + 32] > 0.8);
  assert.equal(much.soft.mask[5 * w + 32], 0);
});

test("the dove keeps away from the reference, takes the ink that shows, and can be left out", () => {
  const auto = composed(null);
  assert.ok(auto.dove.x > auto.ref.x + auto.ref.wide);
  assert.deepEqual([...auto.dove.colour], [247, 241, 228]);
  assert.equal(composed({ dove: false }).dove, null);
  const centred = composed({ align: "center", place: "top" });
  assert.ok(Math.abs(centred.dove.x + centred.dove.wide / 2 - 540) < 1e-6);
});

test("a colour of the reader's own comes from a hue and a lightness, and back", () => {
  assert.equal(A.hueColour(0, 1), "#ffffff");
  assert.equal(A.hueColour(200, 0), "#000000");
  const red = A.hueColour(0, 0.5), blue = A.hueColour(240, 0.5);
  assert.ok(parseInt(red.slice(1, 3), 16) > 200 && parseInt(red.slice(5, 7), 16) < 60);
  assert.ok(parseInt(blue.slice(5, 7), 16) > 200 && parseInt(blue.slice(1, 3), 16) < 60);
  assert.equal(A.hueColour(360, 0.5), red);
  assert.equal(A.hueColour(-120, 0.5), blue);
  for (const hue of [0, 45, 120, 200, 300]) {
    const back = A.hueOf(A.hueColour(hue, 0.5));
    assert.ok(Math.abs(back.hue - hue) < 2, String(hue));
    assert.ok(Math.abs(back.light - 0.5) < 0.02);
  }
  assert.ok(A.hueOf("#ffffff").light > 0.99);
});

test("the three shapes are the website's, 1080 wide, each read on a grid 64 cells across", () => {
  assert.deepEqual([...A.shapeSize("portrait")], [1080, 1440]);
  assert.deepEqual([...A.shapeSize("square")], [1080, 1080]);
  assert.deepEqual([...A.shapeSize("story")], [1080, 1920]);
  assert.deepEqual([...A.shapeSize("nonsense")], [1080, 1440]);
  assert.deepEqual([...A.sampleSize("portrait")], [128, 170]);
  assert.deepEqual([...A.sampleSize("story")], [128, 228]);
  for (const shape of A.SHAPE_NAMES) {
    const set = composed(null, null, { shape });
    assert.ok(set.info.box[3] <= set.height && set.info.box[1] >= 0, shape);
  }
});

test("every face names a font the plugin ships", () => {
  const files = { cormorant: ["CormorantGaramond-Medium.ttf", "CormorantGaramond-MediumItalic.ttf"], literata: ["Literata.ttf", "Literata-Italic.ttf"], newsreader: ["Newsreader-Card.ttf"], inter: ["Inter-Card.ttf"], pinyon: ["PinyonScript-Card.ttf"] };
  for (const face of A.FACES) {
    assert.ok(files[face.font], face.id);
    assert.ok(files[face.ref] && files[face.tiny], face.id);
    for (const file of files[face.font]) assert.ok(fs.statSync(path.join(__dirname, "..", "fonts", file)).size > 20000, file);
  }
  assert.equal(A.look({ face: A.FACES[A.FACES.length - 1].id }).face, "pinyon");
});
