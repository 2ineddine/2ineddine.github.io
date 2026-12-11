/**
 * A tiny, real language-model stack that trains in the visitor's browser (inside a Web Worker):
 *  - BPE tokenizer learnt from scratch on the profile text (GPT-style: leading space kept in the token)
 *  - MLP language model (Bengio et al., 2003): 3 previous tokens -> embeddings -> tanh -> softmax,
 *    Adam with cosine learning-rate decay and gradient clipping (stable on every seed tested)
 * No DOM, no React: imported by lm.worker.ts.
 */

export const EOT = 0;   // end of text / document separator
export const UNK = 1;   // character never seen in the training text

const WORD = "A-Za-z0-9À-ÖØ-öø-ÿŒœ";
const PRE = new RegExp(`\\s?[${WORD}]+|\\s?[^\\s${WORD}]|\\s+`, "g");
export const pretokenize = (text: string): string[] => text.match(PRE) || [];

/* ---------------- BPE tokenizer ---------------- */

export class BPE {
  vocab: string[] = ["<|eot|>", "<unk>"];
  index = new Map<string, number>();
  merges: [string, string][] = [];
  private ranks = new Map<string, number>();
  private words: { sym: string[]; n: number }[] = [];
  private cache = new Map<string, string[]>();
  // incremental pair statistics: count of each adjacent pair, and which words contain it
  private pairs = new Map<string, number>();
  private where = new Map<string, Set<number>>();
  baseSize = 0;

  constructor(corpus: string) {
    const counts = new Map<string, number>();
    for (const w of pretokenize(corpus)) counts.set(w, (counts.get(w) || 0) + 1);
    const chars = new Map<string, number>();
    counts.forEach((n, w) => {
      const sym = Array.from(w);
      this.words.push({ sym, n });
      sym.forEach((c) => chars.set(c, (chars.get(c) || 0) + n));
    });
    Array.from(chars.entries()).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).forEach(([c]) => this.add(c));
    this.baseSize = this.vocab.length;
    for (let wi = 0; wi < this.words.length; wi++) this.count(wi, 1);
  }

  /** add (sign 1) or remove (sign -1) one word's adjacent pairs from the statistics */
  private count(wi: number, sign: 1 | -1) {
    const { sym, n } = this.words[wi];
    for (let i = 0; i < sym.length - 1; i++) {
      const k = sym[i] + "\u0000" + sym[i + 1];
      const v = (this.pairs.get(k) || 0) + sign * n;
      if (v > 0) this.pairs.set(k, v); else this.pairs.delete(k);
      if (sign > 0) {
        let set = this.where.get(k);
        if (!set) this.where.set(k, (set = new Set()));
        set.add(wi);
      }
    }
  }

  private add(tok: string) { this.index.set(tok, this.vocab.length); this.vocab.push(tok); }

  /**
   * Learns one merge (the most frequent adjacent pair; ties go to the smallest pair). Returns it, or null when no
   * pair occurs twice. Only the words that contain the pair are updated, so learning a vocabulary is fast.
   */
  step(): [string, string] | null {
    let best = "", bestN = 1;
    this.pairs.forEach((n, k) => { if (n > bestN || (n === bestN && best && k < best)) { best = k; bestN = n; } });
    if (!best) return null;
    const [a, b] = best.split("\u0000") as [string, string];
    const ab = a + b;
    const touched = this.where.get(best);
    this.where.delete(best);
    touched?.forEach((wi) => {
      const w = this.words[wi], s = w.sym;
      if (s.length < 2) return;
      this.count(wi, -1);
      const out: string[] = [];
      for (let i = 0; i < s.length; i++) {
        if (i < s.length - 1 && s[i] === a && s[i + 1] === b) { out.push(ab); i++; } else out.push(s[i]);
      }
      w.sym = out;
      this.count(wi, 1);
    });
    this.ranks.set(best, this.merges.length);
    this.merges.push([a, b]);
    if (!this.index.has(ab)) this.add(ab);
    this.cache.clear();
    return [a, b];
  }

  /** Standard BPE encoding of one pre-token: apply learnt merges in the order they were learnt. */
  private encodeWord(w: string): string[] {
    const hit = this.cache.get(w);
    if (hit) return hit;
    let sym = Array.from(w);
    for (;;) {
      let bestRank = Infinity, at = -1;
      for (let i = 0; i < sym.length - 1; i++) {
        const r = this.ranks.get(sym[i] + "\u0000" + sym[i + 1]);
        if (r !== undefined && r < bestRank) { bestRank = r; at = i; }
      }
      if (at < 0) break;
      const [a, b] = this.merges[bestRank];
      const out: string[] = [];
      for (let i = 0; i < sym.length; i++) {
        if (i < sym.length - 1 && sym[i] === a && sym[i + 1] === b) { out.push(a + b); i++; } else out.push(sym[i]);
      }
      sym = out;
    }
    this.cache.set(w, sym);
    return sym;
  }

  pieces(text: string): string[] { return pretokenize(text).flatMap((w) => this.encodeWord(w)); }
  ids(pieces: string[]): number[] { return pieces.map((p) => this.index.get(p) ?? UNK); }
  encode(text: string): number[] { return this.ids(this.pieces(text)); }
}

/* ---------------- MLP language model ---------------- */

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export type LMSize = { C?: number; E?: number; H?: number; end?: number };
export class MLPLM {
  readonly C: number; readonly E: number; readonly H: number; readonly end: number;
  readonly V: number;
  w: Float32Array; private g: Float32Array; private m: Float32Array; private v: Float32Array;
  private oEmb = 0; private oW1: number; private oB1: number; private oW2: number; private oB2: number;
  private t = 0;
  private x: Float32Array; private h: Float32Array; private p: Float32Array; private dh: Float32Array; private dx: Float32Array;
  private rand: () => number;
  data: Int32Array = new Int32Array(0);
  private pos: Int32Array = new Int32Array(0);
  steps = 0;
  get nParams() { return this.w.length; }
  /** Learning rate: 0.012 for the first 300 steps, then cosine decay to 0.0012 at `end` (stable end state). */
  lrAt(step: number) {
    const hi = 0.012, lo = 0.0012, warm = 300, end = this.end;
    if (step < warm) return hi;
    const t = Math.min(1, (step - warm) / (end - warm));
    return lo + (hi - lo) * 0.5 * (1 + Math.cos(Math.PI * t));
  }

  /** C tokens of context, E-dim embeddings, H hidden units; the learning rate decays until step `end`. */
  constructor(V: number, seed = 1, size: LMSize = {}) {
    this.V = V;
    this.C = size.C ?? 3; this.E = size.E ?? 16; this.H = size.H ?? 48; this.end = size.end ?? 1800;
    const { C, E, H } = this;
    this.oW1 = V * E; this.oB1 = this.oW1 + C * E * H; this.oW2 = this.oB1 + H; this.oB2 = this.oW2 + H * V;
    const n = this.oB2 + V;
    this.w = new Float32Array(n); this.g = new Float32Array(n); this.m = new Float32Array(n); this.v = new Float32Array(n);
    this.x = new Float32Array(C * E); this.h = new Float32Array(H); this.p = new Float32Array(V);
    this.dh = new Float32Array(H); this.dx = new Float32Array(C * E);
    this.rand = rng(seed);
    this.reset(seed);
  }

  reset(seed: number) {
    const r = rng(seed), { V, C, E, H } = this;
    const u = (a: number) => (r() * 2 - 1) * a;
    for (let i = 0; i < V * E; i++) this.w[this.oEmb + i] = u(0.5);
    const a1 = Math.sqrt(3 / (C * E));
    for (let i = 0; i < C * E * H; i++) this.w[this.oW1 + i] = u(a1);
    for (let i = 0; i < H; i++) this.w[this.oB1 + i] = 0;
    for (let i = 0; i < H * V; i++) this.w[this.oW2 + i] = u(0.05);
    for (let i = 0; i < V; i++) this.w[this.oB2 + i] = 0;
    this.m.fill(0); this.v.fill(0); this.t = 0; this.steps = 0;
  }

  /** Training text as token ids; documents separated by EOT. Each position predicts its token from the C before. */
  setData(ids: number[]) {
    this.data = Int32Array.from(ids);
    const pos: number[] = [];
    for (let i = 1; i < ids.length; i++) pos.push(i);
    this.pos = Int32Array.from(pos);
  }

  private ctxAt(i: number, out: number[]) {
    for (let j = 0; j < this.C; j++) {
      const k = i - this.C + j;
      out[j] = k < 0 ? EOT : this.data[k];
    }
  }

  /** Forward pass for a context; fills this.p with next-token probabilities. */
  forward(ctx: number[]) {
    const { C, E, H, V, w, x, h, p } = this;
    for (let j = 0; j < C; j++) {
      const t = ctx[ctx.length - C + j] ?? EOT, o = this.oEmb + (t < 0 ? EOT : t) * E;
      for (let e = 0; e < E; e++) x[j * E + e] = w[o + e];
    }
    for (let k = 0; k < H; k++) h[k] = w[this.oB1 + k];
    for (let i = 0; i < C * E; i++) {
      const xi = x[i], o = this.oW1 + i * H;
      for (let k = 0; k < H; k++) h[k] += xi * w[o + k];
    }
    for (let k = 0; k < H; k++) h[k] = Math.tanh(h[k]);
    for (let q = 0; q < V; q++) p[q] = w[this.oB2 + q];
    for (let k = 0; k < H; k++) {
      const hk = h[k], o = this.oW2 + k * V;
      for (let q = 0; q < V; q++) p[q] += hk * w[o + q];
    }
    let mx = -Infinity;
    for (let q = 0; q < V; q++) if (p[q] > mx) mx = p[q];
    let s = 0;
    for (let q = 0; q < V; q++) { p[q] = Math.exp(p[q] - mx); s += p[q]; }
    for (let q = 0; q < V; q++) p[q] /= s;
    return p;
  }

  /** One Adam step on a random minibatch. Returns the mean cross-entropy (nats). */
  step(batch = 24, lr = this.lrAt(this.steps)): number {
    const { C, E, H, V, w, g, x, h, p, dh, dx } = this;
    if (!this.pos.length) return 0;
    g.fill(0);
    const ctx: number[] = new Array(this.C).fill(0);
    let loss = 0;
    for (let b = 0; b < batch; b++) {
      const i = this.pos[Math.floor(this.rand() * this.pos.length)];
      this.ctxAt(i, ctx);
      const y = this.data[i];
      this.forward(ctx);
      loss -= Math.log(p[y] + 1e-9);
      p[y] -= 1;                                  // p is now dL/dlogits
      for (let q = 0; q < V; q++) g[this.oB2 + q] += p[q];
      for (let k = 0; k < H; k++) {
        const hk = h[k], o = this.oW2 + k * V;
        let acc = 0;
        for (let q = 0; q < V; q++) { g[o + q] += hk * p[q]; acc += w[o + q] * p[q]; }
        dh[k] = acc * (1 - hk * hk);
      }
      for (let k = 0; k < H; k++) g[this.oB1 + k] += dh[k];
      for (let i2 = 0; i2 < C * E; i2++) {
        const xi = x[i2], o = this.oW1 + i2 * H;
        let acc = 0;
        for (let k = 0; k < H; k++) { g[o + k] += xi * dh[k]; acc += w[o + k] * dh[k]; }
        dx[i2] = acc;
      }
      for (let j = 0; j < C; j++) {
        const o = this.oEmb + ctx[j] * E;
        for (let e = 0; e < E; e++) g[o + e] += dx[j * E + e];
      }
    }
    // gradient clipping (global norm <= 1) keeps a rare bad batch from wrecking what was learnt
    let norm = 0;
    for (let i = 0; i < g.length; i++) norm += g[i] * g[i];
    norm = Math.sqrt(norm) / batch;
    const clip = norm > 1 ? 1 / norm : 1;
    // Adam
    this.t++;
    const b1 = 0.9, b2 = 0.999, c1 = 1 - Math.pow(b1, this.t), c2 = 1 - Math.pow(b2, this.t), inv = clip / batch;
    const { m, v } = this;
    for (let i = 0; i < w.length; i++) {
      const gi = g[i] * inv;
      if (gi === 0 && m[i] === 0) continue;
      m[i] = b1 * m[i] + (1 - b1) * gi;
      v[i] = b2 * v[i] + (1 - b2) * gi * gi;
      w[i] -= (lr * (m[i] / c1)) / (Math.sqrt(v[i] / c2) + 1e-8);
    }
    this.steps++;
    return loss / batch;
  }

  /** Top-1 accuracy and mean loss on n random training positions. */
  evaluate(n = 128) {
    const ctx: number[] = new Array(this.C).fill(0);
    let hit = 0, loss = 0;
    for (let s = 0; s < n; s++) {
      const i = this.pos[Math.floor(this.rand() * this.pos.length)];
      this.ctxAt(i, ctx);
      const p = this.forward(ctx), y = this.data[i];
      let best = 0;
      for (let q = 1; q < this.V; q++) if (p[q] > p[best]) best = q;
      if (best === y) hit++;
      loss -= Math.log(p[y] + 1e-9);
    }
    return { acc: hit / n, loss: loss / n };
  }

  topK(ctx: number[], k = 8): { id: number; p: number }[] {
    const p = this.forward(ctx.length ? ctx : [EOT]);
    const ids = Array.from({ length: this.V }, (_, i) => i).filter((i) => i !== UNK);
    ids.sort((a, b) => p[b] - p[a]);
    return ids.slice(0, k).map((id) => ({ id, p: p[id] }));
  }

  /** Samples up to n tokens (stops at EOT). Temperature < 1 = safer, > 1 = more surprising. */
  generate(ctx: number[], n: number, temp: number, seed: number): number[] {
    const r = rng(seed), out: number[] = [], c = ctx.length ? ctx.slice() : [EOT];
    for (let s = 0; s < n; s++) {
      const p = this.forward(c);
      let z = 0;
      const q = new Float64Array(this.V);
      for (let i = 0; i < this.V; i++) { q[i] = i === UNK ? 0 : Math.pow(p[i], 1 / temp); z += q[i]; }
      let u = r() * z, t = 0;
      for (; t < this.V - 1; t++) { u -= q[t]; if (u <= 0) break; }
      if (t === EOT) break;
      out.push(t); c.push(t);
    }
    return out;
  }

}

export type Doc = { id: string; title: string; text: string; url?: string };

/**
 * Constrained decoding: the set of words seen in the training text.
 * While generating, a token is allowed only if every word it completes is a known word and
 * the word still being written is the start of a known word, so the demo never invents words.
 */
// apostrophes and hyphens belong to the word ("c’est", "fine-tuning"), so a lone "c" or a made-up
// compound does not count as a known word
const LEX_CH = `${WORD}’'\\-`;
const LEX_WORD = new RegExp(`[${LEX_CH}]+`, "g");
const LEX_TAIL = new RegExp(`[${LEX_CH}]+$`);
const BOUNDARY_END = new RegExp(`[^${LEX_CH}]$`);
const LEX_START = new RegExp(`^[${LEX_CH}]`);
export class Lexicon {
  private words = new Set<string>();
  private prefixes = new Set<string>();
  constructor(text: string) {
    for (const w of text.match(LEX_WORD) || []) {
      // as written, or with the first letter's case swapped ("Model" / "model"), never "mOdEl"
      const head = w[0] === w[0].toLowerCase() ? w[0].toUpperCase() : w[0].toLowerCase();
      for (const v of [w, head + w.slice(1)]) {
        this.words.add(v);
        for (let i = 1; i <= v.length; i++) this.prefixes.add(v.slice(0, i));
      }
    }
  }
  /** known words that start with `tail` and are longer (what else the word being written could become) */
  completions(tail: string, k = 3): string[] {
    const out: string[] = [];
    if (!tail) return out;
    this.words.forEach((w) => { if (out.length < 40 && w.length > tail.length && w.startsWith(tail)) out.push(w); });
    return out.sort((a, b) => a.length - b.length).slice(0, k);
  }
  /** true when the token glues onto the word before it instead of starting a new one */
  continues(token: string): boolean { return LEX_START.test(token); }
  /** true when the text does not end in the middle of a word */
  complete(text: string): boolean { return this.allows(this.tail(text), " "); }
  /** the part of the last word that is still being written ("" after a space or punctuation) */
  tail(text: string): string {
    const m = text.match(LEX_TAIL);
    return m ? m[0] : "";
  }
  allows(tail: string, token: string): boolean {
    const s = tail + token;
    const parts = s.match(LEX_WORD) || [];
    if (!parts.length) return true;
    const open = !BOUNDARY_END.test(s);  // last word not finished yet
    // a word the visitor started typing that the model never read: don't judge its ending
    const skipFirst = tail !== "" && !this.prefixes.has(tail);
    for (let i = 0; i < parts.length; i++) {
      if (i === 0 && skipFirst) continue;
      const last = i === parts.length - 1;
      if (last && open ? !this.prefixes.has(parts[i]) : !this.words.has(parts[i])) return false;
    }
    return true;
  }
}

/**
 * Exact-phrase memory, in the spirit of the "infini-gram" (Liu et al., 2024) and kNN-LM (Khandelwal et al., 2020):
 * finds the longest end of the context that also occurs in the training text and counts which token came next
 * there. Blended with the neural network's guess, it keeps a tiny model fluent on a large text.
 */
export class PhraseMemory {
  private after = new Map<number, number[]>();   // token -> positions of the token that follows it
  constructor(private data: Int32Array, private maxN = 12) {
    for (let i = 1; i < data.length; i++) {
      const t = data[i - 1];
      let a = this.after.get(t);
      if (!a) this.after.set(t, (a = []));
      a.push(i);
    }
  }
  /**
   * n = length (in tokens) of the longest matching phrase, p = what followed it (0 everywhere when n = 0),
   * at = where in the training text those matches continue (to cite the source).
   */
  next(ctx: number[], V: number): { n: number; p: Float64Array; at: number[] } {
    const p = new Float64Array(V);
    const pos = this.after.get(ctx[ctx.length - 1]);
    if (!pos) return { n: 0, p, at: [] };
    const { data, maxN } = this;
    let best = 0;
    const at: number[] = [];
    for (const i of pos) {
      let n = 1;
      while (n < maxN && n < ctx.length && i - 1 - n >= 0 && data[i - 1 - n] === ctx[ctx.length - 1 - n]) n++;
      if (n > best) { best = n; at.length = 0; }
      if (n === best) at.push(i);
    }
    for (const i of at) p[data[i]] += 1 / at.length;
    return { n: best, p, at };
  }
}
