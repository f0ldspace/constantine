// What every part of the site shares: the plugin's Model and Emergence (loaded
// by lib/*.js), the saved state, icons, and a few small helpers.
export const M = window.Model;
export const Sims = window.Sims;
export const esc = M.esc;
export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

// ---- Saved state -----------------------------------------------------------
// Everything lives in localStorage on this device, in the shapes the desktop
// plugin writes to its state files: highlights, bookmarks and notes are keyed
// "<book>:<chapter>:<verse>", activity is dates and chapter references only.
function read(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value && typeof value === "object" ? Object.assign(fallback, value) : fallback;
  } catch (error) { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (error) { return false; }
}

export const SIZES = [15, 16.5, 18, 20, 22.5];
export const state = read("bible.state", {
  version: 2, translation: "kjv", home: "", last: { book: "jhn", chapter: 3, verse: 0 },
  highlights: {}, bookmarks: {}, notes: {}, redLetters: false, fontSize: 18, tracking: true, recent: [], searches: []
});
if (!state.home) state.home = state.translation;
for (const key of ["highlights", "bookmarks", "notes"]) if (!state[key] || typeof state[key] !== "object") state[key] = {};
for (const key of ["recent", "searches"]) if (!Array.isArray(state[key])) state[key] = [];
export const settings = read("bible.settings", {
  theme: "system", daily: true, field: "", motion: "auto", lastSplash: "", compare: [], compareMode: "lang", shape: "portrait", paper: "vellum", visits: 0, installHint: false
});
export const activity = read("bible.activity", { version: 2, days: {}, seen: [], books: [] });
export const daily = read("bible.daily", { date: "", book: "", chapter: 0, verse: 0, roll: 0 });
export const save = () => write("bible.state", state);
export const saveSettings = () => write("bible.settings", settings);
export const saveActivity = () => write("bible.activity", activity);
export const saveDaily = () => write("bible.daily", daily);

// One entry per local day and one unique chapter per day, as the plugin keeps it.
export function recordChapter(book, chapter) {
  if (!state.tracking) return;
  const key = book + ":" + chapter, day = M.dateKey(new Date());
  const entry = Object.assign({ c: 0, k: [] }, activity.days[day] || {});
  if (!Array.isArray(entry.k)) entry.k = [];
  if (entry.k.indexOf(key) < 0) entry.k.push(key);
  entry.c = Math.max(entry.c || 0, entry.k.length);
  activity.days[day] = entry;
  if (activity.seen.indexOf(key) < 0) activity.seen.push(key);
  if (activity.books.indexOf(book) < 0) activity.books.push(book);
  saveActivity();
}

// ---- Appearance ------------------------------------------------------------
const lightQuery = window.matchMedia("(prefers-color-scheme: light)");
const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
export function isStill() {
  return settings.motion === "on" || (settings.motion !== "off" && motionQuery.matches);
}
export function isLight() { return document.documentElement.dataset.theme === "light"; }
const appearanceListeners = [];
export function onAppearance(callback) { appearanceListeners.push(callback); }
export function applyAppearance() {
  const root = document.documentElement;
  const theme = settings.theme === "light" || settings.theme === "dark" ? settings.theme : (lightQuery.matches ? "light" : "dark");
  root.dataset.theme = theme;
  // The browser's bars: a chosen theme colours both; otherwise each follows the device.
  $$('meta[name="theme-color"]').forEach((meta) => {
    const light = settings.theme === "light" || (settings.theme !== "dark" && /light/.test(meta.media));
    meta.content = light ? "#f4efe4" : "#0f0e0c";
  });
  root.style.setProperty("--fs", (Number(state.fontSize) || 18) + "px");
  root.classList.toggle("still", isStill());
  appearanceListeners.forEach((callback) => callback());
}
lightQuery.addEventListener("change", applyAppearance);
motionQuery.addEventListener("change", applyAppearance);

// The colours a canvas needs, read from the same tokens the page uses.
export const PAPER = {
  ink: { bg: "#0f0e0c", ink: "#ece6da", soft: "#b9b0a1", faint: "#8a8275", accent: "#eb4034", edge: "#2a2723" },
  vellum: { bg: "#f4efe4", ink: "#211d17", soft: "#4e473c", faint: "#6f6759", accent: "#b2221c", edge: "#d9d0bd" }
};

// ---- Scripts ---------------------------------------------------------------
// Literata sets Latin and Cyrillic and is served from here. The other scripts
// are large, so each comes from Google Fonts the first time it is needed.
const PLAIN = { zh: 1, hi: 1, bn: 1, ar: 1, ur: 1 };
const WEB_FONTS = {
  zh: ["Noto+Serif+SC:wght@400;600"], hi: ["Noto+Serif+Devanagari:wght@400;600"], bn: ["Noto+Serif+Bengali:wght@400;600"],
  ar: ["Noto+Naskh+Arabic:wght@400;500;600"], ur: ["Noto+Nastaliq+Urdu:wght@400;600", "Noto+Naskh+Arabic:wght@400;500;600"]
};
export const SCRIPT_FONT = {
  zh: '"Noto Serif SC", "Noto Serif CJK SC", serif', hi: '"Noto Serif Devanagari", serif', bn: '"Noto Serif Bengali", serif',
  ar: '"Noto Naskh Arabic", serif', ur: '"Noto Nastaliq Urdu", "Noto Naskh Arabic", serif'
};
const asked = {};
function fontLink(key, query) {
  if (asked[key]) return;
  asked[key] = true;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.crossOrigin = "anonymous";
  link.href = "https://fonts.googleapis.com/css2?" + query + "&display=swap";
  document.head.appendChild(link);
}
export function isPlain(lang) { return !!PLAIN[lang]; }
export function needScript(lang) {
  if (WEB_FONTS[lang]) fontLink(lang, WEB_FONTS[lang].map((family) => "family=" + family).join("&"));
}
// The names of the languages and translations in their own scripts: a few
// dozen glyphs, asked for by `text=` so no whole CJK font is fetched for them.
export function needNames() {
  let text = "";
  M.LANGUAGES.forEach((language) => { if (PLAIN[language.code]) text += language.native; });
  M.TRANSLATIONS.forEach((item) => { if (PLAIN[item.language]) text += item.name; });
  const families = ["Noto+Serif+SC", "Noto+Serif+Devanagari", "Noto+Serif+Bengali", "Noto+Naskh+Arabic", "Noto+Nastaliq+Urdu"];
  fontLink("names", families.map((family) => "family=" + family).join("&") + "&text=" + encodeURIComponent(Array.from(new Set(text)).join("")));
}

// ---- Icons (the design's own set) ------------------------------------------
const STAR = "M12 3Q13.7 10.3 19.2 12Q13.7 13.7 12 21Q10.3 13.7 4.8 12Q10.3 10.3 12 3z";
const PATHS = {
  star: '<path d="' + STAR + '" fill="currentColor" stroke="none"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L20 20"/>',
  book: '<path d="M5 4.5h10.5A2.5 2.5 0 0 1 18 7v12.5H7.5A2.5 2.5 0 0 1 5 17z"/><path d="M5 17a2.5 2.5 0 0 1 2.5-2.5H18"/>',
  left: '<path d="M14.5 6l-6 6 6 6"/>', right: '<path d="M9.5 6l6 6-6 6"/>', down: '<path d="M6 9.5l6 6 6-6"/>',
  close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  bookmark: '<path d="M7 4.5h10v15l-5-3.6-5 3.6z"/>',
  note: '<path d="M4.5 19.5l1-4L16 5l3 3L8.5 18.5z"/><path d="M14 7l3 3"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6A1.5 1.5 0 0 0 14 4.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
  share: '<path d="M12 15V4"/><path d="M8 7.5l4-4 4 4"/><path d="M7.5 11h-2v9h13v-9h-2"/>',
  compare: '<rect x="4.5" y="5" width="6" height="14" rx="1.2"/><rect x="13.5" y="5" width="6" height="14" rx="1.2"/>',
  clear: '<circle cx="12" cy="12" r="8"/><path d="M6.5 17.5l11-11"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  image: '<rect x="4.5" y="5.5" width="15" height="13" rx="2"/><path d="M4.5 15.5l4-4 3.5 3.5 2.5-2.5 5 5"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
  keys: '<rect x="3.5" y="6.5" width="17" height="11" rx="2"/><path d="M7 10h.01M10.3 10h.01M13.7 10h.01M17 10h.01M7 13.9h.01M17 13.9h.01M10 13.9h4"/>',
  back: '<path d="M5 5.5v5h5"/><path d="M5.6 10.5A7 7 0 1 1 5 13.5"/>'
};
export function icon(name, size = 22, stroke = 1.6) {
  return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + stroke +
    '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + PATHS[name] + "</svg>";
}
// The morning star inside two rings; the outer ring turns.
export function sigil(size) {
  return '<svg class="sigil" width="' + size + '" height="' + size + '" viewBox="0 0 40 40" fill="none" aria-hidden="true">' +
    '<circle class="turn" cx="20" cy="20" r="19" stroke="currentColor" stroke-opacity="0.3" stroke-width="0.7" stroke-dasharray="1.2 3.2"/>' +
    '<circle cx="20" cy="20" r="13" stroke="currentColor" stroke-opacity="0.5" stroke-width="0.7"/>' +
    '<path d="M20 12Q21.5 18.5 26.4 20Q21.5 21.5 20 28Q18.5 21.5 13.6 20Q18.5 18.5 20 12z" fill="currentColor"/></svg>';
}

// ---- Small things ----------------------------------------------------------
let toastTimer = 0;
export function toast(text) {
  const node = $("#toast");
  node.textContent = text;
  node.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove("show"), 2200);
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (error) { /* older or insecure context */ }
  try {
    const area = document.createElement("textarea");
    area.value = text; area.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(area); area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch (error) { return false; }
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const LONG_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
// "Today", "Yesterday", "Sunday", "2 Dec": when a place was last read.
export function whenLabel(time) {
  if (!time) return "";
  const then = new Date(time), today = M.dayStart(new Date());
  const days = Math.round((today - M.dayStart(then)) / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return DAYS[then.getDay()];
  return then.getDate() + " " + MONTHS[then.getMonth()];
}
export function longDate(key) {
  const parts = String(key || "").split("-");
  let day = parts.length === 3 ? new Date(+parts[0], +parts[1] - 1, +parts[2]) : new Date();
  if (isNaN(day.getTime())) day = new Date();
  return DAYS[day.getDay()] + ", " + day.getDate() + " " + LONG_MONTHS[day.getMonth()];
}

export function langOf(tid) { return M.translationLanguage(tid); }
export function pillHtml(tid) {
  const lang = langOf(tid), meta = M.languageMeta(lang);
  return '<span class="pill"><span class="lang" lang="' + lang + '">' + esc(meta ? meta.native : "English") + '</span><span class="sep">·</span>' +
    '<span class="abbr">' + esc(M.translationAbbrev(tid)) + "</span>" + icon("down", 11) + "</span>";
}
