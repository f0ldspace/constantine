// The share card and its editor. The card is shown large, and beside it (under
// it on a phone) a tray of controls in sections: the Card itself, and for a
// card on the reader's own artwork its Text, Style and Picture. Every change
// is drawn at once on the same canvas that is shared, so the picture saved is
// the picture seen. What is chosen is kept with the picture (art.js), and the
// choices of type and colour are remembered for the next picture added.
//
// This module and share.js are fetched when the share sheet is first opened
// (sheets.js), so the reader pays nothing for them on the way to a chapter.
import { M, $, $$, esc, icon, settings, saveSettings, isPlain, langOf, toast, copyText } from "./core.js";
import { view, closeSheets, backSheet, selection, selectionLabel, selectionText, linkTo, here } from "./app.js";
import { drawCard, paintCard, cardBlob, artFrame, needFont, SHAPES, FACES } from "./share.js";
import * as Art from "./art.js";

function chip(label, on, attrs) {
  return '<button type="button" class="chip' + (on ? " on" : "") + '" aria-pressed="' + (on ? "true" : "false") + '" ' + (attrs || "") + ">" + esc(label) + "</button>";
}
const TABS = [["card", "Card"], ["text", "Text"], ["style", "Style"], ["picture", "Picture"]];
const INKS = [["#ffffff", "White"], ["#f7f1e4", "Warm cream"], ["#e6c98a", "Parchment gold"], ["#1b1611", "Soft black"], ["#8f1d18", "Deep red"]];
const PIC_FILTERS = [["none", "None", ""], ["warm", "Warm", "sepia(0.28) saturate(1.25)"], ["mono", "Mono", "grayscale(1)"], ["sepia", "Sepia", "sepia(0.85)"], ["faded", "Faded", "contrast(0.78) brightness(1.12) saturate(0.8)"]];
const signed = (value, unit) => (value > 0 ? "+" : value < 0 ? "−" : "") + Math.abs(Math.round(value)) + (unit || "");
let shareTab = "card";

export function share(body) {
  const numbers = selection();
  const label = selectionLabel(numbers), text = selectionText(numbers), lang = langOf(view.tid), plain = isPlain(lang);
  const place = Object.assign(here(), { verse: numbers[0], end: numbers[numbers.length - 1] });
  // The reader's pictures: `arts` is null until they have been read from the
  // device, `art` is the one in use and `picture` its decoded image.
  let arts = null, art = null, picture = null, busy = false, gone = false;
  const onArt = () => settings.paper === "art";
  const editing = () => onArt() && !!(art && picture);
  const card = (hold) => ({
    text: text, reference: label, name: view.tr.name, abbrev: M.translationAbbrev(view.tid), lang: lang, rtl: M.isRtl(view.tid), shape: settings.shape, paper: settings.paper,
    art: editing() ? { image: picture, look: art.look } : null, hold: !!hold
  });
  const canvas = () => $("#card", body);
  const info = () => (canvas() && canvas().artInfo) || {};

  // ---- The controls
  const opt = (name, labelText, items, current) => '<div class="opt"><div class="eyebrow">' + labelText + "</div><div>" +
    items.map((item) => chip(item[1], item[0] === current, 'data-opt="' + name + '" data-value="' + item[0] + '" data-f="' + name + ":" + item[0] + '"')).join("") + "</div></div>";
  const group = (name, labelText, items, current, note) => '<div class="ctl"><div class="ctl-top"><span class="eyebrow">' + labelText + "</span>" + (note ? '<span class="ctl-val">' + esc(note) + "</span>" : "") + '</div><div class="ctl-chips" role="group" aria-label="' + labelText + '">' +
    items.map((item) => chip(item[1], item[0] === current, 'data-opt="' + name + '" data-value="' + item[0] + '" data-f="' + name + ":" + item[0] + '"')).join("") + "</div></div>";
  const flip = (name, labelText, on) => '<div class="opt"><div class="eyebrow" id="t-' + name + '">' + labelText + '</div><button type="button" class="toggle" role="switch" data-flip="' + name + '" data-f="flip:' + name +
    '" aria-checked="' + (on ? "true" : "false") + '" aria-labelledby="t-' + name + '"></button></div>';
  // The sliders: their range, how the look is read and written through them,
  // and how the value reads. `auto` is true while the card chooses for itself.
  const SL = {
    scale: { label: "Size", min: 40, max: 250, get: (l) => l.scale * 100, set: (l, v) => { l.scale = Math.abs(v - 100) < 1.5 ? 1 : v / 100; }, text: () => Math.round(info().size || 0), auto: (l) => l.scale === 1, free: (l) => { l.scale = 1; }, step: 4 },
    measure: { label: "Width", min: 30, max: 94, get: (l) => l.measure * 100, set: (l, v) => { l.measure = v / 100; }, text: (l) => Math.round(l.measure * 100) + "%" },
    leading: { label: "Line spacing", min: -25, max: 60, get: (l) => l.leading * 100, set: (l, v) => { l.leading = v / 100; }, text: (l) => signed(l.leading * 100, "%") },
    tracking: { label: "Letter spacing", min: -5, max: 25, get: (l) => l.tracking * 100, set: (l, v) => { l.tracking = v / 100; }, text: (l) => signed(l.tracking * 100) },
    refSize: { label: "Reference size", min: 60, max: 180, get: (l) => l.refSize * 100, set: (l, v) => { l.refSize = Math.abs(v - 100) < 3 ? 1 : v / 100; }, text: (l) => Math.round(l.refSize * 100) + "%" },
    shadow: { label: "Shadow", min: 0, max: 100, get: (l) => l.shadow < 0 ? info().shadow || 0 : l.shadow, set: (l, v) => { l.shadow = v; }, text: (l) => Math.round(l.shadow < 0 ? info().shadow || 0 : l.shadow), auto: (l) => l.shadow < 0, free: (l) => { l.shadow = -1; } },
    shadowSoft: { label: "Softness", min: 0, max: 100, get: (l) => l.shadowSoft, set: (l, v) => { l.shadowSoft = v; }, text: (l) => Math.round(l.shadowSoft) },
    veil: { label: "Depth", min: 0, max: 100, get: (l) => l.veil < 0 ? info().veil || 0 : l.veil, set: (l, v) => { l.veil = v; }, text: (l) => Math.round(l.veil < 0 ? info().veil || 0 : l.veil), auto: (l) => l.veil < 0, free: (l) => { l.veil = -1; } },
    zoom: { label: "Zoom", min: 100, max: 300, get: (l) => l.zoom * 100, set: (l, v) => { l.zoom = v / 100; }, text: (l) => l.zoom.toFixed(2).replace(/0$/, "") + "×" },
    bright: { label: "Brightness", min: -100, max: 100, get: (l) => l.bright, set: (l, v) => { l.bright = Math.abs(v) < 3 ? 0 : v; }, text: (l) => signed(l.bright) },
    contrast: { label: "Contrast", min: -100, max: 100, get: (l) => l.contrast, set: (l, v) => { l.contrast = Math.abs(v) < 3 ? 0 : v; }, text: (l) => signed(l.contrast) },
    sat: { label: "Saturation", min: -100, max: 100, get: (l) => l.sat, set: (l, v) => { l.sat = Math.abs(v) < 3 ? 0 : v; }, text: (l) => signed(l.sat) },
    blur: { label: "Blur behind the words", min: 0, max: 100, get: (l) => l.blur, set: (l, v) => { l.blur = v; }, text: (l) => Math.round(l.blur) }
  };
  const share100 = (def, value) => Math.min(100, Math.max(0, (value - def.min) / (def.max - def.min) * 100));
  function slider(key) {
    const def = SL[key], look = art.look, value = def.get(look), free = def.auto && def.auto(look);
    const stepper = (by, name) => '<button type="button" class="stp" data-nudge="' + key + '" data-by="' + by + '" data-f="step:' + key + by + '" aria-label="' + (by < 0 ? "Smaller" : "Larger") + '">' + icon(name, 16, 1.8) + "</button>";
    return '<div class="ctl" data-ctl="' + key + '"><div class="ctl-top"><label class="eyebrow" for="r-' + key + '">' + def.label + '</label><span class="ctl-val"><output for="r-' + key + '">' + def.text(look) + "</output>" +
      (def.auto ? '<button type="button" class="auto" data-auto="' + key + '" data-f="auto:' + key + '" aria-pressed="' + (free ? "true" : "false") + '" aria-label="' + def.label + ': automatic">Auto</button>' : "") + "</span></div>" +
      '<div class="rng">' + (def.step ? stepper(-def.step, "minus") : "") + '<input type="range" id="r-' + key + '" data-range="' + key + '" data-f="range:' + key + '" min="' + def.min + '" max="' + def.max + '" step="1" value="' + Math.round(value) +
      '" style="--at: ' + share100(def, value) + '%">' + (def.step ? stepper(def.step, "plus") : "") + "</div></div>";
  }
  const reset = (part) => '<button type="button" class="reset" data-reset="' + part + '" data-f="reset:' + part + '"' + (Art.PARTS[part].every((key) => art.look[key] === Art.LOOK[key]) ? " disabled" : "") + ">" + icon("back", 14) + "Reset to automatic</button>";

  function cardTab() {
    let html = opt("shape", "Shape", [["portrait", "Portrait"], ["square", "Square"], ["story", "Story"]], settings.shape) +
      opt("paper", "Paper", [["vellum", "Vellum"], ["ink", "Ink"], ["art", "Artwork"]], settings.paper);
    if (!onArt()) return html;
    const tiles = (arts || []).map((row) => '<div class="tile' + (art && row.id === art.id ? " on" : "") + '"><button type="button" data-art="' + row.id + '" data-f="art:' + row.id + '" aria-pressed="' + (art && row.id === art.id ? "true" : "false") +
      '" aria-label="Use this picture"><img src="' + Art.thumbUrl(row) + '" alt="" draggable="false"></button>' +
      (art && row.id === art.id ? '<button type="button" class="rm" data-art-remove="' + row.id + '" aria-label="Remove this picture">' + icon("close", 13, 2) + "</button>" : "") + "</div>").join("");
    return html + '<div class="strip" data-nopull><button type="button" class="tile add" data-art-add data-f="art:add" aria-label="Add a picture">' + icon("image", 20) + "<span>Add</span></button>" + tiles + "</div>" +
      '<p class="quiet artnote">Your pictures stay on this device. Nothing is uploaded.</p>';
  }
  function textTab() {
    const look = art.look, now = info(), face = FACES.find((item) => item.id === look.face) || FACES[0];
    const align = look.align === "auto" ? now.align || "justify" : look.align;
    return (plain ? '<p class="quiet ctl-note">' + esc(M.languageMeta(lang).name) + " is set in its own script’s face. The typefaces are for Latin and Cyrillic.</p>"
      : '<div class="ctl"><div class="ctl-top"><span class="eyebrow">Typeface</span><span class="ctl-val">' + face.name + " " + face.kind + '</span></div><div class="faces" data-nopull role="group" aria-label="Typeface">' +
        FACES.map((item) => '<button type="button" class="face" data-opt="face" data-value="' + item.id + '" data-f="face:' + item.id + '" aria-pressed="' + (item.id === face.id ? "true" : "false") + '" aria-label="' + item.name + " " + item.kind +
          "\"><b style='font: " + item.style + " 27px " + (item.sample ? item.sample + ", " : "") + item.family + "'>Ag</b><span>" + item.name + "</span><i>" + item.kind + "</i></button>").join("") + "</div></div>") +
      slider("scale") + slider("measure") +
      '<div class="opt"><div class="eyebrow">Align</div><div class="seg icons" role="group" aria-label="Alignment">' + [["left", "Left", "left4"], ["center", "Centre", "center4"], ["right", "Right", "right4"], ["justify", "Justified", "justify4"]].map((item) =>
        '<button type="button" data-opt="align" data-value="' + item[0] + '" data-f="align:' + item[0] + '" aria-pressed="' + (item[0] === align ? "true" : "false") + '" aria-label="' + item[1] + '" title="' + item[1] + '">' + icon(item[2], 20) + "</button>").join("") + "</div></div>" +
      group("place", "Position", [["auto", "Auto"], ["top", "Top"], ["middle", "Middle"], ["bottom", "Bottom"]].concat(look.place === "free" ? [["free", "By hand"]] : []), look.place, look.place === "free" ? "" : "or drag the words") +
      slider("leading") + (now.tracks === false ? "" : slider("tracking")) +
      flip("abbrev", "Translation’s initials", look.abbrev !== false) + (plain ? "" : flip("quotes", "Quotation marks", look.quotes !== false)) +
      slider("refSize") + reset("text");
  }
  function styleTab() {
    const look = art.look, custom = look.colour && !INKS.some((item) => item[0] === look.colour);
    const sw = (value, name, on, extra) => '<button type="button" class="sw' + (extra || "") + '" data-colour="' + value + '" data-f="colour:' + value + '" aria-pressed="' + (on ? "true" : "false") + '" aria-label="' + name + '" title="' + name + '"' +
      (value ? ' style="--c: ' + value + '"' : "") + "></button>";
    return '<div class="ctl"><div class="ctl-top"><span class="eyebrow">Colour</span><span class="ctl-val">' + (look.colour ? (INKS.find((item) => item[0] === look.colour) || ["", "Your own"])[1] : look.tone === "auto" ? "Automatic" : look.tone === "dark" ? "Dark" : "Light") +
      '</span></div><div class="swatches" role="group" aria-label="Text colour">' + sw("", "Automatic", !look.colour && look.tone === "auto", " self") +
      INKS.map((item) => sw(item[0], item[1], look.colour === item[0] || (!look.colour && ((look.tone === "light" && item[0] === "#f7f1e4") || (look.tone === "dark" && item[0] === "#1b1611"))))).join("") +
      '<label class="sw own' + (custom ? " on" : "") + '"' + (custom ? ' style="--c: ' + esc(look.colour) + '"' : "") + ' title="Your own colour"><input type="color" data-pick data-f="pick" aria-label="Your own colour" value="' + esc(look.colour || "#f7f1e4") + '"></label></div></div>' +
      slider("shadow") + slider("shadowSoft") +
      '<h4 class="ctl-sec">Behind the words</h4>' +
      group("veilShape", "Darkening", [["glow", "Glow"], ["band", "Band"], ["vignette", "Vignette"], ["whole", "Whole"]], look.veilShape) +
      slider("veil") +
      group("veilColour", "Its colour", [["auto", "Auto"], ["dark", "Dark"], ["light", "Light"], ["match", "Picture’s own"]], look.veilColour) + reset("style");
  }
  function pictureTab() {
    const look = art.look, thumb = Art.thumbUrl(art);
    return slider("zoom") + slider("bright") + slider("contrast") + slider("sat") +
      '<div class="ctl"><div class="ctl-top"><span class="eyebrow">Filter</span></div><div class="filters" data-nopull role="group" aria-label="Filter">' + PIC_FILTERS.map((item) =>
        '<button type="button" class="filt" data-opt="filter" data-value="' + item[0] + '" data-f="filter:' + item[0] + '" aria-pressed="' + (item[0] === look.filter ? "true" : "false") + '"><img src="' + thumb + '" alt="" draggable="false"' +
        (item[2] ? ' style="filter: ' + item[2] + '"' : "") + "><span>" + item[1] + "</span></button>").join("") + "</div></div>" +
      slider("blur") + flip("dove", "The dove", look.dove !== false) + reset("picture") +
      '<p class="quiet artnote">Drag the picture to place it; pinch or scroll to zoom.</p>';
  }
  const tabHtml = () => !editing() || shareTab === "card" ? cardTab() : shareTab === "text" ? textTab() : shareTab === "style" ? styleTab() : pictureTab();

  function stage() {
    if (!onArt() || editing()) return '<div class="ed-stage"><div class="ed-frame"><canvas id="card" role="img" aria-label="' + esc(label) + '"></canvas>' +
      (editing() ? '<i class="ed-guide gx" hidden></i><i class="ed-guide gy" hidden></i><div class="ed-box" tabindex="0" role="group" aria-label="The words on the card. Drag to move them, or use the arrow keys; plus and minus change their size.">' +
        '<span class="ed-h wide" data-h="measure" aria-hidden="true"></span><span class="ed-h size" data-h="scale" aria-hidden="true"></span></div>' : "") +
      '</div><p class="ed-warn" role="status" hidden>May be hard to read</p></div>';
    if (arts === null || art || busy) return '<div class="ed-stage"><div class="artwait" role="status">' + (busy ? "Preparing the picture…" : "") + "</div></div>";
    return '<div class="ed-stage"><button type="button" class="artdrop" data-art-add>' + icon("image", 26, 1.3) +
      "<b>Set the verse on a painting</b><span>Choose a painting or a photograph of your own, drop one here, or paste it.</span><i>Choose a picture</i></button></div>";
  }
  function draw() {
    const ready = !onArt() || editing();
    if (!editing()) shareTab = "card";
    body.innerHTML = '<div class="ed' + (editing() ? " art" : "") + '">' + stage() + '<div class="ed-side">' +
      '<div class="ed-head"><button type="button" class="back" data-back>' + icon("left", 18) + "Verse</button><h2>Share</h2>" +
      (editing() ? '<button type="button" class="x" data-undo aria-label="Undo" title="Undo (Ctrl+Z)">' + icon("undo", 19) + '</button><button type="button" class="x" data-redo aria-label="Redo" title="Redo (Ctrl+Shift+Z)">' + icon("redo", 19) + "</button>" : "") +
      '<button type="button" class="x" data-close aria-label="Close">' + icon("close", 20) + "</button></div>" +
      (editing() ? '<div class="ed-tabs" role="tablist" aria-label="What to change">' + TABS.map((item) => '<button type="button" role="tab" id="tab-' + item[0] + '" data-tab="' + item[0] + '" aria-selected="' + (item[0] === shareTab ? "true" : "false") +
        '" aria-controls="tray" tabindex="' + (item[0] === shareTab ? "0" : "-1") + '">' + item[1] + "</button>").join("") + "</div>" : "") +
      '<div class="ed-tray" id="tray" data-nopull' + (editing() ? ' role="tabpanel" aria-labelledby="tab-' + shareTab + '"' : "") + "></div>" +
      '<input type="file" id="artfile" accept="image/*" multiple hidden>' +
      '<div class="ed-foot"><button type="button" class="btn solid" data-do="share"' + (ready ? "" : " disabled") + ">" + icon("share", 18) + " Share image</button>" +
      '<button type="button" class="btn" data-do="save"' + (ready ? "" : " disabled") + ">" + icon("image", 17) + ' Save</button><button type="button" class="btn" data-do="copy">' + icon("copy", 17) + " Copy text</button></div></div></div>";
    fit();
    if (canvas()) drawCard(canvas(), card(), sync);
    if (editing()) { needFont("samples"); gestures(canvas()); boxGestures($(".ed-box", body), canvas()); }
    tray();
    watch();
    $("#artfile", body).addEventListener("change", (event) => { addFiles(Array.from(event.target.files || [])); event.target.value = ""; });
  }
  // The tray alone, keeping its place and the control in hand.
  function tray() {
    const node = $(".ed-tray", body);
    if (!node) return;
    const top = node.scrollTop, held = document.activeElement && node.contains(document.activeElement) ? document.activeElement.dataset.f : "";
    node.innerHTML = '<div class="ed-pane">' + tabHtml() + "</div>";
    node.scrollTop = top;
    if (held) { const again = $('[data-f="' + held + '"]', node); if (again) again.focus({ preventScroll: true }); }
    $$(".ed-tabs [role=tab]", body).forEach((item) => { const on = item.dataset.tab === shareTab; item.setAttribute("aria-selected", on ? "true" : "false"); item.tabIndex = on ? 0 : -1; });
    node.setAttribute("aria-labelledby", "tab-" + shareTab);
    sync();
  }
  // After a drawing: what the card chose shows in the automatic controls, the
  // box lies over the words, and a card that is hard to read says so.
  function sync() {
    if (gone) return;
    const now = info(), look = art && art.look;
    if (look && editing()) {
      $$(".ctl[data-ctl]", body).forEach((node) => {
        const def = SL[node.dataset.ctl], input = $("input", node), free = !!(def.auto && def.auto(look));
        $("output", node).textContent = def.text(look);
        if (document.activeElement !== input || free) { const value = def.get(look); input.value = Math.round(value); input.style.setProperty("--at", share100(def, value) + "%"); }
        else input.style.setProperty("--at", share100(def, +input.value) + "%");
        const auto = $(".auto", node);
        if (auto) auto.setAttribute("aria-pressed", free ? "true" : "false");
        node.classList.toggle("free", free);
      });
      $$("[data-reset]", body).forEach((node) => { node.disabled = Art.PARTS[node.dataset.reset].every((key) => look[key] === Art.LOOK[key]); });
    }
    const box = $(".ed-box", body);
    if (box && now.box) {
      box.style.left = now.box[0] / now.width * 100 + "%"; box.style.top = now.box[1] / now.height * 100 + "%";
      box.style.width = (now.box[2] - now.box[0]) / now.width * 100 + "%"; box.style.height = (now.box[3] - now.box[1]) / now.height * 100 + "%";
    }
    const warn = $(".ed-warn", body);
    if (warn && now.contrast !== null && now.contrast !== undefined) warn.hidden = !(editing() && now.contrast < 3);
    const undo = $("[data-undo]", body), redo = $("[data-redo]", body);
    if (undo) { undo.disabled = at <= 0; redo.disabled = at >= past.length - 1; }
  }
  // The card as large as the stage allows, whatever its shape.
  function fit() {
    const stageEl = $(".ed-stage", body), frame = $(".ed-frame", body);
    if (!stageEl || !frame) return;
    const size = SHAPES[settings.shape] || SHAPES.portrait, edge = stageEl.clientWidth > 520 ? 36 : 18;
    const k = Math.min((stageEl.clientWidth - edge * 2) / size[0], (stageEl.clientHeight - edge * 2) / size[1]);
    if (!(k > 0)) return;
    frame.style.width = Math.floor(size[0] * k) + "px"; frame.style.height = Math.floor(size[1] * k) + "px";
  }
  let watcher = null;
  function watch() {
    if (watcher) watcher.disconnect();
    const stageEl = $(".ed-stage", body);
    if (!stageEl || !window.ResizeObserver) return;
    watcher = new ResizeObserver(fit);
    watcher.observe(stageEl);
  }
  function redraw() { if (!gone) draw(); }

  // ---- The reader's pictures
  async function use(row) {
    flush();
    art = row || null; picture = null;
    settings.art = row ? row.id : "";
    saveSettings();
    begin();
    if (row) {
      redraw();
      try { const image = await Art.image(row); if (art === row) picture = image; }
      catch (error) { if (art === row) { art = null; toast("That picture could not be opened"); } }
    }
    redraw();
  }
  async function addFiles(files) {
    files = files.filter((file) => /^image\//.test(file.type) || !file.type);
    if (!files.length || gone) return;
    if (!onArt()) { settings.paper = "art"; saveSettings(); }
    busy = true; redraw();
    let added = null, failed = 0;
    for (const file of files.slice(0, 12)) {
      try { added = await Art.add(file, settings.artStyle); (arts || (arts = [])).unshift(added); } catch (error) { failed++; }
    }
    busy = false;
    if (failed) toast(failed === files.length ? "That file could not be read as a picture" : "Some files could not be read as pictures");
    if (added) await use(added); else redraw();
  }
  async function removeArt(id) {
    await Art.remove(id);
    arts = (arts || []).filter((row) => row.id !== id);
    if (art && art.id === id) await use(arts[0] || null); else redraw();
  }

  // ---- Changing the look. While a slider or a finger is moving, the card is
  // drawn once a frame with its automatic choices held still; when it is let
  // go the card is drawn in full, the change joins the history, and the look
  // is saved with the picture.
  let frameAsked = 0, saving = 0, unsaved = null, past = [], at = -1;
  function repaint() {
    if (frameAsked) return;
    frameAsked = requestAnimationFrame(() => { frameAsked = 0; if (canvas() && editing()) { paintCard(canvas(), card(true)); sync(); } });
  }
  function settle() {
    cancelAnimationFrame(frameAsked); frameAsked = 0;
    if (canvas() && editing()) paintCard(canvas(), card());
    commit();
    sync();
    clearTimeout(saving);
    unsaved = art;
    saving = setTimeout(flush, 400);
  }
  function flush() {
    clearTimeout(saving);
    if (!unsaved) return;
    Art.saveLook(unsaved);
    settings.artStyle = Object.fromEntries(Art.STYLE.map((key) => [key, unsaved.look[key]]));
    saveSettings();
    unsaved = null;
  }
  function begin() { past = art ? [JSON.stringify(art.look)] : []; at = past.length - 1; }
  function commit() {
    if (!art) return;
    const now = JSON.stringify(art.look);
    if (now === past[at]) return;
    past = past.slice(Math.max(0, at - 78), at + 1);
    past.push(now); at = past.length - 1;
  }
  function travel(by) {
    if (!editing() || at + by < 0 || at + by >= past.length) return;
    at += by;
    Object.assign(art.look, Art.LOOK, JSON.parse(past[at]));
    drawCard(canvas(), card(), sync);
    tray();
    clearTimeout(saving); unsaved = art; saving = setTimeout(flush, 400);
  }
  // A choice made at a stroke: a chip, a switch, a swatch.
  function chose(faces) {
    if (faces) drawCard(canvas(), card(), sync);
    settle();
    tray();
  }
  function setZoom(value) {
    if (!art) return;
    art.look.zoom = Math.min(3, Math.max(1, value));
    repaint();
  }
  // Drag the picture to move it; pinch or wheel to zoom.
  function gestures(el) {
    const fingers = new Map();
    let spread = 0, wheeling = 0;
    const moveBy = (dx, dy) => {
      const k = el.width / el.getBoundingClientRect().width, size = Art.sizeOf(picture), frame = artFrame(el.width, el.height, size[0], size[1], art.look);
      if (frame.w > el.width + 1) art.look.fx = Math.min(1, Math.max(0, art.look.fx - dx * k / (frame.w - el.width)));
      if (frame.h > el.height + 1) art.look.fy = Math.min(1, Math.max(0, art.look.fy - dy * k / (frame.h - el.height)));
      repaint();
    };
    const gap = () => { const p = Array.from(fingers.values()); return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); };
    el.addEventListener("pointerdown", (event) => {
      if (!editing()) return;
      try { el.setPointerCapture(event.pointerId); } catch (error) { /* not capturable */ }
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (fingers.size === 2) spread = gap();
      el.classList.add("held");
      const box = $(".ed-box", body);
      if (box) box.classList.remove("sel");
    });
    el.addEventListener("pointermove", (event) => {
      const was = fingers.get(event.pointerId);
      if (!was || !editing()) return;
      const now = { x: event.clientX, y: event.clientY };
      fingers.set(event.pointerId, now);
      if (fingers.size === 1) moveBy(now.x - was.x, now.y - was.y);
      else if (fingers.size === 2) {
        const next = gap();
        if (spread > 0) setZoom(art.look.zoom * next / spread);
        spread = next;
        moveBy((now.x - was.x) / 2, (now.y - was.y) / 2);
      }
    });
    const lift = (event) => {
      if (!fingers.delete(event.pointerId)) return;
      if (!fingers.size) { el.classList.remove("held"); settle(); }
    };
    el.addEventListener("pointerup", lift);
    el.addEventListener("pointercancel", lift);
    el.parentNode.addEventListener("wheel", (event) => {
      if (!editing()) return;
      event.preventDefault();
      setZoom(art.look.zoom * Math.exp(-event.deltaY * (event.deltaMode ? 0.05 : 0.0016)));
      clearTimeout(wheeling);
      wheeling = setTimeout(settle, 220);
    }, { passive: false });
  }
  // The words' box: drag it to place the words, with a gentle pull to the
  // centre line and the thirds; drag its corner (or pinch it) for their size,
  // and its side for the length of the line.
  const SNAP = 0.014;
  function moveWords(x, y, snap) {
    const now = info(), look = art.look, guideV = $(".ed-guide.gx", body), guideH = $(".ed-guide.gy", body);
    const bw = (now.box[2] - now.box[0]) / now.width, bh = (now.box[3] - now.box[1]) / now.height;
    let sx = null, sy = null;
    if (snap) {
      for (const line of bw < 0.62 ? [0.5, 1 / 3, 2 / 3] : [0.5]) if (sx === null && Math.abs(x - line) < SNAP) sx = line;
      for (const line of [0.5, 1 / 3, 2 / 3]) if (sy === null && Math.abs(y - line) < SNAP) sy = line;
    }
    look.place = "free";
    look.x = Math.min(1 - bw / 2, Math.max(bw / 2, sx === null ? x : sx));
    look.y = bh < 0.96 ? Math.min(0.98 - bh / 2, Math.max(0.02 + bh / 2, sy === null ? y : sy)) : 0.5;
    if (guideV) { guideV.hidden = sx === null; if (sx !== null) guideV.style.left = sx * 100 + "%"; }
    if (guideH) { guideH.hidden = sy === null; if (sy !== null) guideH.style.top = sy * 100 + "%"; }
    repaint();
  }
  const centreOf = () => { const now = info(); return [(now.box[0] + now.box[2]) / 2 / now.width, (now.box[1] + now.box[3]) / 2 / now.height]; };
  function boxGestures(box, el) {
    const fingers = new Map();
    let mode = "", from = null, spread = 0, moved = false, typing = 0;
    const gap = () => { const p = Array.from(fingers.values()); return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); };
    box.addEventListener("pointerdown", (event) => {
      if (event.button || !editing() || !info().box) return;
      const handle = event.target.closest("[data-h]");
      try { box.setPointerCapture(event.pointerId); } catch (error) { /* not capturable */ }
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      box.classList.add("sel", "held");
      if (fingers.size === 1) {
        const rect = box.getBoundingClientRect(), centre = centreOf();
        mode = handle ? handle.dataset.h : "move"; moved = false;
        from = { x: event.clientX, y: event.clientY, cx: centre[0], cy: centre[1], scale: art.look.scale, measure: art.look.measure, left: rect.left, top: rect.top };
      } else if (fingers.size === 2) { mode = "pinch"; spread = gap(); from.scale = art.look.scale; }
    });
    box.addEventListener("pointermove", (event) => {
      if (!fingers.has(event.pointerId) || !editing()) return;
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const shown = el.getBoundingClientRect(), look = art.look;
      if (mode === "pinch" && fingers.size === 2) { if (spread > 0) look.scale = Math.min(2.5, Math.max(0.4, from.scale * gap() / spread)); moved = true; repaint(); return; }
      const dx = event.clientX - from.x, dy = event.clientY - from.y;
      if (!moved && Math.hypot(dx, dy) < 4) return;
      moved = true;
      if (mode === "move") moveWords(from.cx + dx / shown.width, from.cy + dy / shown.height, !event.altKey);
      else if (mode === "scale") {
        const k = Math.hypot(event.clientX - from.left, event.clientY - from.top) / Math.max(20, Math.hypot(from.x - from.left, from.y - from.top)), next = from.scale * k;
        look.scale = Math.abs(next - 1) < 0.02 ? 1 : Math.min(2.5, Math.max(0.4, next));
        repaint();
      } else if (mode === "measure") { look.measure = Math.min(0.94, Math.max(0.3, from.measure + 2 * dx / shown.width)); repaint(); }
    });
    const lift = (event) => {
      if (!fingers.delete(event.pointerId) || fingers.size) return;
      box.classList.remove("held");
      $$(".ed-guide", body).forEach((guide) => { guide.hidden = true; });
      if (moved) { settle(); tray(); }
      mode = "";
    };
    box.addEventListener("pointerup", lift);
    box.addEventListener("pointercancel", lift);
    box.addEventListener("blur", () => box.classList.remove("sel"));
    box.addEventListener("keydown", (event) => {
      if (!editing() || !info().box || event.ctrlKey || event.metaKey || event.altKey) return;
      const step = event.shiftKey ? 0.05 : 0.01, key = event.key, centre = centreOf(), look = art.look;
      if (key === "ArrowLeft") moveWords(centre[0] - step, centre[1]);
      else if (key === "ArrowRight") moveWords(centre[0] + step, centre[1]);
      else if (key === "ArrowUp") moveWords(centre[0], centre[1] - step);
      else if (key === "ArrowDown") moveWords(centre[0], centre[1] + step);
      else if (key === "+" || key === "=") { look.scale = Math.min(2.5, look.scale + 0.04); repaint(); }
      else if (key === "-" || key === "_") { look.scale = Math.max(0.4, look.scale - 0.04); repaint(); }
      else return;
      event.preventDefault(); event.stopPropagation();
      clearTimeout(typing);
      typing = setTimeout(() => { settle(); tray(); }, 350);
    });
  }

  // Drop a picture anywhere on the sheet, or paste one while it is open.
  const hasFiles = (event) => event.dataTransfer && Array.from(event.dataTransfer.types || []).indexOf("Files") >= 0;
  body.ondragover = ((event) => { if (hasFiles(event)) { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; body.classList.add("dropping"); } });
  body.ondragleave = (event) => { if (!body.contains(event.relatedTarget)) body.classList.remove("dropping"); };
  body.ondrop = ((event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    body.classList.remove("dropping");
    const files = Art.filesIn(event.dataTransfer);
    if (files.length) addFiles(files); else toast("That is not a picture");
  });
  const onPaste = (event) => {
    const files = Art.filesIn(event.clipboardData);
    if (files.length) { event.preventDefault(); addFiles(files); }
  };
  document.addEventListener("paste", onPaste);
  // Undo and redo, wherever the keys are pressed while the editor is open.
  const onKey = (event) => {
    const key = String(event.key).toLowerCase();
    if (!(event.ctrlKey || event.metaKey) || event.altKey || (key !== "z" && key !== "y") || !editing()) return;
    event.preventDefault();
    travel(key === "y" || event.shiftKey ? 1 : -1);
  };
  document.addEventListener("keydown", onKey);

  const fileName = () => label.replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase() + "-" + M.translationAbbrev(view.tid).toLowerCase() + ".png";
  async function saveImage() {
    const blob = await cardBlob(canvas());
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = fileName();
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
    toast("Image saved");
  }
  // A slider moves the card as it goes, and settles when it is let go.
  body.oninput = (event) => {
    const target = event.target;
    if (!editing()) return;
    if (target.dataset.range) { SL[target.dataset.range].set(art.look, +target.value); repaint(); }
    else if (target.matches("[data-pick]")) { art.look.colour = target.value; target.parentNode.style.setProperty("--c", target.value); target.parentNode.classList.add("on"); repaint(); }
  };
  body.onchange = (event) => {
    const target = event.target;
    if (!editing()) return;
    if (target.dataset.range) settle();
    else if (target.matches("[data-pick]")) chose();
  };
  body.onkeydown = (event) => {
    const tabNode = event.target.closest && event.target.closest("[role=tab]");
    if (!tabNode || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
    const all = $$(".ed-tabs [role=tab]", body), next = all[(all.indexOf(tabNode) + (event.key === "ArrowRight" ? 1 : all.length - 1)) % all.length];
    event.preventDefault();
    shareTab = next.dataset.tab; tray(); $(".ed-tray", body).scrollTop = 0; next.focus();
  };
  body.onclick = async (event) => {
    const target = event.target;
    if (target.closest("[data-close]")) return closeSheets();
    if (target.closest("[data-back]")) return backSheet("verse", { v: numbers.join(",") });
    if (target.closest("[data-art-add]")) return $("#artfile", body).click();
    const removal = target.closest("[data-art-remove]"), pick = target.closest("[data-art]");
    if (removal) return removeArt(removal.dataset.artRemove);
    if (pick) { const row = (arts || []).find((item) => item.id === pick.dataset.art); if (row && row !== art) use(row); return; }
    const tabNode = target.closest("[data-tab]");
    if (tabNode) { shareTab = tabNode.dataset.tab; tray(); $(".ed-tray", body).scrollTop = 0; return; }
    if (target.closest("[data-undo]")) return travel(-1);
    if (target.closest("[data-redo]")) return travel(1);
    const option = target.closest("[data-opt]");
    if (option) {
      const name = option.dataset.opt, value = option.dataset.value;
      if (name === "shape" || name === "paper") {
        settings[name] = value; saveSettings();
        if (name === "shape" && canvas()) { fit(); drawCard(canvas(), card(), sync); tray(); }
        else if (!ensure()) redraw();
      } else if (editing() && value !== "free") {
        art.look[name] = value;
        if (name === "place") art.look.x = 0.5;
        chose(name === "face");
      }
      return;
    }
    if (!editing()) { /* only the buttons below */ }
    else if (target.closest("[data-colour]")) { art.look.colour = target.closest("[data-colour]").dataset.colour; art.look.tone = "auto"; return chose(); }
    else if (target.closest("[data-auto]")) { const def = SL[target.closest("[data-auto]").dataset.auto]; if (!def.auto(art.look)) { def.free(art.look); chose(); } return; }
    else if (target.closest("[data-nudge]")) { const node = target.closest("[data-nudge]"), def = SL[node.dataset.nudge]; def.set(art.look, Math.min(def.max, Math.max(def.min, def.get(art.look) + +node.dataset.by))); settle(); return; }
    else if (target.closest("[data-flip]")) { const name = target.closest("[data-flip]").dataset.flip; art.look[name] = art.look[name] === false; return chose(); }
    else if (target.closest("[data-reset]")) { for (const key of Art.PARTS[target.closest("[data-reset]").dataset.reset]) art.look[key] = Art.LOOK[key]; return chose(true); }
    const action = target.closest("[data-do]");
    if (!action || action.disabled) return;
    const words = text + "\n— " + label + " (" + M.translationAbbrev(view.tid) + ")";
    if (action.dataset.do === "copy") {
      toast(await copyText(words + "\n" + linkTo(place)) ? "Copied with a link" : "Could not copy");
    } else if (action.dataset.do === "save") {
      saveImage();
    } else {
      try {
        const file = new File([await cardBlob(canvas())], fileName(), { type: "image/png" });
        if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title: label, text: words });
        else if (navigator.share) await navigator.share({ title: label, text: words, url: linkTo(place) });
        else saveImage();
      } catch (error) { if (error && error.name !== "AbortError") saveImage(); }
    }
  };
  draw();
  // On Artwork, the picture last used (or the newest) is opened when it is wanted.
  function ensure() {
    if (!onArt() || !arts || picture) return false;
    const row = art || arts.find((item) => item.id === settings.art) || arts[0];
    if (!row) return false;
    use(row);
    return true;
  }
  Art.list().catch(() => []).then((rows) => {
    if (gone) return;
    arts = rows;
    if (!ensure() && onArt()) redraw();
  });
  return { cleanup: () => { gone = true; if (watcher) watcher.disconnect(); document.removeEventListener("paste", onPaste); document.removeEventListener("keydown", onKey); clearTimeout(saving); if (unsaved) flush(); } };
}
