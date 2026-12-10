const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const context = { console, Math, String, Number, Array, Object, Float32Array, isFinite };
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "ArtCard.js"), "utf8"), context, { filename: "ArtCard.js" });
const A = context;

// A small copy of a card, 2w by 2h, filled by `shade(x, y)` with a grey 0-255.
function picture(w, h, shade) {
  const data = new Uint8ClampedArray(w * 2 * h * 2 * 4);
  for (let y = 0; y < h * 2; y++) for (let x = 0; x < w * 2; x++) {
    const v = shade(x, y), i = (y * w * 2 + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255;
  }
  return data;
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
  assert.deepEqual({ ...A.look(null) }, { fx: 0.5, fy: 0.5, zoom: 1, place: "auto", tone: "auto" });
  assert.deepEqual({ ...A.look({ fx: 7, fy: -1, zoom: 99, place: "sideways", tone: "dark" }) }, { fx: 1, fy: 0, zoom: 3, place: "auto", tone: "dark" });
  assert.deepEqual({ ...A.look({ fx: "x", zoom: "1.5", place: "top" }) }, { fx: 0.5, fy: 0.5, zoom: 1.5, place: "top", tone: "auto" });
});

test("a verse is quoted in the marks of its language, once", () => {
  assert.equal(A.quoted("Jesus wept.", "en"), "“Jesus wept.”");
  assert.equal(A.quoted("Jesus weinte.", "de"), "„Jesus weinte.“");
  assert.equal(A.quoted("Jezus zapłakał.", "pl"), "„Jezus zapłakał.”");
  assert.equal(A.quoted("Иисус прослезился.", "ru"), "«Иисус прослезился.»");
  assert.equal(A.quoted("He said, “Come.”", "en"), "He said, “Come.”");
});

test("words wrap to the measure; a script without spaces wraps by the character", () => {
  const measure = (text) => text.length * 10;
  assert.deepEqual([...A.wrap(measure, "In the beginning God created", 120)], ["In the", "beginning", "God created"]);
  assert.deepEqual([...A.wrap(measure, "太初有道道与神同在", 40)], ["太初有道", "道与神同", "在"]);
  // A run with no break in it that is longer than the line is cut to fit.
  assert.deepEqual([...A.wrap(measure, "「 神爱世人甚至将他的独生子", 40)], ["「 神爱", "世人甚至", "将他的独", "生子"]);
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
  const field = A.readPicture(picture(64, 85, (x, y) => y < 85 ? 235 : 20), 64, 85);
  const type = { mx: 76, padTop: 85, padBottom: 94, block: 300 };
  const auto = A.plan(field, type, A.look(null), 900, 1200, null);
  assert.equal(auto.place, "bottom");
  assert.equal(auto.tone, "light");
  assert.ok(auto.veil < 0.05);
  // Sent to the top, the words turn dark; told to stay light, they get a veil.
  const top = A.plan(field, type, A.look({ place: "top" }), 900, 1200, null);
  assert.equal(top.tone, "dark");
  const forced = A.plan(field, type, A.look({ place: "top", tone: "light" }), 900, 1200, null);
  assert.equal(forced.tone, "light");
  assert.ok(forced.veil > 0.5);
  // While the picture is being moved the last choice is kept.
  const held = A.plan(field, type, A.look(null), 900, 1200, { place: "middle", tone: "dark" });
  assert.equal(held.place, "middle");
  assert.equal(held.tone, "dark");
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
});

test("the three shapes are 900 wide, and each is read on a grid 64 cells across", () => {
  assert.deepEqual([...A.shapeSize("portrait")], [900, 1200]);
  assert.deepEqual([...A.shapeSize("square")], [900, 900]);
  assert.deepEqual([...A.shapeSize("story")], [900, 1600]);
  assert.deepEqual([...A.shapeSize("nonsense")], [900, 1200]);
  assert.deepEqual([...A.sampleSize("portrait")], [128, 170]);
});
