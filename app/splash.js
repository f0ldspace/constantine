// The verse of the day, over one of the simulations (Emergence.js)
// drawn on a canvas. The verse is a pure
// function of the local date and the translation, so the same one every day.
import { M, Sims, $, esc, icon, sigil, settings, saveSettings, daily, saveDaily, isStill, isLight, longDate, pillHtml, PAPER, onAppearance } from "./core.js";
import * as data from "./data.js";
import { view, go, closeSheets, openSheet } from "./app.js";

// Model.randomReference needs the chapter it lands on, so the book that holds
// it is fetched first. The arithmetic is Model's own.
async function ensure(tr, seed) {
  const total = M.flatChapters(tr);
  if (!total) return;
  const place = M.chapterAtFlat(tr, M.dailyHash(String(seed), "chapter") % total);
  if (place) await data.book(tr, place.book);
}

async function todaysReading(tr) {
  const today = M.dateKey(new Date());
  if (daily.date !== today || !M.canonBook(daily.book)) {
    await ensure(tr, today);
    const pick = M.dailyReference(tr, new Date());
    if (pick) { Object.assign(daily, { date: today, book: pick.book, chapter: pick.chapter, verse: pick.verse, roll: 0 }); saveDaily(); }
  } else if (M.hasBook(tr, daily.book)) {
    await data.book(tr, daily.book);
  }
  let reading = daily.date === today ? M.readingAt(tr, daily, today) : null;
  if (!reading) { await ensure(tr, today); reading = M.dailyReading(tr, new Date()); }
  return reading;
}

async function anotherReading(tr, current) {
  const today = M.dateKey(new Date());
  const roll = daily.date === today ? (daily.roll || 0) : 0;
  // Model.anotherReference, one roll at a time so each roll's book can be fetched.
  for (let next = roll + 1; next < roll + 40; next++) {
    await ensure(tr, today + "#" + next);
    const pick = M.anotherReference(tr, today, next - 1, current);
    if (!pick || pick.roll !== next) continue;
    Object.assign(daily, { date: today, book: pick.book, chapter: pick.chapter, verse: pick.verse, roll: pick.roll });
    saveDaily();
    return M.readingAt(tr, daily, today);
  }
  return null;
}

// ---- The field -------------------------------------------------------------
function field(canvas, getIndex, seed) {
  const context = canvas.getContext("2d");
  let sim = null, width = 0, height = 0, frame = 0, last = 0, running = false, colours = PAPER.ink;

  function build() {
    const box = canvas.getBoundingClientRect();
    width = Math.round(box.width); height = Math.round(box.height);
    if (width < 8 || height < 8) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const index = getIndex();
    sim = Sims.create(index, width, height, 1, Sims.seedOf(seed + ":" + index + ":" + width + "x" + height));
    colours = isLight() ? PAPER.vellum : PAPER.ink;
    paint();
  }

  // One small shape a point: a halo scaled by the
  // flash, a dot, or a short stroke turned to the heading.
  function paint() {
    if (!sim) return;
    context.clearRect(0, 0, width, height);
    const turns = sim.turns, tau = Math.PI * 2;
    for (let i = 0; i < sim.count; i++) {
      const x = sim.x[i], y = sim.y[i], size = sim.size[i], glow = sim.glow[i];
      context.fillStyle = sim.kind === "motes" && sim.tint[i] < 0.5 ? colours.soft : colours.ink;
      if (glow > 0.05) {
        context.globalAlpha = 0.13 * glow;
        context.beginPath(); context.arc(x, y, 15.5 * (0.3 + 0.7 * glow), 0, tau); context.fill();
      }
      context.globalAlpha = Math.max(0, Math.min(1, sim.alpha[i]));
      const length = sim.length[i];
      if (length > 0) {
        const angle = turns ? sim.angle[i] / 57.29578 : 0, cos = Math.cos(angle), sin = Math.sin(angle);
        context.strokeStyle = context.fillStyle; context.lineWidth = size * 2; context.lineCap = "round";
        context.beginPath(); context.moveTo(x - cos * (length - size), y - sin * (length - size)); context.lineTo(x - cos * size, y - sin * size); context.stroke();
      } else {
        context.beginPath(); context.arc(x, y, size, 0, tau); context.fill();
      }
    }
    context.globalAlpha = 1;
  }

  function tick(now) {
    frame = 0;
    if (!running) return;
    const interval = sim ? Math.max(33, sim.interval) : 33;
    if (sim && now - last >= interval) {
      sim.step(Math.max(1, Math.min(100, last ? now - last : interval)));
      last = now;
      paint();
    }
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    const should = !document.hidden && !isStill() && settings.field !== "still" && !!sim && canvas.isConnected;
    if (should === running) return;
    running = should;
    last = 0;
    if (running) frame = requestAnimationFrame(tick);
    else if (frame) { cancelAnimationFrame(frame); frame = 0; }
  }

  let resize = 0;
  const onResize = () => { clearTimeout(resize); resize = setTimeout(() => { build(); sync(); }, 140); };
  window.addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", sync);
  build(); sync();
  return {
    rebuild: () => { build(); sync(); },
    stop: () => {
      running = false;
      if (frame) cancelAnimationFrame(frame);
      clearTimeout(resize);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", sync);
    },
    state: () => ({ running: running, count: sim ? sim.count : 0, kind: sim ? sim.kind : "" })
  };
}

// ---- The splash ------------------------------------------------------------
export function mountSplash(el) {
  const tr = view.tr, today = M.dateKey(new Date());
  if (settings.lastSplash !== today) { settings.lastSplash = today; saveSettings(); }
  const fixed = Sims.SIMS.findIndex((sim) => sim.key === settings.field);
  let index = fixed >= 0 ? fixed : Sims.seedOf(today) % Sims.SIMS.length;
  let reading = null, alive = true;

  el.innerHTML = '<canvas aria-hidden="true"></canvas><div class="veil"></div><div class="sp-col">' +
    '<div class="sp-top"><div class="eyebrow">Verse of the day</div><button type="button" class="pill-hit" data-pill aria-label="Language and translation">' + pillHtml(view.tid) + "</button></div>" +
    '<div class="sp-words" id="sp-words"></div>' +
    '<div class="sp-acts"><button type="button" class="btn solid" data-enter>Enter the reader ' + icon("arrow", 17) + "</button>" +
    '<div><button type="button" data-context>Read in context</button><i></i><button type="button" data-another>Another verse</button></div></div>' +
    '<div class="sp-foot"><div><div class="line" id="sp-line"></div><div class="eyebrow"><span class="accent">—</span> <span id="sp-name"></span></div></div>' +
    '<div class="sp-pick" role="group" aria-label="Background">' + Sims.SIMS.map((sim, at) => '<button type="button" data-sim="' + at + '" aria-label="' + esc(sim.name) + '"><span>0' + (at + 1) + "</span></button>").join("") + "</div></div></div>";
  const canvas = $("canvas", el);
  const sky = field(canvas, () => index, today);
  el.field = sky;

  function caption() {
    const sim = Sims.SIMS[index];
    $("#sp-line", el).textContent = sim.line;
    $("#sp-name", el).textContent = sim.name;
    el.querySelectorAll("[data-sim]").forEach((node) => node.setAttribute("aria-pressed", +node.dataset.sim === index ? "true" : "false"));
  }
  function words() {
    const node = $("#sp-words", el);
    if (!reading) { node.innerHTML = sigil(64); return; }
    const length = reading.text.length;
    const size = length > 330 ? "xl" : (length > 220 ? "l" : (length > 120 ? "m" : ""));
    node.style.animation = "none"; void node.offsetWidth; node.style.animation = "";
    node.innerHTML = sigil(64) + '<div class="eyebrow" style="margin-top: 22px">' + esc(longDate(reading.date || today)) + "</div>" +
      '<div class="sp-text ' + size + '" dir="' + (M.isRtl(view.tid) ? "rtl" : "ltr") + '">' + esc(reading.text) + "</div>" +
      '<div class="sp-ref" dir="' + (M.isRtl(view.tid) ? "rtl" : "ltr") + '"><span class="accent">—</span> ' + esc(reading.reference) + "</div>" +
      '<div class="eyebrow" style="margin-top: 8px">' + esc(view.tr.name) + "</div>";
  }
  caption(); words();
  todaysReading(tr).then((result) => { if (alive) { reading = result; words(); } }).catch(() => {});

  el.addEventListener("click", (event) => {
    const target = event.target;
    if (target.closest("[data-enter]")) return closeSheets();
    if (target.closest("[data-pill]")) return openSheet("translation", { from: "today" });
    if (target.closest("[data-context]")) {
      if (reading) go({ tid: view.tid, book: reading.book, chapter: reading.chapter, verse: reading.verse, end: reading.end });
      return;
    }
    if (target.closest("[data-another]")) {
      anotherReading(tr, reading).then((result) => { if (alive && result) { reading = result; words(); } }).catch(() => {});
      return;
    }
    const pick = target.closest("[data-sim]");
    if (pick) { index = +pick.dataset.sim; caption(); sky.rebuild(); }
  });
  const repaint = () => { if (alive) sky.rebuild(); };
  onAppearance(repaint);
  return { cleanup: () => { alive = false; sky.stop(); } };
}
