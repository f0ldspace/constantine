// Embed every verse for on-device semantic search.
//
// The reader's phone embeds only the query — it downloads the quantized
// MiniLM model once from data/model/ and runs it locally — and then ranks
// all verses by cosine against these vectors. The vectors themselves are
// built here, at build time, from the World English Bible: modern
// public-domain English, the closest of our translations to how people
// phrase a search. Verse positions are stored with the vectors, so the
// matches open in whatever translation the reader is on.
//
// Each vector is one signed byte per dimension (the fp32 unit vector times
// 127, rounded); cosine ranking over int8 loses almost nothing at 384
// dimensions, which the probe at the end measures.
//
// Usage: bun tools/build_verses.ts [data_dir]
// Writes: data/verses.bin, data/verses.json, data/model/

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { dump } from "./lib.ts";

const MODEL = "Xenova/bge-small-en-v1.5";
const DIM = 384;
// bge is a retrieval model: passages are embedded bare (the verses below),
// queries with this prefix (the probe here, and app/semantic.js on the phone).
const QUERY_PREFIX = "Represent this sentence for searching relevant passages: ";

// What the probe scores the candidate verses with.
const PROBE = [
  ["fear of failure", ["fear", "failure"]],
  ["dealing with anxiety", ["anxiety"]],
  ["loss of a loved one", ["loss"]],
  ["money problems", ["money", "problems"]],
  ["forgiving yourself", ["forgiving"]],
  ["prayer when discouraged", ["prayer"]],
];

/** The verses of one translation as plain text, in canon order. */
function versesOf(data: any): { texts: string[]; books: [string, number][]; counts: number[] } {
  const texts: string[] = [], counts: number[] = [];
  const books: [string, number][] = (data.books as any[][]).map((b) => [b[0], b[3]]);
  for (const chapter of data.chapters as any[][]) {
    counts.push(chapter.length);
    for (const verse of chapter) {
      const text = String(verse[2] || "");
      const marks = verse[3] || [];
      let out = "", at = 0;
      for (const m of marks.slice().sort((a, b) => a[0] - b[0])) {
        if (m[0] < 0 || m[0] > text.length) continue;
        if (m[0] > at) out += text.slice(at, m[0]);
        if (m[0] > 0 || out.length > 0) out += " ";
        at = m[0];
      }
      out += text.slice(at);
      texts.push(out.replace(/\s+/g, " ").trim());
    }
  }
  return { texts, books, counts };
}

async function main() {
  const dataDir = process.argv[2] || "data";
  const web = JSON.parse(readFileSync(join(dataDir, "web.json"), "utf-8"));
  const kjv = JSON.parse(readFileSync(join(dataDir, "kjv.json"), "utf-8"));
  const webTexts = versesOf(web), kjvTexts = versesOf(kjv);

  const { pipeline, env } = await import("@huggingface/transformers");
  env.cacheDir = "node_modules/.cache/transformers";
  env.allowLocalModels = false;
  const extractor = await pipeline("feature-extraction", MODEL, { dtype: "q8" });

  // fp32 unit vectors, flat [N x 384], for both sources.
  const embed = async (texts: string[]): Promise<Float32Array> => {
    const out = new Float32Array(texts.length * DIM);
    for (let at = 0; at < texts.length; at += 256) {
      const batch = await extractor(texts.slice(at, at + 256), { pooling: "mean", normalize: true });
      out.set(batch.data as Float32Array, at * DIM);
      if ((at / 256) % 24 === 0) console.log(`  embedded ${Math.min(at + 256, texts.length)} / ${texts.length}`);
    }
    return out;
  };
  const t0 = Date.now();
  const webVecs = await embed(webTexts.texts);
  const kjvVecs = await embed(kjvTexts.texts);
  console.log(`embedded both in ${((Date.now() - t0) / 1000).toFixed(0)}s`);

  const quantize = (fp: Float32Array): Int8Array => {
    const q = new Int8Array(fp.length);
    for (let i = 0; i < fp.length; i++) {
      const v = Math.round(fp[i] * 127);
      q[i] = v > 127 ? 127 : v < -127 ? -127 : v;
    }
    return q;
  };
  const webQ = quantize(webVecs), kjvQ = quantize(kjvVecs);

  // The probe: rank verses by each source, int8, against the same query
  // embedding; fp32-on-WEB is the reference. The noise floor is the average
  // similarity of a thousand random verses.
  const probe = await extractor(PROBE.map(([q]) => QUERY_PREFIX + q), { pooling: "mean", normalize: true });

  const dot = (row: number, vec: number[], q: Int8Array, scale = 1 / 127) => {
    let s = 0;
    const at = row * DIM;
    for (let d = 0; d < DIM; d++) s += q[at + d] * vec[d];
    return s * scale;
  };
  const dotFp = (row: number, vec: number[], fp: Float32Array) => {
    let s = 0;
    const at = row * DIM;
    for (let d = 0; d < DIM; d++) s += fp[at + d] * vec[d];
    return s;
  };
  const top = (vec: number[], q: Int8Array, n: number) => {
    const scores = new Float32Array(webTexts.texts.length);
    for (let r = 0; r < webTexts.texts.length; r++) scores[r] = dot(r, vec, q);
    return [...scores.keys()].sort((a, b) => scores[b] - scores[a]).slice(0, n);
  };
  const probeVecs = probe.tolist() as number[][];

  for (let qi = 0; qi < PROBE.length; qi++) {
    const [phrase] = PROBE[qi];
    const ref = [...webTexts.texts.keys()]
      .map((r) => [dotFp(r, probeVecs[qi], webVecs), r] as const)
      .sort((a, b) => b[0] - a[0]).slice(0, 8);
    const webTop = top(probeVecs[qi], webQ, 8);
    const kjvTop = top(probeVecs[qi], kjvQ, 8);
    console.log(`\n"${phrase}"`);
    console.log("  fp32/web:  " + ref.map(([s, r]) => `${s.toFixed(2)} ${webTexts.texts[r].slice(0, 52)}`).join("\n             "));
    console.log("  int8/web:  " + webTop.map((r) => webTexts.texts[r].slice(0, 52)).join("\n             "));
    console.log("  int8/kjv:  " + kjvTop.map((r) => `${dot(r, probeVecs[qi], kjvQ).toFixed(2)} ${kjvTexts.texts[r].slice(0, 52)}`).join("\n             "));
  }

  // Ship the WEB vectors.
  writeFileSync(join(dataDir, "verses.bin"), webQ);
  dump(join(dataDir, "verses.json"), {
    schema: 1, source: "web", dim: DIM, count: webTexts.texts.length,
    books: webTexts.books, counts: webTexts.counts,
  });

  // The model and its vocabulary, hosted with the data so the phone can
  // fetch them once and keep them offline.
  mkdirSync(join(dataDir, "model"), { recursive: true });
  const base = `https://huggingface.co/${MODEL}/resolve/main/`;
  for (const [file, out] of [
    ["onnx/model_quantized.onnx", "model_quantized.onnx"],
    ["tokenizer.json", "tokenizer.json"],
  ] as const) {
    const response = await fetch(base + file);
    if (!response.ok) throw new Error(`${file}: ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    writeFileSync(join(dataDir, "model", out), bytes);
    console.log(`${out}: ${(bytes.length / 1048576).toFixed(1)} MB`);
  }
  // vocab.txt: one token per line, line number = id — the format the phone's
  // tokenizer reads.
  const tokenizer = JSON.parse(readFileSync(join(dataDir, "model", "tokenizer.json"), "utf-8"));
  const vocab = tokenizer.model.vocab as Record<string, number>;
  const lines = new Array<string>(Object.keys(vocab).length);
  for (const [token, id] of Object.entries(vocab)) lines[id] = token;
  writeFileSync(join(dataDir, "model", "vocab.txt"), lines.join("\n") + "\n");
  const bin = webQ.length;
  console.log(`verses.bin: ${(bin / 1048576).toFixed(1)} MB (${webTexts.texts.length} verses x ${DIM})`);
}

main();
