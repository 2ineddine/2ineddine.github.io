import React, { useEffect, useRef } from "react";

/**
 * Generated project covers, drawn on a canvas in the site's colours.
 * Where a project reports a number, the drawing is built from it: the ROC curves have the reported AUCs,
 * the concentration curve has the reported Gini, the loss curve goes from the reported start to end value.
 */

type Pal = { bg: string; text: string; muted: string; faint: string; line: string; a: string; b: string; c: string; d: string };
type Draw = (g: CanvasRenderingContext2D, W: number, H: number, p: Pal, r: () => number) => void;

function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

// standard normal CDF and its inverse (Acklam), for binormal ROC curves
function Phi(x: number) {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989423 * Math.exp((-x * x) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return x > 0 ? 1 - p : p;
}
function PhiInv(p: number) {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const q = Math.min(Math.max(p, 1e-9), 1 - 1e-9);
  if (q < 0.02425) { const u = Math.sqrt(-2 * Math.log(q)); return (((((c[0] * u + c[1]) * u + c[2]) * u + c[3]) * u + c[4]) * u + c[5]) / ((((d[0] * u + d[1]) * u + d[2]) * u + d[3]) * u + 1); }
  if (q > 1 - 0.02425) { const u = Math.sqrt(-2 * Math.log(1 - q)); return -(((((c[0] * u + c[1]) * u + c[2]) * u + c[3]) * u + c[4]) * u + c[5]) / ((((d[0] * u + d[1]) * u + d[2]) * u + d[3]) * u + 1); }
  const u = q - 0.5, s = u * u;
  return ((((((a[0] * s + a[1]) * s + a[2]) * s + a[3]) * s + a[4]) * s + a[5]) * u) / (((((b[0] * s + b[1]) * s + b[2]) * s + b[3]) * s + b[4]) * s + 1);
}

const mono = (g: CanvasRenderingContext2D, px: number) => { g.font = `${px}px 'Geist Mono', ui-monospace, monospace`; };
function label(g: CanvasRenderingContext2D, txt: string, x: number, y: number, col: string, px = 10, align: CanvasTextAlign = "left") {
  mono(g, px); g.fillStyle = col; g.textAlign = align; g.textBaseline = "alphabetic"; g.fillText(txt, x, y);
}
function dotGrid(g: CanvasRenderingContext2D, W: number, H: number, p: Pal, step = 18) {
  g.fillStyle = p.line;
  for (let y = step / 2; y < H; y += step) for (let x = step / 2; x < W; x += step) g.fillRect(x, y, 1, 1);
}
/** plot area with axes, returns mappers from [0,1]² */
function frame(g: CanvasRenderingContext2D, x0: number, y0: number, w: number, h: number, p: Pal) {
  g.strokeStyle = p.line; g.lineWidth = 1;
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0, y0 + h); g.lineTo(x0 + w, y0 + h); g.stroke();
  for (let i = 1; i < 5; i++) { g.fillStyle = p.line; for (let x = x0; x < x0 + w; x += 4) g.fillRect(x, y0 + h - (h * i) / 5, 1, 1); }
  return { X: (u: number) => x0 + u * w, Y: (v: number) => y0 + h - v * h };
}
function curve(g: CanvasRenderingContext2D, f: (u: number) => number, X: (u: number) => number, Y: (v: number) => number, col: string, width = 2, dash: number[] = []) {
  g.strokeStyle = col; g.lineWidth = width; g.setLineDash(dash); g.beginPath();
  for (let i = 0; i <= 120; i++) { const u = i / 120; const v = f(u); if (i) g.lineTo(X(u), Y(v)); else g.moveTo(X(u), Y(v)); }
  g.stroke(); g.setLineDash([]);
}

/* ---------- one drawing per project ---------- */
const DRAW: Record<string, Draw> = {
  // causal attention map + validation loss 0.46 → 0.19
  nvidia: (g, W, H, p, r) => {
    const n = 22, cell = Math.min((H - 56) / n, (W * 0.44) / n), x0 = 24, y0 = (H - n * cell) / 2 + 6;
    for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
      const w = Math.exp(-Math.abs(i - j) / 2.4) * 0.8 + (j === 0 ? 0.35 : 0) + r() * 0.12;
      g.globalAlpha = Math.min(1, 0.08 + w); g.fillStyle = w > 0.55 ? p.a : p.b;
      g.fillRect(x0 + j * cell + 1, y0 + i * cell + 1, cell - 2, cell - 2);
    }
    g.globalAlpha = 1;
    label(g, W < 520 ? "attention" : "attention · causal mask", x0, y0 - 10, p.muted);
    const px = W * 0.55, pw = W - px - 26, py = 40, ph = H - 92;
    const { X, Y } = frame(g, px, py, pw, ph, p);
    const lo = 0.1, hi = 0.52, v = (x: number) => (x - lo) / (hi - lo);
    curve(g, (u) => v(0.19 + 0.27 * Math.exp(-4.2 * u) + 0.012 * Math.sin(40 * u) * (1 - u)), X, Y, p.a, 2);
    label(g, "0.46", X(0) + 6, Y(v(0.46)) + 4, p.text);
    label(g, "0.19", X(1), Y(v(0.19)) - 10, p.a, 10, "right");
    label(g, "validation loss", px, py - 14, p.muted);
    label(g, "steps →", px + pw, py + ph + 18, p.faint, 10, "right");
  },

  // ROC curves at the reported AUCs (binormal, equal variance)
  "credit-scoring": (g, W, H, p) => {
    const s = Math.min(H - 70, W * 0.5), x0 = (W - s) / 2 - W * 0.12, y0 = (H - s) / 2 + 4;
    const { X, Y } = frame(g, x0, y0, s, s, p);
    curve(g, (u) => u, X, Y, p.line, 1, [3, 4]);
    const roc = (auc: number) => { const a = Math.SQRT2 * PhiInv(auc); return (u: number) => Phi(a + PhiInv(u)); };
    curve(g, roc(0.752), X, Y, p.b, 1.6, [5, 4]);
    // shade under the blend curve
    const f = roc(0.796);
    g.beginPath(); g.moveTo(X(0), Y(0));
    for (let i = 0; i <= 120; i++) g.lineTo(X(i / 120), Y(f(i / 120)));
    g.lineTo(X(1), Y(0)); g.closePath(); g.globalAlpha = 0.1; g.fillStyle = p.a; g.fill(); g.globalAlpha = 1;
    curve(g, f, X, Y, p.a, 2.2);
    label(g, "TPR", x0 - 8, y0 - 8, p.faint, 10, "right");
    label(g, "FPR →", x0 + s, y0 + s + 18, p.faint, 10, "right");
    const lx = x0 + s + 26;
    g.fillStyle = p.a; g.fillRect(lx, y0 + 18, 14, 2); label(g, "blend      AUC 0.796", lx + 22, y0 + 22, p.text);
    g.fillStyle = p.b; g.fillRect(lx, y0 + 40, 14, 2); label(g, "scorecard  AUC 0.752", lx + 22, y0 + 44, p.muted);
    label(g, "+8.9 Gini pts", lx + 22, y0 + 72, p.a);
  },

  // concentration (ordered Lorenz) curve with the reported Gini + lift by decile
  "motor-insurance": (g, W, H, p, r) => {
    const s = Math.min(H - 70, W * 0.42), x0 = 34, y0 = (H - s) / 2 + 4;
    const { X, Y } = frame(g, x0, y0, s, s, p);
    curve(g, (u) => u, X, Y, p.line, 1, [3, 4]);
    const G = 0.359, k = (1 + G) / (1 - G), L = (u: number) => 1 - Math.pow(1 - u, k);
    g.beginPath(); g.moveTo(X(0), Y(0));
    for (let i = 0; i <= 120; i++) g.lineTo(X(i / 120), Y(L(i / 120)));
    for (let i = 120; i >= 0; i--) g.lineTo(X(i / 120), Y(i / 120));
    g.closePath(); g.globalAlpha = 0.13; g.fillStyle = p.a; g.fill(); g.globalAlpha = 1;
    curve(g, L, X, Y, p.a, 2.2);
    label(g, "Gini 0.359", X(0.42), Y(0.86), p.a, 11);
    label(g, "share of claims", x0, y0 - 10, p.faint);
    // lift: actual vs predicted by decile
    const bx = W * 0.56, bw = W - bx - 26, by = y0, bh = s;
    const base = (d: number) => 0.14 + 0.86 * Math.pow(d / 9, 2.4);
    for (let d = 0; d < 10; d++) {
      const w = bw / 10, h = base(d) * (0.92 + r() * 0.16) * bh;
      g.fillStyle = p.b; g.globalAlpha = 0.35; g.fillRect(bx + d * w + 2, by + bh - h, w - 4, h); g.globalAlpha = 1;
    }
    g.strokeStyle = p.a; g.lineWidth = 1.8; g.beginPath();
    for (let d = 0; d < 10; d++) { const w = bw / 10, x = bx + d * w + w / 2, y = by + bh - base(d) * bh; if (d) g.lineTo(x, y); else g.moveTo(x, y); }
    g.stroke();
    for (let d = 0; d < 10; d++) { const w = bw / 10; g.fillStyle = p.a; g.beginPath(); g.arc(bx + d * w + w / 2, by + bh - base(d) * bh, 2.6, 0, 7); g.fill(); }
    g.strokeStyle = p.line; g.beginPath(); g.moveTo(bx, by + bh); g.lineTo(bx + bw, by + bh); g.stroke();
    label(g, "lift · predicted vs actual", bx, by - 10, p.faint);
    label(g, "deciles →", bx + bw, by + bh + 18, p.faint, 10, "right");
  },

  // dense optical flow around a moving object, as a quiver plot
  motion: (g, W, H, p) => {
    const step = 26, cx = W * 0.56, cy = H * 0.5;
    for (let y = step; y < H - 10; y += step) for (let x = step; x < W - 10; x += step) {
      const dx = x - cx, dy = y - cy, d2 = (dx * dx) / 9000 + (dy * dy) / 5200;
      const m = Math.exp(-d2);
      const u = 0.9 * m + (-dy / 140) * m * 0.9, v = 0.25 * m + (dx / 140) * m * 0.9;
      const len = Math.hypot(u, v) * 22;
      if (len < 1.2) { g.fillStyle = p.line; g.fillRect(x, y, 1.5, 1.5); continue; }
      const ang = Math.atan2(v, u), col = m > 0.45 ? p.a : p.b;
      g.strokeStyle = col; g.fillStyle = col; g.globalAlpha = 0.35 + 0.65 * Math.min(1, m * 1.4); g.lineWidth = 1.4;
      const ex = x + Math.cos(ang) * len, ey = y + Math.sin(ang) * len;
      g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke();
      g.beginPath(); g.moveTo(ex, ey); g.lineTo(ex - Math.cos(ang - 0.5) * 5, ey - Math.sin(ang - 0.5) * 5); g.lineTo(ex - Math.cos(ang + 0.5) * 5, ey - Math.sin(ang + 0.5) * 5); g.fill();
    }
    g.globalAlpha = 1;
    g.strokeStyle = p.text; g.setLineDash([4, 4]); g.lineWidth = 1;
    g.beginPath(); g.ellipse(cx, cy, 70, 52, 0, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    label(g, "track #1 · Kalman", cx + 74, cy - 50, p.text);
    label(g, "optical flow (Horn-Schunck)", 16, 22, p.muted);
  },

  // road in perspective with detection boxes
  yolo26: (g, W, H, p, r) => {
    const hz = H * 0.3, vx = W * 0.5;
    for (let i = 0; i < 900; i++) {
      const y = hz + Math.pow(r(), 0.7) * (H - hz), spread = ((y - hz) / (H - hz)) * W * 0.62 + 20, x = vx + (r() * 2 - 1) * spread;
      g.fillStyle = p.line; g.fillRect(x, y, 1.5, 1.5);
    }
    g.strokeStyle = p.faint; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(vx - 16, hz); g.lineTo(W * -0.12, H); g.moveTo(vx + 16, hz); g.lineTo(W * 1.12, H); g.stroke();
    g.setLineDash([14, 16]); g.beginPath(); g.moveTo(vx, hz); g.lineTo(vx, H); g.stroke(); g.setLineDash([]);
    // crack polyline and pothole blob
    g.strokeStyle = p.muted; g.lineWidth = 1.4; g.beginPath();
    let x = W * 0.27, y = H * 0.62; g.moveTo(x, y);
    for (let i = 0; i < 9; i++) { x += 9 + r() * 7; y += (r() - 0.35) * 10; g.lineTo(x, y); }
    g.stroke();
    g.fillStyle = p.muted; g.globalAlpha = 0.45; g.beginPath(); g.ellipse(W * 0.66, H * 0.74, 42, 15, -0.08, 0, 7); g.fill(); g.globalAlpha = 1;
    const box = (bx: number, byy: number, bw: number, bh: number, col: string, txt: string) => {
      g.strokeStyle = col; g.lineWidth = 1.8; g.strokeRect(bx, byy, bw, bh);
      mono(g, 10); const tw = g.measureText(txt).width + 10;
      g.fillStyle = col; g.fillRect(bx - 1, byy - 17, tw, 17);
      g.fillStyle = p.bg; g.textAlign = "left"; g.fillText(txt, bx + 4, byy - 5);
    };
    box(W * 0.66 - 56, H * 0.74 - 26, 112, 52, p.a, "pothole 0.91");
    box(W * 0.27 - 8, H * 0.62 - 22, 118, 44, p.b, "crack 0.84");
    label(g, "YOLO26n · 640 px", 16, 22, p.muted);
  },

  // embedding space: query and its 5 nearest articles
  "labor-code": (g, W, H, p, r) => {
    const cl = [[0.22, 0.32], [0.5, 0.7], [0.78, 0.36], [0.34, 0.74], [0.68, 0.18]];
    const pts: [number, number][] = [];
    cl.forEach(([cx, cy]) => { for (let i = 0; i < 30; i++) pts.push([cx + gauss(r) * 0.07, cy + gauss(r) * 0.07]); });
    const q: [number, number] = [0.53, 0.62];
    const near = pts.map((pt, i) => ({ i, d: Math.hypot(pt[0] - q[0], (pt[1] - q[1]) * 0.6) })).sort((a, b) => a.d - b.d).slice(0, 5).map((o) => o.i);
    const X = (u: number) => 20 + u * (W - 40), Y = (v: number) => 14 + v * (H - 28);
    g.strokeStyle = p.a; g.lineWidth = 1; g.globalAlpha = 0.8;
    near.forEach((i) => { g.beginPath(); g.moveTo(X(q[0]), Y(q[1])); g.lineTo(X(pts[i][0]), Y(pts[i][1])); g.stroke(); });
    g.globalAlpha = 1;
    pts.forEach((pt, i) => {
      const hit = near.includes(i);
      g.fillStyle = hit ? p.a : p.b; g.globalAlpha = hit ? 1 : 0.45;
      g.beginPath(); g.arc(X(pt[0]), Y(pt[1]), hit ? 3.6 : 2.4, 0, 7); g.fill();
    });
    g.globalAlpha = 1;
    g.fillStyle = p.text; g.beginPath(); g.arc(X(q[0]), Y(q[1]), 5.5, 0, 7); g.fill();
    g.strokeStyle = p.text; g.lineWidth = 1; g.beginPath(); g.arc(X(q[0]), Y(q[1]), 10, 0, 7); g.stroke();
    label(g, "query", X(q[0]) + 14, Y(q[1]) + 4, p.text);
    label(g, "top-5 articles → Llama 3.2", X(q[0]) + 14, Y(q[1]) + 18, p.a);
    label(g, "all-mpnet-base-v2 · FAISS", 16, 22, p.muted);
  },

  // spectrogram: mixture on the left, separated voice (harmonics) on the right
  "source-separation": (g, W, H, p, r) => {
    const cw = 6, ch = 5, cols = Math.floor((W - 32) / cw), rows = Math.floor((H - 50) / ch), x0 = 16, y0 = 32;
    const split = Math.floor(cols * 0.5);
    for (let c = 0; c < cols; c++) {
      const f0 = 5 + 3 * Math.sin(c / 9) + 1.5 * Math.sin(c / 3.7);
      for (let row = 0; row < rows; row++) {
        const fr = rows - row;
        let voice = 0;
        for (let h = 1; h <= 7; h++) voice += Math.exp(-Math.pow(fr - f0 * h * 1.1, 2) / 1.4) / h;
        const drum = (c % 14 < 2 ? 0.55 : 0) * Math.exp(-fr / 20) + r() * 0.12 + (fr < 6 ? 0.25 : 0);
        const v = c < split ? voice + drum : voice;
        if (v < 0.08) continue;
        g.globalAlpha = Math.min(1, v); g.fillStyle = c < split ? p.b : p.a;
        g.fillRect(x0 + c * cw, y0 + row * ch, cw - 1.5, ch - 1.5);
      }
    }
    g.globalAlpha = 1;
    g.strokeStyle = p.text; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(x0 + split * cw - 1, y0 - 6); g.lineTo(x0 + split * cw - 1, y0 + rows * ch + 4); g.stroke(); g.setLineDash([]);
    label(g, "mixture", x0, 22, p.muted);
    label(g, "U-Net → voice", x0 + split * cw + 8, 22, p.a);
  },

  // conditional flow matching: straight paths from noise to data
  matcha: (g, W, H, p, r) => {
    const n = 70, xL = W * 0.12, xR = W * 0.86;
    for (let i = 0; i < n; i++) {
      const y0 = H / 2 + gauss(r) * H * 0.16;
      const mode = i % 3, y1 = H * (0.25 + mode * 0.25) + gauss(r) * 6;
      g.strokeStyle = mode === 1 ? p.a : p.b; g.globalAlpha = 0.28; g.lineWidth = 1;
      g.beginPath(); g.moveTo(xL, y0); g.lineTo(xR, y1); g.stroke();
      // a few positions along the ODE trajectory
      g.globalAlpha = 0.9;
      [0.33, 0.66].forEach((t) => { g.fillStyle = p.muted; g.fillRect(xL + (xR - xL) * t - 1, y0 + (y1 - y0) * t - 1, 2, 2); });
      g.fillStyle = p.faint; g.beginPath(); g.arc(xL, y0, 2, 0, 7); g.fill();
      g.fillStyle = mode === 1 ? p.a : p.b; g.beginPath(); g.arc(xR, y1, 2.6, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
    label(g, "x₀ ~ N(0, I)", xL, H - 14, p.muted, 10, "center");
    label(g, "x₁ · mel frames", xR, H - 14, p.a, 10, "center");
    label(g, "OT-CFM · straight paths, noise → speech", 16, 22, p.muted);
  },

  // forest soundscape: bird chirps and insect bands
  jungle: (g, W, H, p, r) => {
    const cw = 5, ch = 4, cols = Math.floor((W - 32) / cw), rows = Math.floor((H - 46) / ch), x0 = 16, y0 = 30;
    const chirps = Array.from({ length: 11 }, () => ({ c: r() * cols, f: rows * (0.2 + r() * 0.55), slope: (r() - 0.5) * 3.2, len: 4 + r() * 9 }));
    for (let c = 0; c < cols; c++) for (let row = 0; row < rows; row++) {
      let v = r() * 0.07;
      if (Math.abs(row - rows * 0.15) < 1.4) v += 0.35 + 0.25 * Math.sin(c / 2);        // insect band
      if (row > rows * 0.88) v += 0.25 * r();                                          // rain / wind
      let bird = 0;
      chirps.forEach((k) => { const dc = c - k.c; if (dc >= 0 && dc < k.len) { const fr = k.f + dc * k.slope; bird += Math.exp(-Math.pow(row - fr, 2) / 1.2); } });
      v += bird;
      if (v < 0.1) continue;
      g.globalAlpha = Math.min(1, v); g.fillStyle = bird > 0.3 ? p.a : p.b;
      g.fillRect(x0 + c * cw, y0 + row * ch, cw - 1.2, ch - 1.2);
    }
    g.globalAlpha = 1;
    label(g, "2,000 h · Amazon soundscapes · DINO ViT-B/8", x0, 20, p.muted);
  },
};

export default function ProjectCover({ id, alt }: { id: string; alt: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    const draw = DRAW[id];
    if (!cv || !draw) return;
    const paint = () => {
      const W = cv.clientWidth, H = cv.clientHeight;
      if (!W || !H) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      const g = cv.getContext("2d");
      if (!g) return;
      const cs = getComputedStyle(cv), v = (n: string, f: string) => cs.getPropertyValue(n).trim() || f;
      const pal: Pal = {
        bg: v("--lab-bg", "#0b0e12"), text: v("--text", "#e9edf1"), muted: v("--muted", "#9aa"), faint: v("--faint", "#667"),
        line: v("--line-strong", "#2c343f"), a: v("--lab-a", "#c6ff3d"), b: v("--lab-b", "#4cc9ff"), c: v("--s3", "#ff6b9d"), d: v("--s4", "#ffb547"),
      };
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = pal.bg; g.fillRect(0, 0, W, H);
      dotGrid(g, W, H, pal);
      draw(g, W, H, pal, rng(id.length * 7919 + 13));
    };
    paint();
    const ro = new ResizeObserver(paint);
    ro.observe(cv);
    const mo = new MutationObserver(paint);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    // repaint once the mono font has loaded, so labels use it
    (document as Document & { fonts?: FontFaceSet }).fonts?.ready.then(paint).catch(() => {});
    return () => { ro.disconnect(); mo.disconnect(); };
  }, [id]);

  return <canvas ref={ref} className="project-cover" role="img" aria-label={alt} />;
}
