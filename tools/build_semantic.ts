// Build the related-words table for English search (data/semantic.json).
//
// A small sentence-embedding model runs here, at build time, never on the
// phone: every English word the reader might type is embedded once, and the
// model's nearest neighbours are distilled into a plain table of related
// words. The reader's phone then only does substring lookups against that
// table — "anxiety" also finds fear, worry and stress — with no model, no
// vector files and no extra battery drain.
//
// The vocabulary is the distinct words of the English translations (old and
// modern, so archaic and contemporary forms are both covered) plus a seed
// list of words people search for but Scripture never prints (depression,
// burnout, loneliness...). Keys and values are folded the way the app folds
// search text.
//
// Usage: bun tools/build_semantic.ts [--probe word[,word...]] [data_dir]
// The probe prints neighbours with scores and writes nothing.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { dump } from "./lib.ts";

const THRESHOLD = 0.45; // minimum cosine similarity to count as related
const TOP_K = 12; // neighbours kept per word at most
const MIN_LENGTH = 3; // words shorter than this are never keys

// Words people type that Scripture never prints. The translations' own
// vocabulary covers the rest.
const SEED = (
  "anxiety anxious stress stressed burnout overwhelm overwhelmed depression depressed despair hopeless " +
  "lonely loneliness grief grieving mourn mourning sorrow sadness fear afraid scared panic worried worry " +
  "dread terror insecurity insecure confident confidence selfesteem shame guilt ashamed guilty regret " +
  "bitterness resentful anger angry rage fury temper patience impatient forgiveness forgive forgiven " +
  "betrayal betrayed rejection rejected abandoned abandonment belonging identity purpose meaning calling " +
  "destiny faith doubt doubting unbelief belief trust trusting hope hoping joy joyful rejoice peace " +
  "peaceful restlessness weary weariness exhaustion fatigue strength weakness courage bravery boldness " +
  "comfort encouragement discouragement healing healed sickness illness disease cancer pain suffering " +
  "affliction hospital medicine recovery disability death dying mortality funeral bereavement loss lost " +
  "suicide suicidal addiction addicted addict alcohol drinking drunk drugs sobriety sober pornography " +
  "lust temptation tempted purity adultery affair divorce divorced separation marriage married wedding " +
  "spouse husband wife dating engagement singleness celibacy children parenting father mother family " +
  "orphan widow fertility barren pregnancy pregnant miscarriage abortion adoption money wealth riches " +
  "poverty debt debts budget spending greed generosity giving stewardship provision income salary " +
  "unemployed unemployment work job career boss retirement business success failure ambition promotion " +
  "school study student exam exams grades learning teacher wisdom foolish foolishness knowledge truth " +
  "lies liar deception dishonesty honesty integrity justice injustice oppression persecuted persecution " +
  "enemy enemies revenge vengeance war battle violence abuse victim trauma bullied bullying racism " +
  "refugee immigrant stranger hospitality prison prisoner freedom slavery sleep insomnia dreams waiting " +
  "perseverance endurance persistence discipline habits change transition moving travel journey home " +
  "homeless city nation government rulers kings politics leaders authority obedience rebellion " +
  "thankfulness gratitude praise worship prayer praying fasting meditation scripture church fellowship " +
  "community neighbors friendship reconciliation unity division conflict arguments quarrels gossip " +
  "slander listening counsel advice guidance direction decisions choices discernment conscience victory " +
  "defeat armor shepherd harvest sowing reaping seeds growth fruit vine branches roots foundation storm " +
  "refuge shelter fortress deliverance salvation redemption grace mercy compassion kindness goodness " +
  "gentleness faithfulness holiness righteousness sin sins repentance confession baptism heaven hell " +
  "judgment resurrection eternity spirit flesh finance finances insurance graduation anniversary"
).split(/\s+/);

const WORD = /^[a-z]+$/;

/** The English word list: every distinct word of every English translation, plus the seed list. */
/** Distinct English words with how often they occur. */
function vocabulary(dataDir: string): { words: string[]; counts: Map<string, number> } {
  const seen = new Set<string>();
  const counts = new Map<string, number>();
  const add = (word: string, fromText: boolean) => {
    if (word.length < MIN_LENGTH || !WORD.test(word)) return;
    if (seen.add(word) && !fromText) return; // seeds never inflate counts
    counts.set(word, (counts.get(word) || 0) + 1);
  };
  for (const seed of SEED) add(seed, false);
  for (const name of readdirSync(dataDir)) {
    if (!name.endsWith(".json") || name === "index.json") continue;
    const data = JSON.parse(readFileSync(join(dataDir, name), "utf-8"));
    if (data.language !== "en" || !data.chapters) continue;
    for (const chapter of data.chapters as any[][]) {
      for (const verse of chapter) {
        for (const word of plainText(verse).toLowerCase().split(/[^a-z']+/)) {
          add(word.replace(/^'+|'+$/g, ""), true);
        }
      }
    }
  }
  return { words: [...seen].sort(), counts };
}

/** Model.plainText: the marked-up verse array as plain text. */
function plainText(verse: any[]): string {
  const text = String(verse[2] || "");
  const marks = verse[3] || [];
  let out = "", at = 0;
  const ordered = marks.slice().sort((a, b) => a[0] - b[0]);
  for (const m of ordered) {
    if (m[0] < 0 || m[0] > text.length) continue;
    if (m[0] > at) out += text.slice(at, m[0]);
    if (m[0] > 0 || out.length > 0) out += " ";
    at = m[0];
  }
  out += text.slice(at);
  return out.replace(/\s+/g, " ").trim();
}

async function main() {
  const argv = process.argv.slice(2);
  const probeAt = argv.indexOf("--probe");
  const probing = probeAt >= 0;
  const dataDir = probing ? argv[probeAt + 2] || "data" : argv[probeAt + 1] || "data";

  const { words, counts } = vocabulary(dataDir);
  console.log(`${words.length} distinct words`);

  const { pipeline, env } = await import("@huggingface/transformers");
  env.cacheDir = "node_modules/.cache/transformers";
  env.allowLocalModels = false;
  const extractor = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", { dtype: "q8" });

  // All vectors, unit-normalized: one flat row-major matrix.
  const D = 384, BATCH = 256;
  const vecs = new Float32Array(words.length * D);
  const started = Date.now();
  for (let at = 0; at < words.length; at += BATCH) {
    const batch = words.slice(at, at + BATCH);
    const out = await extractor(batch, { pooling: "mean", normalize: true });
    vecs.set(out.data as Float32Array, at * D);
    if ((at / BATCH) % 8 === 0) {
      console.log(`  embedded ${Math.min(at + BATCH, words.length)} / ${words.length} (${((Date.now() - started) / 1000).toFixed(0)}s)`);
    }
  }

  // Transposed for cache-friendly passes during scoring.
  const t = Date.now();
  const T = new Float32Array(vecs.length);
  for (let d = 0; d < D; d++) {
    for (let j = 0; j < words.length; j++) T[d * words.length + j] = vecs[j * D + d];
  }

  if (probing) {
    for (const word of (argv[probeAt + 1] || "anxiety").split(",")) {
      const i = words.indexOf(word.trim().toLowerCase());
      if (i < 0) { console.log(`${word}: not in vocabulary`); continue; }
      const scores = new Float32Array(words.length);
      scoreRow(vecs, T, words.length, D, i, scores);
      const ranked = [...scores.keys()]
        .map((j) => [words[j], scores[j]] as const)
        .filter(([w], j) => j !== i)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 20);
      console.log(`${word}: ${ranked.map(([w, s]) => `${s.toFixed(3)} ${w}`).join(" · ")}`);
    }
    return;
  }

  // The table: word -> related words, best first.
  const table: Record<string, string[]> = {};
  const scores = new Float32Array(words.length);
  for (let i = 0; i < words.length; i++) {
    scoreRow(vecs, T, words.length, D, i, scores);
    const hits: number[] = [];
    for (let j = 0; j < words.length; j++) {
      if (j !== i && scores[j] >= THRESHOLD) hits.push(j);
    }
    hits.sort((a, b) => scores[b] - scores[a]);
    // "fear" already substring-matches "fears" and "fearful" on the phone:
    // a stored word must add a substring neither the exact search nor a
    // shorter relative already covers, so the general word wins the slot.
    const related: string[] = [];
    for (const j of hits) {
      const other = words[j];
      if (other.length < MIN_LENGTH || !WORD.test(other)) continue;
      if (other.includes(words[i])) continue;
      if (hits.some((k) => k !== j && words[k].length < other.length && other.includes(words[k]) &&
          (words[k].length >= MIN_LENGTH || words[k] === words[i]))) continue;
      related.push(other);
      if (related.length >= TOP_K) break;
    }
    if (related.length && (SEED.includes(words[i]) || (counts.get(words[i]) || 0) >= 2)) {
      table[words[i]] = related;
    }
    if (i % 4000 === 0) console.log(`  scored ${i} / ${words.length} (${((Date.now() - t) / 1000).toFixed(0)}s)`);
  }

  const bytes = dump(join(dataDir, "semantic.json"), { schema: 1, words: table });
  const kept = Object.keys(table).length;
  console.log(`${kept} words with ${kept && (Object.values(table).reduce((n, r) => n + r.length, 0) / kept).toFixed(1)} related words each, ${(bytes / 1048576).toFixed(2)} MB raw`);
}

/** Cosine of word i against every word, into scores (vectors are unit length). */
function scoreRow(vecs: Float32Array, T: Float32Array, n: number, d: number, i: number, scores: Float32Array) {
  scores.fill(0);
  const row = i * d;
  for (let k = 0; k < d; k++) {
    const v = vecs[row + k];
    if (v === 0) continue;
    const trow = k * n;
    for (let j = 0; j < n; j++) scores[j] += v * T[trow + j];
  }
}

main();
