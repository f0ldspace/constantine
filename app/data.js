// Scripture, fetched a book at a time. tools/build_web.py splits each
// translation into meta.json (everything but the text), one file per book,
// and all.json (the whole translation, for search). The object built here is
// the shape Model.js reads: `chapters` is a sparse array of the right length,
// and a book's slice is filled in the first time the book is opened.
const translations = {};
const loose = new Map();
let catalogPromise = null;

async function getJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(url + ": " + response.status);
  return response.json();
}

export function translation(tid) {
  if (!translations[tid]) {
    translations[tid] = getJson("data/" + tid + "/meta.json").then((meta) => {
      meta.chapters = new Array(meta.total);
      meta.pending = {};
      meta.full = false;
      translations[tid].value = meta;
      return meta;
    });
    translations[tid].catch(() => { delete translations[tid]; });
  }
  return translations[tid];
}

// The translation if it is already in memory, without waiting.
export function loaded(tid) {
  return translations[tid] && translations[tid].value || null;
}

// Fill in one book. Resolves false when the translation does not carry it.
export function book(tr, id) {
  if (tr.full) return Promise.resolve(tr.books.some((entry) => entry[0] === id));
  if (!tr.pending[id]) {
    const at = tr.books.findIndex((entry) => entry[0] === id);
    if (at < 0) return Promise.resolve(false);
    tr.pending[id] = getJson("data/" + tr.id + "/" + id + ".json").then((list) => {
      for (let i = 0; i < list.length; i++) tr.chapters[tr.starts[at] + i] = list[i];
      return true;
    });
    tr.pending[id].catch(() => { delete tr.pending[id]; });
  }
  return tr.pending[id];
}

// The whole translation, for search. `progress` hears a share from 0 to 1.
export function all(tr, progress) {
  if (tr.full) return Promise.resolve(tr);
  if (!tr.whole) {
    tr.listeners = [];
    tr.whole = (async () => {
      const response = await fetch("data/" + tr.id + "/all.json");
      if (!response.ok) throw new Error("all.json: " + response.status);
      let text;
      if (response.body && response.body.getReader) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        const parts = [];
        let got = 0;
        for (;;) {
          const step = await reader.read();
          if (step.done) break;
          got += step.value.length;
          parts.push(decoder.decode(step.value, { stream: true }));
          const share = tr.allBytes ? Math.min(1, got / tr.allBytes) : 0;
          tr.listeners.forEach((listener) => listener(share));
        }
        parts.push(decoder.decode());
        text = parts.join("");
      } else {
        text = await response.text();
      }
      tr.chapters = JSON.parse(text).chapters;
      tr.full = true;
      return tr;
    })();
    tr.whole.catch(() => { tr.whole = null; });
  }
  if (progress) tr.listeners.push(progress);
  return tr.whole;
}

// One book of a translation that may not be open at all, for Compare: the
// book file alone, with no meta.json. Resolves to its chapter list, or null.
export function looseBook(tid, id) {
  const tr = loaded(tid);
  if (tr) {
    const at = tr.books.findIndex((entry) => entry[0] === id);
    if (at < 0) return Promise.resolve(null);
    if (tr.full || tr.pending[id]) return book(tr, id).then(() => tr.chapters.slice(tr.starts[at], tr.starts[at] + tr.books[at][3]));
  }
  const key = tid + "/" + id;
  if (!loose.has(key)) {
    loose.set(key, getJson("data/" + key + ".json").catch(() => { loose.delete(key); return null; }));
  }
  return loose.get(key);
}

// Every translation's licence, copyright and sources, in one small file.
export function catalog() {
  if (!catalogPromise) {
    catalogPromise = getJson("data/catalog.json");
    catalogPromise.catch(() => { catalogPromise = null; });
  }
  return catalogPromise;
}

// The related-words table for English search (data/semantic.json): word ->
// related words, mined from an embedding model at build time. English
// translations only; a failed fetch just leaves search exact.
let semanticPromise = null;
export function semantic() {
  if (!semanticPromise) {
    semanticPromise = getJson("data/semantic.json").then((table) => table.words || {});
    semanticPromise.catch(() => { semanticPromise = null; });
  }
  return semanticPromise;
}
