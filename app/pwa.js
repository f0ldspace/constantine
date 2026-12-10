// Being an app: the offer to install, and the notice that a new version is
// ready. Both are quiet. The offer is a row in Settings and, once, a small
// line on the second visit; neither shows when the site already runs as an app.
import { $, esc, icon, settings, saveSettings } from "./core.js";

// ---- The notice ------------------------------------------------------------
// One small line above the bar, with one thing to tap and a way to wave it off.
let noticeKind = "";
export function showNotice(kind, text, action, run) {
  const node = $("#notice");
  if (!node) return;
  noticeKind = kind;
  node.innerHTML = "<span>" + esc(text) + '</span><button type="button" class="n-act">' + esc(action) + "</button>" +
    '<button type="button" class="n-x" aria-label="Dismiss">' + icon("close", 16) + "</button>";
  node.hidden = false;
  $(".n-act", node).onclick = () => { hideNotice(); run(); };
  $(".n-x", node).onclick = hideNotice;
}
function hideNotice() {
  noticeKind = "";
  const node = $("#notice");
  node.hidden = true;
  node.innerHTML = "";
}

// ---- Installing ------------------------------------------------------------
const standaloneQuery = window.matchMedia("(display-mode: standalone), (display-mode: minimal-ui), (display-mode: window-controls-overlay)");
export function isStandalone() { return standaloneQuery.matches || navigator.standalone === true; }

// Chromium hands over its install prompt; Safari has none, so the reader is
// told where Apple keeps it. Anything else gets no offer at all.
const agent = navigator.userAgent;
const touchMac = /Macintosh/.test(agent) && navigator.maxTouchPoints > 1;
const ios = /iPhone|iPad|iPod/.test(agent) || touchMac;
const macSafari = /Macintosh/.test(agent) && !touchMac && /Safari\//.test(agent) && !/Chrome|Chromium|Edg\/|OPR\/|Firefox/.test(agent) &&
  +(/Version\/(\d+)/.exec(agent) || [0, 0])[1] >= 17;

let prompt = null, onChange = () => {}, openSettings = () => {};
// "prompt", "ios", "mac", or "" when there is nothing to offer.
export function installKind() {
  if (isStandalone()) return "";
  return prompt ? "prompt" : ios ? "ios" : macSafari ? "mac" : "";
}
export async function install() {
  const event = prompt;
  if (!event) return false;
  prompt = null;
  if (noticeKind === "install") hideNotice();
  let accepted = false;
  try { event.prompt(); accepted = (await event.userChoice).outcome === "accepted"; } catch (error) { /* already used */ }
  onChange();
  return accepted;
}

// The hint: once, from the second visit, and only over the open chapter.
const HINTS = {
  prompt: ["Install Bible as an app", "Install"], ios: ["Add Bible to your Home Screen", "How"], mac: ["Add Bible to your Dock", "How"]
};
function hint() {
  const kind = installKind();
  if (!kind || settings.installHint || (settings.visits || 0) < 2 || noticeKind) return;
  if (document.documentElement.classList.contains("locked")) return;
  settings.installHint = true;
  saveSettings();
  showNotice("install", HINTS[kind][0], HINTS[kind][1], kind === "prompt" ? install : openSettings);
}

// `changed` redraws Settings when the offer appears or goes; `settingsOpener`
// shows the reader where the instructions are.
export function watchInstall(changed, settingsOpener) {
  onChange = changed;
  openSettings = settingsOpener;
  try {
    if (!sessionStorage.getItem("bible.visit")) {
      sessionStorage.setItem("bible.visit", "1");
      settings.visits = (settings.visits || 0) + 1;
      saveSettings();
    }
  } catch (error) { /* no session storage: no hint */ }
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    prompt = event;
    onChange();
    setTimeout(hint, 2500);
  });
  window.addEventListener("appinstalled", () => {
    prompt = null;
    if (noticeKind === "install") hideNotice();
    onChange();
  });
  standaloneQuery.addEventListener("change", onChange);
  setTimeout(hint, 4000);
}

// ---- Updating --------------------------------------------------------------
// A new worker waits until the reader says so (see sw.js). The page reloads
// only after that tap, when the new worker has taken over.
export function watchWorker(registration) {
  let asked = false, checked = Date.now();
  const offer = () => {
    if (!registration.waiting || !navigator.serviceWorker.controller) return;
    showNotice("update", "Updated", "Reload", () => {
      asked = true;
      if (registration.waiting) registration.waiting.postMessage({ type: "SKIP_WAITING" });
      setTimeout(() => location.reload(), 4000);
    });
  };
  offer();
  registration.addEventListener("updatefound", () => {
    const worker = registration.installing;
    if (worker) worker.addEventListener("statechange", () => { if (worker.state === "installed") offer(); });
  });
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (asked) location.reload(); });
  // An installed app can stay open for days; look for a new version when it
  // comes back to the front, at most once an hour.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden || Date.now() - checked < 3600000) return;
    checked = Date.now();
    registration.update().catch(() => {});
  });
}
