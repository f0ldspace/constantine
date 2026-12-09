// The share card: the verse on Vellum or Ink, drawn on a canvas so it can be
// shared or saved as an image. Proportions follow the design's 264 × 352 card.
import { PAPER, SCRIPT_FONT, isPlain, DOVE, DOVE_TALL, DOVE_MID } from "./core.js";

export const SHAPES = { portrait: [1080, 1440], square: [1080, 1080], story: [1080, 1920] };
const SERIF = '"Literata", Georgia, serif', MONO = '"JetBrains Mono", ui-monospace, monospace';

function wrap(context, text, width) {
  const spaced = /\s/.test(text);
  const tokens = spaced ? text.split(/\s+/) : Array.from(text);
  const lines = [];
  let line = "";
  for (const token of tokens) {
    const next = line ? line + (spaced ? " " : "") + token : token;
    if (line && context.measureText(next).width > width) { lines.push(line); line = token; }
    else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function paint(canvas, card) {
  const [width, height] = SHAPES[card.shape] || SHAPES.portrait;
  const c = PAPER[card.paper] || PAPER.vellum, s = width / 264;
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext("2d");
  const face = SCRIPT_FONT[card.lang] ? SCRIPT_FONT[card.lang] + ", " + SERIF : SERIF;
  const plain = isPlain(card.lang);
  context.fillStyle = c.bg; context.fillRect(0, 0, width, height);
  context.strokeStyle = c.edge; context.lineWidth = 2; context.strokeRect(1, 1, width - 2, height - 2);

  // The dove in its dotted ring.
  const top = (card.shape === "story" ? 70 : 30) * s, mark = 38 * s, k = mark / 40, cx = width / 2, cy = top + mark / 2;
  context.strokeStyle = c.ink; context.lineWidth = 0.7 * k;
  context.globalAlpha = 0.3; context.setLineDash([1.2 * k, 3.2 * k]); context.beginPath(); context.arc(cx, cy, 19 * k, 0, Math.PI * 2); context.stroke();
  context.globalAlpha = 1; context.setLineDash([]); context.fillStyle = c.ink;
  const d = k * DOVE_TALL / 100;
  context.save(); context.translate(cx - DOVE_MID[0] * d, cy - DOVE_MID[1] * d); context.scale(d, d);
  context.fill(new Path2D(DOVE)); context.restore();

  // The reference and the translation's name sit at the foot.
  const bottom = height - (card.shape === "story" ? 64 : 22) * s;
  context.textAlign = "center"; context.textBaseline = "alphabetic";
  context.direction = "ltr";
  context.font = "500 " + 8.5 * s + "px " + MONO;
  if ("letterSpacing" in context) context.letterSpacing = 0.16 * 8.5 * s + "px";
  context.fillStyle = c.faint;
  context.fillText(String(card.name).toUpperCase(), cx, bottom - 2 * s);
  if ("letterSpacing" in context) context.letterSpacing = "0px";
  const refY = bottom - 8.5 * s - 12 * s;
  context.font = (plain ? "" : "italic ") + 14 * s + "px " + face;
  context.direction = card.rtl ? "rtl" : "ltr";
  const refWidth = context.measureText(card.reference).width;
  context.font = 14 * s + "px " + SERIF;
  const dash = context.measureText("— ").width;
  const start = cx - (refWidth + dash) / 2;
  context.textAlign = "left"; context.direction = "ltr";
  context.fillStyle = c.accent;
  context.fillText("—", card.rtl ? start + refWidth + dash * 0.35 : start, refY);
  context.fillStyle = c.soft;
  context.font = (plain ? "" : "italic ") + 14 * s + "px " + face;
  context.direction = card.rtl ? "rtl" : "ltr";
  context.textAlign = card.rtl ? "right" : "left";
  context.fillText(card.reference, card.rtl ? start + refWidth : start + dash, refY);

  // The words, as large as fit between the dove and the reference.
  const areaTop = top + mark + 14 * s, areaBottom = refY - 14 * s - 16 * s, room = areaBottom - areaTop, measure = width - 52 * s;
  const leading = plain ? 1.75 : 1.42;
  let size = (card.shape === "story" ? 21 : 18) * s * (plain && card.lang !== "zh" ? 1.1 : 1), lines = [];
  context.textAlign = "center"; context.direction = card.rtl ? "rtl" : "ltr";
  for (; size > 6 * s; size *= 0.95) {
    context.font = size + "px " + face;
    lines = wrap(context, card.text, measure);
    if (lines.length * size * leading <= room) break;
  }
  context.fillStyle = c.ink;
  const block = lines.length * size * leading;
  let y = areaTop + (room - block) / 2 + size * (leading + 0.7) / 2;
  for (const line of lines) { context.fillText(line, cx, y); y += size * leading; }
}

export function drawCard(canvas, card) {
  paint(canvas, card);
  // Draw once with what is there, and again when the faces have arrived.
  if (document.fonts && document.fonts.load) {
    const face = SCRIPT_FONT[card.lang] || SERIF;
    Promise.all([
      document.fonts.load("40px " + face, card.text), document.fonts.load("italic 40px " + SERIF, card.reference), document.fonts.load("500 20px " + MONO, card.name)
    ]).then(() => { if (canvas.isConnected) { paint(canvas, card); canvas.dataset.ready = "1"; } }).catch(() => {});
  }
}

export function cardBlob(canvas) {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("no image")), "image/png"));
}
