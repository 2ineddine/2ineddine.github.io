import React, { useCallback, useEffect, useRef, useState } from "react";
import { trackEvent } from "../lib/tracking";

/**
 * A real neural network trained live in the visitor's browser:
 * MLP 2 → 16 → 16 → 1 (tanh, sigmoid output), binary cross-entropy, Adam, full batch.
 * The canvas shows the predicted probability field as a dot matrix, the data points, and the decision boundary.
 * Visitors can add points (click; shift-click or the class switch for the other class) and switch datasets.
 */

type Lang = "en" | "fr";
type Pt = { x: number; y: number; c: 0 | 1 };
type DatasetId = "moons" | "circles" | "spiral" | "xor";

const H = 16;                       // hidden width
const ASPECT = 0.75;                // canvas height / width; data y range is ±ASPECT
const N_PARAMS = H * 2 + H + H * H + H + H + 1;
const O = { W1: 0, b1: H * 2, W2: H * 3, b2: H * 3 + H * H, W3: H * 4 + H * H, b3: H * 5 + H * H };

/* ---------- data ---------- */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function gauss(r: () => number) { return Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r()); }

function makeData(id: DatasetId, seed = 7): Pt[] {
  const r = rng(seed), pts: Pt[] = [], n = 80;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    if (id === "moons") {
      const a = Math.PI * t;
      pts.push({ x: Math.cos(a) + 0.13 * gauss(r), y: Math.sin(a) + 0.13 * gauss(r), c: 1 });
      pts.push({ x: 1 - Math.cos(a) + 0.13 * gauss(r), y: 0.45 - Math.sin(a) + 0.13 * gauss(r), c: 0 });
    } else if (id === "circles") {
      const a = 2 * Math.PI * r();
      const ri = 0.4 + 0.11 * gauss(r), ro = 0.9 + 0.11 * gauss(r);
      pts.push({ x: ri * Math.cos(a), y: ri * Math.sin(a), c: 1 });
      const b = 2 * Math.PI * r();
      pts.push({ x: ro * Math.cos(b), y: ro * Math.sin(b), c: 0 });
    } else if (id === "spiral") {
      const rad = 0.12 + 0.88 * t, a = 1.75 * Math.PI * t;
      pts.push({ x: rad * Math.cos(a) + 0.045 * gauss(r), y: rad * Math.sin(a) + 0.045 * gauss(r), c: 1 });
      pts.push({ x: -rad * Math.cos(a) + 0.045 * gauss(r), y: -rad * Math.sin(a) + 0.045 * gauss(r), c: 0 });
    } else {
      for (let k = 0; k < 2; k++) {
        let x = 0, y = 0;
        x = r() * 2 - 1; y = r() * 2 - 1;
        const flip = r() < 0.04;   // a little label noise, like real data
        pts.push({ x, y, c: (x * y > 0) !== flip ? 1 : 0 });
      }
    }
  }
  // centre and fit inside the canvas (keeps shapes round)
  const mx = pts.reduce((s, p) => s + p.x, 0) / pts.length, my = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  const ex = Math.max(...pts.map((p) => Math.abs(p.x - mx))), ey = Math.max(...pts.map((p) => Math.abs(p.y - my)));
  const k = Math.min(0.88 / ex, (ASPECT - 0.1) / ey);
  return pts.map((p) => ({ x: (p.x - mx) * k, y: (p.y - my) * k, c: p.c }));
}

/* ---------- network ---------- */
type Net = { w: Float64Array; m: Float64Array; v: Float64Array; t: number };

function initNet(seed: number): Net {
  const r = rng(seed), w = new Float64Array(N_PARAMS);
  const fill = (o: number, n: number, fanIn: number, fanOut: number) => { const a = Math.sqrt(6 / (fanIn + fanOut)); for (let i = 0; i < n; i++) w[o + i] = (r() * 2 - 1) * a; };
  fill(O.W1, H * 2, 2, H); fill(O.W2, H * H, H, H); fill(O.W3, H, H, 1);
  return { w, m: new Float64Array(N_PARAMS), v: new Float64Array(N_PARAMS), t: 0 };
}

const h1 = new Float64Array(H), h2 = new Float64Array(H), d1 = new Float64Array(H), d2 = new Float64Array(H);

function forward(w: Float64Array, x: number, y: number): number {
  for (let j = 0; j < H; j++) h1[j] = Math.tanh(w[O.W1 + j * 2] * x * 1.6 + w[O.W1 + j * 2 + 1] * y * 1.6 + w[O.b1 + j]);
  for (let k = 0; k < H; k++) {
    let s = w[O.b2 + k];
    for (let j = 0; j < H; j++) s += w[O.W2 + k * H + j] * h1[j];
    h2[k] = Math.tanh(s);
  }
  let z = w[O.b3];
  for (let k = 0; k < H; k++) z += w[O.W3 + k] * h2[k];
  return 1 / (1 + Math.exp(-z));
}

/** One Adam step on the full batch; returns the mean binary cross-entropy before the step. */
function step(net: Net, pts: Pt[], g: Float64Array, lr = 0.006): number {
  const w = net.w;
  g.fill(0);
  let loss = 0;
  for (const p of pts) {
    const pr = forward(w, p.x, p.y);
    loss -= p.c ? Math.log(pr + 1e-9) : Math.log(1 - pr + 1e-9);
    const dz = pr - p.c;
    g[O.b3] += dz;
    for (let k = 0; k < H; k++) { g[O.W3 + k] += dz * h2[k]; d2[k] = dz * w[O.W3 + k] * (1 - h2[k] * h2[k]); g[O.b2 + k] += d2[k]; }
    for (let j = 0; j < H; j++) {
      let s = 0;
      for (let k = 0; k < H; k++) { g[O.W2 + k * H + j] += d2[k] * h1[j]; s += d2[k] * w[O.W2 + k * H + j]; }
      d1[j] = s * (1 - h1[j] * h1[j]);
      g[O.W1 + j * 2] += d1[j] * p.x * 1.6; g[O.W1 + j * 2 + 1] += d1[j] * p.y * 1.6; g[O.b1 + j] += d1[j];
    }
  }
  const n = pts.length || 1;
  net.t++;
  const b1 = 0.9, b2 = 0.999, c1 = 1 - Math.pow(b1, net.t), c2 = 1 - Math.pow(b2, net.t);
  for (let i = 0; i < N_PARAMS; i++) {
    const gi = g[i] / n + 1.5e-3 * w[i];   // weight decay keeps the probability field smooth
    net.m[i] = b1 * net.m[i] + (1 - b1) * gi;
    net.v[i] = b2 * net.v[i] + (1 - b2) * gi * gi;
    w[i] -= (lr * (net.m[i] / c1)) / (Math.sqrt(net.v[i] / c2) + 1e-8);
  }
  return loss / n;
}

function metrics(w: Float64Array, pts: Pt[]) {
  const s = pts.map((p) => ({ p: forward(w, p.x, p.y), c: p.c }));
  const acc = s.filter((o) => (o.p >= 0.5 ? 1 : 0) === o.c).length / (s.length || 1);
  s.sort((a, b) => a.p - b.p);
  let rankSum = 0, nPos = 0;
  s.forEach((o, i) => { if (o.c) { rankSum += i + 1; nPos++; } });
  const nNeg = s.length - nPos;
  const auc = nPos && nNeg ? (rankSum - (nPos * (nPos + 1)) / 2) / (nPos * nNeg) : 0.5;
  return { acc, auc };
}

/* ---------- component ---------- */
const DATASETS: DatasetId[] = ["moons", "circles", "spiral", "xor"];

type Stats = { epoch: number; loss: number; acc: number; auc: number; hist: number[] };

export default function LiveLab({ language = "en" }: { language?: Lang }) {
  const fr = language === "fr";
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [dataset, setDataset] = useState<DatasetId>("moons");
  const [cls, setCls] = useState<0 | 1>(1);
  const [stats, setStats] = useState<Stats>({ epoch: 0, loss: 0.69, acc: 0.5, auc: 0.5, hist: [] });
  const [running, setRunning] = useState(true);

  const S = useRef({
    pts: makeData("moons"), net: initNet(1), g: new Float64Array(N_PARAMS), epoch: 0, hist: [] as number[],
    touched: false, settledAt: 0, colors: { a: "#c6ff3d", b: "#4cc9ff", text: "#e8ecef", bg: "#0b0e12" },
    cssW: 0, cssH: 0, dpr: 1,
  });

  const readColors = useCallback(() => {
    const el = wrapRef.current;
    if (!el) return;
    const cs = getComputedStyle(el);
    const v = (n: string, f: string) => cs.getPropertyValue(n).trim() || f;
    S.current.colors = { a: v("--lab-a", "#c6ff3d"), b: v("--lab-b", "#4cc9ff"), text: v("--text", "#e8ecef"), bg: v("--lab-bg", "#0b0e12") };
  }, []);

  const draw = useCallback(() => {
    const cv = canvasRef.current, st = S.current;
    if (!cv || !st.cssW) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const { cssW: W, cssH: Hh, dpr, colors } = st;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, W, Hh);
    const cell = W < 420 ? 9 : 11, cols = Math.ceil(W / cell), rows = Math.ceil(Hh / cell);
    const toX = (x: number) => ((x + 1) / 2) * W, toY = (y: number) => ((ASPECT - y) / (2 * ASPECT)) * Hh;
    // probability field as a dot matrix
    for (let r = 0; r < rows; r++) {
      const y = ASPECT - ((r + 0.5) * cell / Hh) * 2 * ASPECT;
      for (let c = 0; c < cols; c++) {
        const x = ((c + 0.5) * cell / W) * 2 - 1;
        const p = forward(st.net.w, x, y), conf = Math.abs(p - 0.5) * 2;
        const edge = conf < 0.12;
        ctx.globalAlpha = edge ? 0.95 : 0.12 + 0.5 * conf;
        ctx.fillStyle = edge ? colors.text : p > 0.5 ? colors.a : colors.b;
        const s = edge ? 2.2 : 1.4 + 2.2 * conf;
        ctx.fillRect(c * cell + (cell - s) / 2, r * cell + (cell - s) / 2, s, s);
      }
    }
    ctx.globalAlpha = 1;
    // data points: class 1 = disc, class 0 = square
    for (const p of st.pts) {
      const x = toX(p.x), y = toY(p.y);
      ctx.fillStyle = p.c ? colors.a : colors.b;
      ctx.strokeStyle = colors.bg;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (p.c) ctx.arc(x, y, 3.6, 0, Math.PI * 2); else ctx.rect(x - 3.3, y - 3.3, 6.6, 6.6);
      ctx.fill(); ctx.stroke();
    }
  }, []);

  // size the canvas to its box
  useEffect(() => {
    const cv = canvasRef.current, box = wrapRef.current;
    if (!cv || !box) return;
    readColors();
    const fit = () => {
      const w = cv.clientWidth, h = Math.round(w * ASPECT), dpr = Math.min(window.devicePixelRatio || 1, 2);
      Object.assign(S.current, { cssW: w, cssH: h, dpr });
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      draw();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(cv);
    const mo = new MutationObserver(() => { readColors(); draw(); });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => { ro.disconnect(); mo.disconnect(); };
  }, [draw, readColors]);

  // training loop: runs only while visible; reduced motion = train to convergence once, then draw
  useEffect(() => {
    const st = S.current;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const publish = () => {
      const m = metrics(st.net.w, st.pts);
      // whole run, downsampled to ≤ 80 points for the sparkline
      const every = Math.max(1, Math.ceil(st.hist.length / 80));
      const hist = st.hist.filter((_, i) => i % every === 0);
      setStats({ epoch: st.epoch, loss: st.hist[st.hist.length - 1] ?? 0.69, acc: m.acc, auc: m.auc, hist });
    };
    if (reduce) {
      for (let i = 0; i < 2500; i++) { st.hist.push(step(st.net, st.pts, st.g)); st.epoch++; }
      draw(); publish(); setRunning(false);
      return;
    }
    let raf = 0, visible = true, frame = 0, alive = true;
    const loop = () => {
      raf = 0;
      if (!alive || !visible || document.hidden) return;
      for (let i = 0; i < 2; i++) { st.hist.push(step(st.net, st.pts, st.g)); st.epoch++; }
      if (st.hist.length > 4000) st.hist.splice(0, st.hist.length - 4000);
      frame++;
      draw();
      if (frame % 8 === 0) {
        publish();
        // once a dataset is learnt, move on to the next one by itself (until the visitor takes over)
        const loss = st.hist[st.hist.length - 1];
        // "learnt" = the loss has stopped improving; show the result for a few seconds before moving on
        const old = st.hist[st.hist.length - 120];
        if (!st.touched && st.epoch > 600 && old !== undefined && old - loss < 0.004) {
          if (!st.settledAt) st.settledAt = performance.now();
          else if (performance.now() - st.settledAt > 4500) {
            st.settledAt = 0;
            setDataset((d) => DATASETS[(DATASETS.indexOf(d) + 1) % DATASETS.length]);
          }
        }
      }
      raf = requestAnimationFrame(loop);
    };
    const kick = () => { if (!raf && alive && visible && !document.hidden) raf = requestAnimationFrame(loop); };
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; setRunning(visible); kick(); });
    if (wrapRef.current) io.observe(wrapRef.current);
    document.addEventListener("visibilitychange", kick);
    const start = window.setTimeout(kick, 400); // let the page paint first
    return () => { alive = false; cancelAnimationFrame(raf); window.clearTimeout(start); io.disconnect(); document.removeEventListener("visibilitychange", kick); };
  }, [draw]);

  // dataset switch: new points, fresh weights (the visitor sees it learn from scratch)
  useEffect(() => {
    const st = S.current;
    st.pts = makeData(dataset, 7 + DATASETS.indexOf(dataset));
    st.net = initNet(1 + DATASETS.indexOf(dataset));
    st.epoch = 0; st.hist = []; st.settledAt = 0;
    draw();
  }, [dataset, draw]);

  const addPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const cv = canvasRef.current, st = S.current;
    if (!cv) return;
    const r = cv.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 2 - 1, y = ASPECT - ((e.clientY - r.top) / r.height) * 2 * ASPECT;
    const c = (e.shiftKey ? 1 - cls : cls) as 0 | 1;
    st.touched = true;
    st.pts = [...st.pts.slice(-399), { x, y, c }];
    trackEvent("lab-point");
    draw();
  };

  const reset = () => {
    const st = S.current;
    st.touched = true;
    st.net = initNet(Math.floor(Math.random() * 1e6));
    st.epoch = 0; st.hist = [];
    trackEvent("lab-reset");
    draw();
  };

  const pick = (d: DatasetId) => { S.current.touched = true; trackEvent("lab-dataset", d); setDataset(d); };

  // loss sparkline
  const spark = (() => {
    const h = stats.hist;
    if (h.length < 2) return "";
    const max = Math.max(...h), min = Math.min(...h);
    return h.map((v, i) => `${(i / (h.length - 1)) * 100},${(28 - ((v - min) / (max - min || 1)) * 26).toFixed(1)}`).join(" ");
  })();

  const L = fr
    ? { file: "modele_en_direct.ipynb", status: running ? "entraînement" : "en pause", hint: "clic : ajouter · maj : autre classe", arch: "MLP 2→16→16→1 · tanh · Adam · entraîné en direct dans votre navigateur", reset: "réinitialiser", data: "jeu de données", cls: "classe ajoutée" }
    : { file: "live_model.ipynb", status: running ? "training" : "paused", hint: "click: add a point · shift: other class", arch: "MLP 2→16→16→1 · tanh · Adam · trained live in your browser", reset: "reset weights", data: "dataset", cls: "class to add" };
  const names: Record<DatasetId, string> = fr ? { moons: "lunes", circles: "cercles", spiral: "spirale", xor: "xor" } : { moons: "moons", circles: "circles", spiral: "spiral", xor: "xor" };

  return (
    <div className="lab" ref={wrapRef}>
      <div className="lab-head">
        <span className="lab-file">{L.file}</span>
        <span className={`lab-status${running ? " on" : ""}`}><i />{L.status}</span>
      </div>
      <div className="lab-data" role="group" aria-label={L.data}>
        {DATASETS.map((d) => (
          <button key={d} type="button" className={d === dataset ? "on" : ""} aria-pressed={d === dataset} onClick={() => pick(d)}>{names[d]}</button>
        ))}
      </div>
      <canvas
        ref={canvasRef}
        className="lab-canvas"
        onPointerDown={addPoint}
        role="img"
        aria-label={fr
          ? `Réseau de neurones en cours d’entraînement sur le jeu « ${names[dataset]} » : précision ${(stats.acc * 100).toFixed(0)} %, AUC ${stats.auc.toFixed(3)}`
          : `Neural network training live on the “${names[dataset]}” dataset: accuracy ${(stats.acc * 100).toFixed(0)}%, AUC ${stats.auc.toFixed(3)}`}
      />
      <div className="lab-stats" aria-live="off">
        <div><span>epoch</span><b>{stats.epoch}</b></div>
        <div className="lab-loss">
          <span>loss</span><b>{stats.loss.toFixed(3)}</b>
          <svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><polyline points={spark} /></svg>
        </div>
        <div><span>acc</span><b>{(stats.acc * 100).toFixed(1)}%</b></div>
        <div><span>AUC</span><b>{stats.auc.toFixed(3)}</b></div>
        <div><span>Gini</span><b>{(2 * stats.auc - 1).toFixed(3)}</b></div>
      </div>
      <div className="lab-foot">
        <div className="lab-class" role="group" aria-label={L.cls}>
          <button type="button" className={cls === 1 ? "on a" : "a"} aria-pressed={cls === 1} onClick={() => setCls(1)}><i />A</button>
          <button type="button" className={cls === 0 ? "on b" : "b"} aria-pressed={cls === 0} onClick={() => setCls(0)}><i />B</button>
        </div>
        <span className="lab-hint">{L.hint}</span>
        <button type="button" className="lab-reset" onClick={reset}>↺ {L.reset}</button>
      </div>
      <p className="lab-arch">{L.arch}</p>
    </div>
  );
}
