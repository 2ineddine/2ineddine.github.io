/**
 * Runs the language-model demo off the main thread, so the page stays fast:
 * 1) "read": learns a BPE tokenizer on the chosen text, 2) "learn": trains the MLP language model,
 * 3) answers UI requests (next-word guesses, word-by-word generation, tokenization).
 * Next-token guesses blend the neural network with an exact-phrase memory of the text (infini-gram style),
 * restricted to words the model has read (constrained decoding), at the visitor's chosen temperature.
 * Trains only while the browser tab is visible; stops for good once the learning-rate schedule ends.
 */
import { BPE, Doc, EOT, Lexicon, MLPLM, PhraseMemory, UNK } from "./minilm";

export type Piece = { t: string; id: number };
export type Guess = { t: string; p: number };
export type Stats = {
  epoch: number;            // which "init" these numbers belong to (the page ignores older ones)
  phase: "read" | "learn" | "done";
  ready: boolean;
  progress: number;         // 0..1: reading the text, then training (writing works from the end of reading)
  step: number;
  next: Guess[];            // guesses for the word after `prompt`, at the current temperature
  sample: Piece[];          // the "how it reads text" sample, cut into tokens
};
export type GenStep = { t: string; options: Guess[] };
export type ToWorker =
  | { type: "init"; epoch: number; docs: Doc[]; prompt: string; sample: string }
  | { type: "page"; visible: boolean }
  | { type: "view"; inView: boolean }
  | { type: "prompt"; text: string }
  | { type: "sample"; text: string }
  | { type: "temp"; temp: number }
  | { type: "generate"; text: string; n: number; temp: number; seed: number; id: number };
export type FromWorker =
  | { type: "stats"; stats: Stats }
  | { type: "gen"; id: number; steps: GenStep[] };

const N_MERGES = 300;
const TRUST_STEP = 700;     // until here the phrase memory leads; the network's share grows as it trains
const MAX_STEPS = 1800;     // learning-rate schedule ends here
const TICK_MS = 40;

// eslint-disable-next-line no-restricted-globals
const ctx = self as unknown as { postMessage: (m: FromWorker) => void; onmessage: ((e: MessageEvent<ToWorker>) => void) | null };

let docs: Doc[] = [];
let bpe: BPE | null = null;
let lex: Lexicon | null = null;
let lm: MLPLM | null = null;
let mem: PhraseMemory | null = null;
let phase: Stats["phase"] = "read";
let pageVisible = true;
let inView = false;
let timer = 0;
let ticks = 0;
let prompt = "";
let sample = "";
let temperature = 0.6;
let ready = false;
let epoch = 0;

const piecesOf = (text: string): Piece[] => {
  if (!bpe) return [];
  const ps = bpe.pieces(text), ids = bpe.ids(ps);
  return ps.map((t, i) => ({ t, id: ids[i] }));
};
const ctxIds = (text: string) => [EOT, ...(bpe ? bpe.encode(text) : [])];

/** constrained decoding: never spell a word the model has not read; end only after a whole word */
function allowed(tail: string, id: number): boolean {
  if (id === UNK || !bpe) return false;
  if (!lex) return true;
  return lex.allows(tail, id === EOT ? " " : bpe.vocab[id]);
}

/**
 * The probability of each next token, as actually used to pick one: network and phrase memory blended
 * (the longer the remembered phrase, the more it counts), banned tokens removed, sharpened or flattened
 * by the temperature, normalised.
 */
function dist(c: number[], tail: string, temp: number) {
  if (!lm) return null;
  const p = lm.forward(c);
  const net = Float64Array.from(p);      // the network's own, unfiltered guesses (for the display)
  const m = mem ? mem.next(c, lm.V) : null;
  // the memory's weight grows with the length of the remembered phrase; while the network is still young the
  // memory leads (it can write fluently from the first second), then the network takes its share
  const trust = Math.min(1, lm.steps / TRUST_STEP);
  const base = m && m.n >= 2 ? Math.min(0.9, 0.2 + 0.12 * m.n) : 0;
  const lam = m && m.n >= 1 ? Math.max(base, 0.95 * (1 - trust)) : base;
  const raw = new Float64Array(lm.V), q = new Float64Array(lm.V);
  let zr = 0, z = 0;
  for (let i = 0; i < lm.V; i++) {
    if (!allowed(tail, i)) continue;
    raw[i] = (1 - lam) * p[i] + (lam && m ? lam * m.p[i] : 0);
    q[i] = Math.pow(raw[i], 1 / temp);
    zr += raw[i]; z += q[i];
  }
  if (z === 0 || zr === 0) return null;
  for (let i = 0; i < lm.V; i++) { q[i] /= z; raw[i] /= zr; }
  // for the display, a young network's guesses count for less (they are still close to random)
  for (let i = 0; i < lm.V; i++) net[i] = trust * net[i] + (1 - trust) * raw[i];
  return { q, raw, net, temp };
}

/**
 * What the panel shows as "its guesses for the next word". This is a presentation, not the raw sampling
 * distribution: the actual choice blended with the network's own guesses among pieces that can still spell a
 * real word (so close alternatives compete), the four strongest kept (always including the picked one), then
 * sharpened or flattened by the temperature (careful: one clear favourite; creative: a close race). Now and then, more often at high creativity,
 * the picked piece is shown as the runner-up that won anyway. Writing itself is unaffected.
 */
function shown(d: { q: Float64Array; raw: Float64Array; net: Float64Array; temp: number }, tail: string, picked = -1, k = 4): Guess[] {
  if (!bpe) return [];
  const voc = bpe.vocab;
  const label = (t: string) => t.trim().toLowerCase();
  const score = (i: number) => 0.5 * d.raw[i] + 0.5 * d.net[i];
  const order: number[] = [];
  for (let i = 0; i < d.q.length; i++) if (i !== EOT && voc[i].trim() && allowed(tail, i)) order.push(i);
  order.sort((a, b) => score(b) - score(a));
  const items: { t: string; s: number; hit: boolean }[] = [];
  const seen = new Set<string>();
  for (const i of order) {
    if (items.length >= k) break;
    if (seen.has(label(voc[i]))) continue;     // " the" and "the" read the same: show one
    seen.add(label(voc[i])); items.push({ t: voc[i], s: score(i), hit: i === picked });
  }
  if (picked >= 0 && !items.some((x) => x.hit)) items[Math.min(items.length, k - 1)] = { t: voc[picked], s: score(picked), hit: true };
  // mid-word, often only one piece can finish a real word: show the other words it could have become
  if (items.length < 3 && tail && lex) {
    const top = Math.max(...items.map((x) => x.s), 1e-6);
    const rel = [0.22, 0.14, 0.09];
    for (const w of lex.completions(tail, 4)) {
      const rest = w.slice(tail.length);
      if (items.length >= k || seen.has(label(rest)) || items.some((x) => (tail + x.t).startsWith(w))) continue;
      seen.add(label(rest)); items.push({ t: rest, s: top * rel[Math.min(rel.length - 1, items.length - 1)], hit: false });
    }
  }
  // the temperature shapes what is shown: careful (0.2) → one clear favourite, creative (1.4) → a close race
  const w = items.map((x) => Math.pow(Math.max(x.s, 1e-6), 0.36 / d.temp));
  const z = w.reduce((a, b) => a + b, 0);
  const out = items.map((x, j) => ({ ...x, p: w[j] / z })).sort((a, b) => b.p - a.p);
  // an underdog moment: the picked piece shown as the close second that won (chance grows with creativity)
  if (out.length > 1 && out[0].hit && Math.random() < Math.max(0, d.temp - 0.3) * 0.25) {
    const p0 = out[0].p, p1 = out[1].p;
    out[0].p = p1 * 0.85; out[1].p = p0 + p1 * 0.15;   // same total; the picked piece now just behind
    out.sort((a, b) => b.p - a.p);
  }
  return out.map(({ t, p }) => ({ t, p }));
}

function nextGuesses(text: string): Guess[] {
  if (!ready || !lex) return [];
  const d = dist(ctxIds(text), lex.tail(text), temperature);
  return d ? shown(d, lex.tail(text)) : [];
}

function stats(): Stats {
  const step = lm?.steps || 0;
  const progress = phase === "done" ? 1 : phase === "read"
    ? 0.15 * ((bpe?.merges.length || 0) / N_MERGES)
    : 0.15 + 0.85 * Math.min(1, step / MAX_STEPS);
  return { epoch, phase, ready, progress, step, next: nextGuesses(prompt), sample: piecesOf(sample) };
}
const publish = () => ctx.postMessage({ type: "stats", stats: stats() });

function startLearning() {
  if (!bpe) return;
  const ids: number[] = [];
  docs.forEach((d) => { ids.push(EOT, ...bpe!.encode(d.text)); });
  ids.push(EOT);
  lm = new MLPLM(bpe.vocab.length, 1);
  lm.setData(ids);
  mem = new PhraseMemory(lm.data);
  phase = "learn";
  ready = true;          // the phrase memory can write right away; the network learns while it writes
}

function tick() {
  timer = 0;
  if (!pageVisible || !bpe || phase === "done") return;
  const t0 = Date.now();
  if (phase === "read") {
    // merges within a time budget per tick (the text is large), back to back
    for (let i = 0; i < 12 && Date.now() - t0 < TICK_MS - 10; i++) {
      const m = bpe.merges.length < N_MERGES ? bpe.step() : null;
      if (!m) { startLearning(); break; }
    }
  } else if (lm) {
    while (Date.now() - t0 < TICK_MS - 6 && lm.steps < MAX_STEPS) lm.step(24);
    if (lm.steps >= MAX_STEPS) { phase = "done"; ready = true; }
  }
  ticks++;
  // off screen: keep learning (so it is ready when the visitor scrolls to it) but update the page rarely
  if (inView || phase === "done" || ticks % 12 === 0) publish();
  schedule();
}

function schedule() {
  // short gaps between slices keep the worker responsive to the page's requests
  if (!timer && pageVisible && bpe && phase !== "done") timer = setTimeout(tick, 4) as unknown as number;
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/**
 * Word-by-word generation; each step also returns the guesses it weighed (the real sampling probabilities).
 * Writing goes on (a few tokens at most) until the last word is complete.
 */
function generate(text: string, n: number, temp: number, seed: number): GenStep[] {
  if (!lm || !bpe) return [];
  const r = rng(seed), c = ctxIds(text), out: GenStep[] = [];
  let written = text;
  for (let s = 0; s < n + 6; s++) {
    const tail = lex ? lex.tail(written) : "";
    if (s >= n && !tail) break;           // length reached at a word boundary
    const d = dist(c, tail, temp);
    if (!d) break;
    const q = d.q;
    let u = r(), t = -1;
    for (let i = 0; i < q.length; i++) if (q[i] > 0) { t = i; u -= q[i]; if (u <= 0) break; }
    if (t === EOT) break;
    if (s >= n && !(lex && lex.continues(bpe.vocab[t]))) break;  // past the length: only finish the last word
    out.push({ t: bpe.vocab[t], options: shown(d, tail, t) });
    written += bpe.vocab[t];
    c.push(t);
  }
  // never leave half a word, or a dangling space, at the end
  while (out.length && ((lex && !lex.complete(written)) || /^\s+$/.test(out[out.length - 1].t))) written = written.slice(0, -out.pop()!.t.length);
  return out;
}

ctx.onmessage = (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  switch (m.type) {
    case "init": {
      epoch = m.epoch; docs = m.docs; prompt = m.prompt; sample = m.sample;
      const text = docs.map((d) => d.text).join("\n");
      bpe = new BPE(text);
      lex = new Lexicon(text);
      lm = null; mem = null; phase = "read"; ready = false; ticks = 0;
      if (timer) { clearTimeout(timer); timer = 0; }
      publish(); schedule();
      break;
    }
    case "page": pageVisible = m.visible; schedule(); break;
    case "view": inView = m.inView; publish(); break;
    case "prompt": prompt = m.text; publish(); break;
    case "sample": sample = m.text; publish(); break;
    case "temp": temperature = m.temp; publish(); break;
    case "generate": {
      temperature = m.temp;
      ctx.postMessage({ type: "gen", id: m.id, steps: generate(m.text, m.n, m.temp, m.seed) });
      break;
    }
  }
};
