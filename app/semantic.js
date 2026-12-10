// Query embeddings for semantic search, run on this device.
//
// The pieces — the onnxruntime (data/ort/), the quantized MiniLM model
// (data/model/) and the verse vectors it is scored against (data/verses.bin,
// data/verses.json) — are fetched the first time an English search needs
// them and the service worker keeps them offline after that. Only the query
// is ever embedded here; the verses were embedded at build time
// (tools/build_verses.ts), which is why this stays light enough for a phone.

let loadPromise = null;
let state = null;

// Loads everything once. progress, when given, receives a short human line
// for the loading note in the search sheet.
export function ensure(progress) {
  if (!loadPromise) {
    loadPromise = load(progress).catch((error) => {
      loadPromise = null;
      throw error;
    });
  }
  return loadPromise;
}

// The loaded search, or null before the first ensure() resolves.
export function ready() {
  return state;
}

async function load(progress) {
  const ort = await import("../data/ort/ort.wasm.min.mjs");
  ort.env.wasm.wasmPaths = new URL("../data/ort/", document.baseURI).href;
  progress && progress("Fetching the search model — about 35 MB, kept for offline");
  const model = new URL("../data/model/model_quantized.onnx", document.baseURI);
  const vocabUrl = new URL("../data/model/vocab.txt", document.baseURI);
  const binUrl = new URL("../data/verses.bin", document.baseURI);
  const headerUrl = new URL("../data/verses.json", document.baseURI);
  const [vocabText, session, binBuffer, header] = await Promise.all([
    fetch(vocabUrl).then((r) => r.text()),
    ort.InferenceSession.create(model.href, { executionProviders: ["wasm"] }),
    fetch(binUrl).then((r) => r.arrayBuffer()),
    fetch(headerUrl).then((r) => r.json()),
  ]);
  progress && progress("Embedding");
  state = {
    ort,
    session,
    bin: new Int8Array(binBuffer),
    header,
    vocab: vocabText.split("\n"),
    vocabMap: new Map(vocabText.split("\n").map((token, id) => [token, id])),
  };
  return state;
}

const CLS = 101, SEP = 102, UNK = 100, MAX = 64, DIM = 384;

// Bert wordpiece: lowercase, split on anything that is not a letter or a
// digit, then greedy longest pieces with the "##" continuation mark. Queries
// are short and plain, which is all this has to handle — the verse vectors
// were tokenized with the full tokenizer at build time.
function tokenize(text) {
  const words = text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/).filter(Boolean);
  const ids = [CLS];
  for (const word of words) {
    if (ids.length >= MAX - 1) break;
    let rest = word, first = true, known = true;
    while (rest.length && ids.length < MAX - 1) {
      let id = null, cut = 0;
      for (let end = Math.min(rest.length, 20); end > 0; end--) {
        const piece = (first ? "" : "##") + rest.slice(0, end);
        if (state.vocabMap.has(piece)) {
          id = state.vocabMap.get(piece);
          cut = end;
          break;
        }
      }
      if (id === null) {
        // No piece of the rest is in the vocabulary: the rest is unknown,
        // as BERT would mark it.
        ids.push(UNK);
        known = false;
        break;
      }
      ids.push(id);
      rest = rest.slice(cut);
      first = false;
    }
    void known;
  }
  ids.push(SEP);
  return ids;
}

// One query (or any English text) as a unit vector in the verses' space.
// bge reads bare text as a passage; a query goes in with its search prefix,
// the same one the verse vectors were probed with at build time.
const QUERY_PREFIX = "Represent this sentence for searching relevant passages: ";
export async function embed(text) {
  if (!state) throw new Error("semantic search is not loaded");
  const ids = tokenize(QUERY_PREFIX + text);
  const T = ids.length;
  const feed = {
    input_ids: new state.ort.Tensor("int64", BigInt64Array.from(ids.map((n) => BigInt(n))), [1, T]),
    attention_mask: new state.ort.Tensor("int64", BigInt64Array.from({ length: T }, () => 1n), [1, T]),
  };
  if (state.session.inputNames.includes("token_type_ids")) {
    feed.token_type_ids = new state.ort.Tensor("int64", BigInt64Array.from({ length: T }, () => 0n), [1, T]);
  }
  const out = await state.session.run(feed);
  const hidden = out.last_hidden_state || out[Object.keys(out)[0]];
  const data = hidden.data;
  const v = new Float32Array(DIM);
  for (let t = 0; t < T; t++) {
    const at = t * DIM;
    for (let d = 0; d < DIM; d++) v[d] += data[at + d];
  }
  let norm = 0;
  for (let d = 0; d < DIM; d++) norm += v[d] * v[d];
  norm = Math.sqrt(norm) || 1;
  for (let d = 0; d < DIM; d++) v[d] /= norm;
  return v;
}
