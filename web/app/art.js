// The reader's own artwork for the share card: paintings and photographs they
// add, kept in IndexedDB on this device and nowhere else. A picture is scaled
// down once (long edge 2400 px) and stored as a JPEG with a small thumbnail and
// its "look": where it is cropped and how the words sit on it.
const DB = "bible-art", STORE = "art", LONG = 2400, THUMB = 224;
export const LOOK = { fx: 0.5, fy: 0.5, zoom: 1, place: "auto", tone: "auto" };

// Where IndexedDB is refused (some private windows), pictures last the visit.
const memory = new Map();
let opening = null, broken = false;
function open() {
  if (broken || !window.indexedDB) return Promise.reject(new Error("no store"));
  return opening || (opening = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = request.onblocked = () => reject(request.error || new Error("no store"));
  }).catch((error) => { broken = true; throw error; }));
}
function run(mode, work) {
  return open().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode), request = work(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(request && request.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  }));
}

// Every picture, newest first.
export async function list() {
  let rows;
  try { rows = await run("readonly", (store) => store.getAll()); } catch (error) { rows = Array.from(memory.values()); }
  return rows.map((row) => Object.assign(row, { look: Object.assign({}, LOOK, row.look) })).sort((a, b) => b.at - a.at);
}
async function put(row) {
  memory.set(row.id, row);
  try { await run("readwrite", (store) => store.put(row)); memory.delete(row.id); } catch (error) { /* kept in memory */ }
}
export function saveLook(row) { return put(row); }
export async function remove(id) {
  memory.delete(id);
  images.delete(id);
  const url = urls.get(id);
  if (url) { URL.revokeObjectURL(url); urls.delete(id); }
  try { await run("readwrite", (store) => store.delete(id)); } catch (error) { /* it was only in memory */ }
}

async function decode(blob) {
  if (window.createImageBitmap) {
    try { return await createImageBitmap(blob, { imageOrientation: "from-image" }); } catch (error) { /* try the element */ }
  }
  const url = URL.createObjectURL(blob), image = new Image();
  try { image.src = url; await image.decode(); } finally { URL.revokeObjectURL(url); }
  return image;
}
export function sizeOf(image) { return [image.naturalWidth || image.width, image.naturalHeight || image.height]; }
function scaled(image, long, quality) {
  const [w, h] = sizeOf(image), k = Math.min(1, long / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * k)); canvas.height = Math.max(1, Math.round(h * k));
  const context = canvas.getContext("2d");
  context.fillStyle = "#14110e"; context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve({ blob: blob, w: canvas.width, h: canvas.height }) : reject(new Error("no image")), "image/jpeg", quality));
}

// Add a picture file. Rejects when the browser cannot read it as an image.
export async function add(file) {
  const image = await decode(file);
  if (!sizeOf(image)[0]) throw new Error("no image");
  const full = await scaled(image, LONG, 0.9), thumb = await scaled(image, THUMB, 0.8);
  if (image.close) image.close();
  const row = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), at: Date.now(), name: String(file.name || "").slice(0, 120),
    w: full.w, h: full.h, blob: full.blob, thumb: thumb.blob, look: Object.assign({}, LOOK)
  };
  await put(row);
  return row;
}

// The decoded picture, ready to draw. Only the last two are kept decoded.
const images = new Map();
export function image(row) {
  let hit = images.get(row.id);
  if (!hit) {
    hit = decode(row.blob);
    hit.catch(() => images.delete(row.id));
    images.set(row.id, hit);
    for (const id of Array.from(images.keys()).slice(0, -2)) {
      images.get(id).then((old) => old.close && old.close(), () => {});
      images.delete(id);
    }
  }
  return hit;
}
const urls = new Map();
export function thumbUrl(row) {
  if (!urls.has(row.id)) urls.set(row.id, URL.createObjectURL(row.thumb));
  return urls.get(row.id);
}

// The image files in a drop or a paste.
export function filesIn(transfer) {
  if (!transfer) return [];
  const found = Array.from(transfer.files || []).filter((file) => /^image\//.test(file.type));
  if (!found.length && transfer.items) {
    for (const item of transfer.items) {
      if (item.kind === "file" && /^image\//.test(item.type)) { const file = item.getAsFile(); if (file) found.push(file); }
    }
  }
  return found;
}
