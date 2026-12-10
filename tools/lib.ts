// Shared helpers for the tools, standing in for the Python idioms the
// converters relied on: exact JSON output, byte-tight file writes and the
// whitespace rules of Python's str methods.

import { readFileSync, writeFileSync } from "node:fs";

/** json.dumps(ensure_ascii=False, separators=(",", ":")) — and its byte length. */
export function dump(path: string, value: unknown): number {
  const text = JSON.stringify(value);
  writeFileSync(path, text, "utf-8");
  return Buffer.byteLength(text, "utf-8");
}

export function readText(path: string): string {
  return readFileSync(path, "utf-8");
}

/** open(..., encoding="utf-8-sig"): the BOM, if there is one, is not text. */
export function readTextSig(path: string): string {
  const text = readFileSync(path, "utf-8");
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

export function readJson(path: string): any {
  return JSON.parse(readText(path));
}

/** Path read as raw bytes. */
export { readFileSync };

// Python's str whitespace (what isspace(), strip(), re \s see) differs a
// little from JavaScript's \s: it keeps \ufeff out and takes \x1c-\x1f, \x85 in.
const PYWS = "\\t\\n\\v\\f\\r \x1c-\x1f\x85\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000";
// The same set as a JavaScript character class, for regex use.
const PYWS_JS = "\\t\\n\\v\\f\\r \\x1c-\\x1f\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";
const PYWS_RUN = new RegExp(`[${PYWS_JS}]+`, "g");
const PYWS_EDGE = new RegExp(`^[${PYWS_JS}]+|[${PYWS_JS}]+$`, "g");

/** Python text.split() with no arguments: trim, then split on whitespace runs. */
export function pySplit(text: string): string[] {
  const trimmed = text.replace(PYWS_EDGE, "");
  return trimmed ? trimmed.split(PYWS_RUN) : [];
}
const TRAILING = new RegExp("[" + PYWS + "]+$");
const LEADING = new RegExp("^[" + PYWS + "]+");
const BOTH = new RegExp("^[" + PYWS + "]+|[" + PYWS + "]+$", "g");
const RUNS = new RegExp("[" + PYWS + "]+", "g");

export const rstrip = (s: string): string => s.replace(TRAILING, "");
export const lstrip = (s: string): string => s.replace(LEADING, "");
export const strip = (s: string): string => s.replace(BOTH, "");
export const isSpace = (ch: string): boolean => new RegExp("^[" + PYWS + "]$").test(ch);
export const squashSpaces = (s: string): string => s.replace(RUNS, " ");

/** str.splitlines(): \n, \r\n, \r and the rarer Unicode line breaks. */
export function splitLines(text: string): string[] {
  return text.split(/\r\n|[\n\r\v\f\x1c\x1d\x1e\x85\u2028\u2029]/);
}

/** f"{s:<n}" and f"{s:>n}" and f"{x:.2f}” style pads for the progress lines. */
export const pad = (s: string | number, n: number): string => String(s).padEnd(n);
export const rpad = (s: string | number, n: number): string => String(s).padStart(n);
export const f2 = (x: number, width = 5): string => x.toFixed(2).padStart(width);

/** A failed run, the way sys.exit("message") reads. */
export function die(message: string): never {
  console.error(message);
  process.exit(1);
}
