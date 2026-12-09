// The chapter set on pages, for a screen the size of a desk's. It follows the
// plugin's Pages.qml: the chapter is one document, a verse to a row with its
// number hung in a gutter; once the browser has laid it out, Model.paginate
// works out where the pages break, and a page is a window onto exactly the
// blocks it holds. A page never ends inside a verse (only a verse taller than
// a page is broken, between two of its lines). One window is a page; two side
// by side are a spread, which a script read right to left opens from the right.
//
// app.js owns where the reader is. This owns only which page of the chapter is
// showing, and keeps that page on the same verse when the text is set again at
// another size or width.
import { M, $, icon, state, isStill } from "./core.js";

const wide = window.matchMedia("(min-width: 1024px) and (min-height: 600px)");
const root = document.documentElement;
const printing = window.matchMedia("print");
let desk = wide.matches;
root.classList.toggle("desk", desk);

export function paged() { return desk; }
// `before` runs while the old layout still stands (and may hand something on,
// such as the verse being read); `after` once the new one applies. Paper is
// narrower than a desk, but printing is no change of layout: the print rules
// in style.css run the pages together.
export function onMode(before, after) {
  wide.addEventListener("change", () => {
    if (printing.matches) return;
    if (wide.matches === desk) { pager.layout(); return; }
    const kept = before(wide.matches);
    desk = wide.matches;
    root.classList.toggle("desk", desk);
    after(desk, kept);
  });
}

// The space a verse row keeps above and below its text, for its wash.
const PAD = 6;
const s = {
  reader: null, key: "", page: 0, cols: 1, pages: [], info: [], tops: [], bottoms: [], spans: {}, verses: [],
  leaves: [], rtl: false, shift: 0, held: () => 0, ends: () => [false, false], shown: null
};

export const pager = {
  get ready() { return !!s.reader && s.pages.length > 0; },
  get page() { return s.page; },
  get count() { return Math.max(1, s.pages.length); },
  get columns() { return s.cols; },
  get verses() { return s.verses; },
  get folio() {
    const last = Math.min(pager.count, s.page + s.cols);
    return s.cols > 1 && last > s.page + 1 ? (s.page + 1) + "–" + last + " / " + pager.count : (s.page + 1) + " / " + pager.count;
  },

  // Set a chapter. `opts.key` is the book and chapter: while it stays the
  // same, new text (another translation, red letters, a highlight) keeps the
  // page on its verse. `landing: "last"` opens on the final page, for paging
  // backwards; `verse` opens on the page that holds it.
  set(reader, html, opts) {
    const same = s.reader === reader && s.key === opts.key && s.pages.length > 0;
    const anchor = same ? pager.anchorVerse() : 0;
    const was = s.page;
    s.reader = reader;
    s.rtl = !!opts.rtl;
    s.held = opts.held || s.held;
    s.ends = opts.ends || s.ends;
    s.shown = opts.shown || null;
    reader.innerHTML = '<div class="spread"><button type="button" class="edge" data-turn="-1" aria-label="Previous page">' + icon(s.rtl ? "right" : "left", 20) + "</button>" +
      '<div class="leaves"><div class="leaf"><div class="win"><div class="chapter">' + html + '</div></div></div><div class="leaf"><div class="win"></div></div></div>' +
      '<button type="button" class="edge" data-turn="1" aria-label="Next page">' + icon(s.rtl ? "left" : "right", 20) + '</button></div><div class="folio" dir="ltr"></div>';
    s.leaves = Array.from(reader.querySelectorAll(".leaf"));
    measure();
    let target = 0;
    if (same) target = anchor > 0 ? pager.pageOfVerse(anchor) : was;
    else if (opts.landing === "last") target = pager.count - 1;
    else if (opts.verse > 0) target = pager.pageOfVerse(opts.verse);
    s.key = opts.key;
    show(target);
    if (!same) animate(opts.landing === "last" ? -1 : 1);
  },

  // The same chapter in a window of another size, or in type of another.
  layout() {
    if (!desk || printing.matches || !s.reader || !s.reader.isConnected || !s.pages.length) return;
    const anchor = pager.anchorVerse(), was = s.page;
    measure();
    show(anchor > 0 ? pager.pageOfVerse(anchor) : was);
  },

  clear() { s.reader = null; s.key = ""; s.pages = []; s.leaves = []; s.page = 0; },

  pageOfVerse(number) {
    const span = s.spans[number];
    if (!span) return 0;
    for (let p = 0; p < s.pages.length; p++) if (s.pages[p].last >= span[0]) return p;
    return Math.max(0, s.pages.length - 1);
  },
  verseShowing(number) {
    if (!s.spans[number]) return false;
    const at = pager.pageOfVerse(number);
    return at >= s.page && at < s.page + s.cols;
  },
  // The first and last verses that begin on the pages now showing.
  firstVerse() { return s.verses.find((number) => pager.verseShowing(number)) || 0; },
  lastVerse() {
    for (let i = s.verses.length - 1; i >= 0; i--) if (pager.verseShowing(s.verses[i])) return s.verses[i];
    return 0;
  },
  // What the page should stay on when the text is set again: the verse the
  // reader holds while it is in view, or else the verse the page opens with
  // (the one still running from the page before, when none starts on it).
  anchorVerse() {
    const held = s.held();
    if (held > 0 && pager.verseShowing(held)) return held;
    const first = pager.firstVerse();
    if (first > 0) return first;
    const leaf = s.pages[s.page];
    return leaf && s.info[leaf.first] ? s.info[leaf.first].verse : 0;
  },

  // A page on, or back. False at either end of the chapter.
  turn(direction) {
    const next = s.page + direction * s.cols;
    if (!s.pages.length || next < 0 || next >= pager.count) return false;
    show(next);
    animate(direction);
    return true;
  },
  showPage(value) {
    const next = snap(value);
    if (!s.pages.length || next === s.page) return;
    const direction = next > s.page ? 1 : -1;
    show(next);
    animate(direction);
  },
  showVerse(number) {
    if (!s.spans[number] || pager.verseShowing(number)) return;
    pager.showPage(pager.pageOfVerse(number));
  }
};

function snap(value) {
  const bounded = Math.max(0, Math.min(pager.count - 1, value));
  return Math.floor(bounded / s.cols) * s.cols;
}

// The page's measurements (Pages.qml's), then where every block sits in the
// document the browser laid out, then the breaks.
function measure() {
  const reader = s.reader, spread = $(".spread", reader), leaves = $(".leaves", reader);
  const style = getComputedStyle(document.body);
  const base = Number(state.fontSize) || 18;
  const size = base * (parseFloat(style.getPropertyValue("--scr-scale")) || 1);
  const line = Math.round(size * (parseFloat(style.getPropertyValue("--scr-lh")) || 1.62));
  const cols = reader.clientWidth >= base * 70 + 100 ? 2 : 1;
  const number = Math.round(size * 1.4), gutter = number + 10;
  const fold = cols > 1 ? Math.round(size * 3.6) : 0;
  // About 62 characters of Literata, however much room there is.
  const room = (leaves.clientWidth - 2 * PAD - 20 * cols - fold * (cols - 1)) / cols - gutter;
  const leaf = gutter + Math.max(120, Math.round(Math.min(size * 30, room)));
  const top = parseFloat(getComputedStyle(leaves).paddingTop) || 0;
  // A page taller than a book's would be a column, not a page.
  const height = Math.max(line * 3 + 2 * PAD, Math.min(spread.clientHeight - top, Math.round(leaf * 1.5)));
  reader.style.setProperty("--line", line + "px");
  reader.style.setProperty("--num", number + "px");
  reader.style.setProperty("--leaf", leaf + "px");
  reader.style.setProperty("--fold", fold + "px");
  reader.style.setProperty("--pageh", height + "px");
  s.cols = cols;

  const first = $(".chapter", s.leaves[0]), second = $(".win", s.leaves[1]);
  second.innerHTML = "";
  if (cols > 1) second.appendChild(first.cloneNode(true));
  s.leaves[1].hidden = cols < 2;

  const blocks = [], counts = [], tops = [], bottoms = [], verses = [];
  let shift = 0;
  Array.from(first.children).forEach((node, at) => {
    const verse = node.classList.contains("v");
    const a = node.offsetTop + (verse ? PAD : 0), b = node.offsetTop + node.offsetHeight - (verse ? PAD : 0);
    if (at === 0) shift = a;
    const number_ = verse ? +node.dataset.v : 0;
    const heading = node.classList.contains("opener") || node.classList.contains("heading");
    blocks.push({ margin: at ? a - bottoms[at - 1] : 0, heading: heading, lead: verse || node.classList.contains("empty"), verse: number_ });
    // Whole lines where the block is text on the line; what it measures where
    // it is not (the opener), so the breaks fall where the browser put them.
    // Model.paginate gives every block a line at least, so a shorter one is
    // counted as a line here too and the blocks after it stay where they are.
    const lines = Math.max(1, (b - a) / line), whole = Math.round(lines);
    counts.push(Math.abs(lines - whole) < 0.02 ? whole : lines);
    tops.push(a); bottoms.push(Math.max(b, a + line));
    if (verse) verses.push(number_);
  });
  const capacity = height - 2 * PAD;
  const layout = M.paginate(blocks, counts, line, capacity, capacity);
  s.info = blocks;
  s.tops = tops; s.bottoms = bottoms; s.shift = shift;
  s.spans = layout.spans;
  s.pages = blocks.length ? layout.pages : [];
  s.verses = verses;
}

// Each window is moved onto its page. The rows of other pages are hidden, not
// only out of sight: they take no focus and are not read out.
function show(value) {
  s.page = snap(value);
  s.leaves.forEach((leaf, column) => {
    const page = column < s.cols ? s.pages[s.page + column] : null;
    leaf.classList.toggle("blank", !page);
    const win = $(".win", leaf), chapter = $(".chapter", leaf);
    if (!page || !chapter) return;
    // A page that opens or closes inside a long verse is cut on the line.
    const above = s.tops[page.first] < page.top + s.shift - 0.5 ? 0 : PAD;
    const below = s.bottoms[page.last] > page.bottom + s.shift + 0.5 ? 0 : PAD;
    win.style.height = (page.bottom - page.top + above + below) + "px";
    win.style.marginTop = (PAD - above) + "px";
    chapter.style.transform = "translateY(" + -(page.top + s.shift - above) + "px)";
    const rows = chapter.children;
    for (let i = 0; i < rows.length; i++) rows[i].classList.toggle("off", i < page.first || i > page.last);
  });
  const folio = $(".folio", s.reader), ends = s.ends();
  folio.textContent = pager.count > 1 || s.verses.length ? pager.folio : "";
  folio.setAttribute("aria-label", "Page " + pager.folio.replace(" / ", " of ").replace("–", " to "));
  const edges = s.reader.querySelectorAll(".edge");
  edges[0].disabled = s.page === 0 && !ends[0];
  edges[1].disabled = s.page + s.cols >= pager.count && !ends[1];
  if (s.shown && s.key) s.shown();
}

function animate(direction) {
  const leaves = s.reader && $(".leaves", s.reader);
  if (!leaves || !leaves.animate || isStill()) return;
  leaves.animate([{ opacity: 0, transform: "translateX(" + direction * (s.rtl ? -16 : 16) + "px)" }, { opacity: 1, transform: "none" }],
    { duration: 200, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
}

window.addEventListener("afterprint", () => pager.layout());
