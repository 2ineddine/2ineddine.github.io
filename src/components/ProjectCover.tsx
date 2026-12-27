import React, { useEffect, useRef } from "react";
import { isJumping } from "../data/site";

/**
 * Project covers drawn on a canvas. Each one is a small scene of what the project takes in and what it gives back:
 * a question and the model's answer, a loan file and the reasons for a refusal, a robot and the route it follows...
 * The robot projects are drawn in 3D with a small perspective projection (no library).
 * Colours follow the theme (matplotlib tab10 on paper); real objects such as playing cards keep their natural colours.
 */

type Pal = { bg: string; text: string; muted: string; faint: string; line: string; a: string; b: string; c: string; d: string };
type Draw = (g: CanvasRenderingContext2D, W: number, H: number, p: Pal, r: () => number) => void;
type Pt = [number, number];
type V3 = [number, number, number];
type Proj = (v: V3) => [number, number, number];

function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

/* ---------- colour ---------- */
function rgbOf(c: string): number[] | null {
  const s = c.trim();
  if (s[0] === "#") {
    let h = s.slice(1);
    if (h.length === 3) h = h.split("").map((x) => x + x).join("");
    if (h.length !== 6) return null;
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const m = s.match(/rgba?\(([^)]+)\)/);
  return m ? m[1].split(",").slice(0, 3).map((v) => parseFloat(v)) : null;
}
/** a blended towards b by t (0 = a, 1 = b) */
function mix(a: string, b: string, t: number) {
  const A = rgbOf(a), B = rgbOf(b);
  if (!A || !B) return a;
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(",")})`;
}

/* ---------- text ---------- */
const FAM = { serif: "'DM Sans', system-ui, sans-serif", mono: "'IBM Plex Mono', ui-monospace, monospace" };
const ITALIC = "'DM Serif Display', Georgia, serif";
type Fam = keyof typeof FAM;

/* A canvas does not make the browser download a web font: a cover drawn before its fonts arrive keeps the fallback
 * font. So the fonts the covers use are requested explicitly, and covers drawn without them are redrawn once in. */
const COVER_FONTS = ["400 10px 'IBM Plex Mono'", "400 10px 'DM Sans'", "600 10px 'DM Sans'", "italic 400 10px 'DM Serif Display'"];
type FontSet = { load: (f: string) => Promise<unknown>; check: (f: string) => boolean };
const fontSet = () => (typeof document !== "undefined" ? (document as unknown as { fonts?: FontSet }).fonts : undefined);
let coverFontsReq: Promise<unknown> | null = null;
function coverFontsLoaded(): boolean {
  const fs = fontSet();
  try { return !fs || COVER_FONTS.every((f) => fs.check(f)); } catch { return true; }
}
function loadCoverFonts(): Promise<unknown> {
  const fs = fontSet();
  if (!coverFontsReq) coverFontsReq = fs ? Promise.all(COVER_FONTS.map((f) => fs.load(f))).catch(() => {}) : Promise.resolve();
  return coverFontsReq;
}
function font(g: CanvasRenderingContext2D, px: number, fam: Fam = "mono", weight = 400, italic = false) {
  g.font = italic ? `italic 400 ${px * 1.08}px ${ITALIC}` : `${weight} ${px}px ${FAM[fam]}`;
}
function txt(g: CanvasRenderingContext2D, s: string, x: number, y: number, col: string, px = 10, align: CanvasTextAlign = "left", fam: Fam = "mono", weight = 400, italic = false) {
  font(g, px, fam, weight, italic); g.fillStyle = col; g.textAlign = align; g.textBaseline = "alphabetic"; g.fillText(s, x, y);
}
/** word-wraps s to maxW with the current font */
function wrap(g: CanvasRenderingContext2D, s: string, maxW: number) {
  const out: string[] = []; let cur = "";
  s.split(" ").forEach((w) => { const t = cur ? cur + " " + w : w; if (cur && g.measureText(t).width > maxW) { out.push(cur); cur = w; } else cur = t; });
  if (cur) out.push(cur);
  return out;
}
function para(g: CanvasRenderingContext2D, s: string, x: number, y: number, maxW: number, lh: number, col: string, px: number, fam: Fam = "serif", weight = 400, italic = false, maxLines = 99) {
  font(g, px, fam, weight, italic);
  const ls = wrap(g, s, maxW).slice(0, maxLines);
  ls.forEach((l, i) => txt(g, l, x, y + i * lh, col, px, "left", fam, weight, italic));
  return ls.length;
}

/* ---------- 2D shapes ---------- */
function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rad: number) {
  g.beginPath(); g.moveTo(x + rad, y);
  g.arcTo(x + w, y, x + w, y + h, rad); g.arcTo(x + w, y + h, x, y + h, rad); g.arcTo(x, y + h, x, y, rad); g.arcTo(x, y, x + w, y, rad);
  g.closePath();
}
function poly(g: CanvasRenderingContext2D, pts: Pt[], fill?: string, stroke?: string, lw = 1) {
  if (!pts.length) return;
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
}
function pline(g: CanvasRenderingContext2D, pts: Pt[], col: string, lw = 1, dash: number[] = []) {
  g.strokeStyle = col; g.lineWidth = lw; g.setLineDash(dash); g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke(); g.setLineDash([]);
}
function head(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, col: string, hd = 6) {
  const a = Math.atan2(y1 - y0, x1 - x0);
  g.fillStyle = col; g.beginPath(); g.moveTo(x1, y1);
  g.lineTo(x1 - hd * Math.cos(a - 0.45), y1 - hd * Math.sin(a - 0.45)); g.lineTo(x1 - hd * Math.cos(a + 0.45), y1 - hd * Math.sin(a + 0.45));
  g.closePath(); g.fill();
}
function arrow(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, col: string, lw = 1.3, dash: number[] = []) {
  pline(g, [[x0, y0], [x1, y1]], col, lw, dash);
  head(g, x0, y0, x1, y1, col);
}
/** audio waveform as vertical strokes; f gives the envelope in [0, 1] at u in [0, 1] */
function waveform(g: CanvasRenderingContext2D, x0: number, x1: number, cy: number, amp: number, col: string, f: (u: number) => number, step = 2) {
  g.strokeStyle = col; g.lineWidth = Math.max(1, step * 0.6); g.beginPath();
  for (let x = x0; x <= x1; x += step) { const a = Math.max(0.6, amp * f((x - x0) / (x1 - x0))); g.moveTo(x, cy - a); g.lineTo(x, cy + a); }
  g.stroke();
}

/* ---------- 3D ---------- */
/** perspective view: x right, y away from the viewer, z up; yaw turns the scene, pitch looks down onto it */
function view(yaw: number, pitch: number, dist = 14): Proj {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  return ([x, y, z]) => {
    const x1 = x * cy - y * sy, y1 = x * sy + y * cy;
    const depth = y1 * cp - z * sp, up = y1 * sp + z * cp, f = dist / (dist + depth);
    return [x1 * f, -up * f, depth];
  };
}
/** scales and centres a view so the given points fill the box; s = pixels per world unit */
function fit(raw: Proj, pts: V3[], x0: number, y0: number, x1: number, y1: number) {
  const q = pts.map(raw), xs = q.map((v) => v[0]), ys = q.map((v) => v[1]);
  const mnx = Math.min(...xs), mxx = Math.max(...xs), mny = Math.min(...ys), mxy = Math.max(...ys);
  const s = Math.min((x1 - x0) / (mxx - mnx || 1), (y1 - y0) / (mxy - mny || 1));
  const ox = (x0 + x1) / 2 - (s * (mnx + mxx)) / 2, oy = (y0 + y1) / 2 - (s * (mny + mxy)) / 2;
  const P: Proj = (v) => { const [a, b, d] = raw(v); return [ox + a * s, oy + b * s, d]; };
  const P2 = (v: V3): Pt => { const [a, b] = P(v); return [a, b]; };
  return { P, P2, s };
}
function hull(pts: Pt[]): Pt[] {
  const a = pts.slice().sort((u, v) => u[0] - v[0] || u[1] - v[1]);
  const cross = (o: Pt, u: Pt, v: Pt) => (u[0] - o[0]) * (v[1] - o[1]) - (u[1] - o[1]) * (v[0] - o[0]);
  const lo: Pt[] = [], up: Pt[] = [];
  for (const q of a) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = a.length - 1; i >= 0; i--) { const q = a[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
function cyl3(g: CanvasRenderingContext2D, P: Proj, [x, y, z]: V3, rad: number, h: number, side: string, top: string, stroke?: string) {
  const b: Pt[] = [], t: Pt[] = [];
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2, cx = x + Math.cos(a) * rad, cy = y + Math.sin(a) * rad;
    const q0 = P([cx, cy, z]), q1 = P([cx, cy, z + h]);
    b.push([q0[0], q0[1]]); t.push([q1[0], q1[1]]);
  }
  poly(g, hull(b.concat(t)), side, stroke, 0.8);
  poly(g, t, top, stroke, 0.8);
}
function box3(g: CanvasRenderingContext2D, P: Proj, [x, y, z]: V3, [w, d, h]: V3, col: string, stroke?: string) {
  const c = (i: number, j: number, k: number): V3 => [x + i * w, y + j * d, z + k * h];
  const top = mix(col, "#ffffff", 0.3), dark = mix(col, "#000000", 0.22);
  const faces: [V3[], string][] = [
    [[c(0, 0, 0), c(1, 0, 0), c(1, 0, 1), c(0, 0, 1)], col],
    [[c(0, 1, 0), c(1, 1, 0), c(1, 1, 1), c(0, 1, 1)], col],
    [[c(0, 0, 0), c(0, 1, 0), c(0, 1, 1), c(0, 0, 1)], dark],
    [[c(1, 0, 0), c(1, 1, 0), c(1, 1, 1), c(1, 0, 1)], dark],
    [[c(0, 0, 1), c(1, 0, 1), c(1, 1, 1), c(0, 1, 1)], top],
  ];
  faces
    .map(([vs, f]) => ({ vs, f, d: vs.reduce((acc, v) => acc + P(v)[2], 0) / 4 }))
    .sort((m, n) => n.d - m.d)
    .forEach(({ vs, f }) => poly(g, vs.map((v) => { const q = P(v); return [q[0], q[1]] as Pt; }), f, stroke, 0.8));
}
function floorGrid(g: CanvasRenderingContext2D, P2: (v: V3) => Pt, x0: number, x1: number, y0: number, y1: number, p: Pal, step = 0.5) {
  poly(g, [P2([x0, y0, 0]), P2([x1, y0, 0]), P2([x1, y1, 0]), P2([x0, y1, 0])], mix(p.text, p.bg, 0.955), mix(p.text, p.bg, 0.8));
  g.strokeStyle = mix(p.text, p.bg, 0.9); g.lineWidth = 0.8; g.beginPath();
  for (let x = Math.ceil(x0 / step) * step; x < x1; x += step) { const a = P2([x, y0, 0]), b = P2([x, y1, 0]); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); }
  for (let y = Math.ceil(y0 / step) * step; y < y1; y += step) { const a = P2([x0, y, 0]), b = P2([x1, y, 0]); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); }
  g.stroke();
}
/** ellipse lying on the floor */
function floorEllipse(P2: (v: V3) => Pt, cx: number, cy: number, rx: number, ry: number, rot = 0, n = 40): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, u = Math.cos(a) * rx, v = Math.sin(a) * ry;
    return P2([cx + u * Math.cos(rot) - v * Math.sin(rot), cy + u * Math.sin(rot) + v * Math.cos(rot), 0]);
  });
}

/* ---------- small pictograms ---------- */
function walker(g: CanvasRenderingContext2D, P2: (v: V3) => Pt, x: number, y: number, s: number, col: string, stride: number) {
  const pt = (dx: number, dz: number) => P2([x + dx, y, dz]);
  const hip = pt(0, -0.12), neck = pt(0.05, 0.42);
  g.strokeStyle = col; g.lineWidth = Math.max(1.6, s * 0.11); g.lineCap = "round"; g.lineJoin = "round"; g.beginPath();
  [[pt(-stride, -0.75), pt(-stride * 0.45, -0.44)], [pt(stride + 0.04, -0.75), pt(stride * 0.6, -0.45)]].forEach(([f, k]) => { g.moveTo(...f); g.lineTo(...k); g.lineTo(...hip); });
  g.moveTo(...hip); g.lineTo(...neck);
  g.moveTo(...pt(-0.2, -0.02)); g.lineTo(...pt(-0.1, 0.2)); g.lineTo(...neck); g.lineTo(...pt(0.17, 0.22)); g.lineTo(...pt(0.26, 0.04));
  g.stroke(); g.lineCap = "butt"; g.lineJoin = "miter";
  const hd = pt(0.07, 0.62), e = pt(0.21, 0.62);
  g.fillStyle = col; g.beginPath(); g.arc(hd[0], hd[1], Math.hypot(e[0] - hd[0], e[1] - hd[1]), 0, 7); g.fill();
}
function noteIcon(g: CanvasRenderingContext2D, x: number, y: number, k: number, col: string) {
  g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 1.4 * k;
  g.beginPath(); g.ellipse(x, y, 4 * k, 3 * k, -0.4, 0, 7); g.fill();
  g.beginPath(); g.moveTo(x + 3.6 * k, y - 1); g.lineTo(x + 3.6 * k, y - 13 * k); g.quadraticCurveTo(x + 8 * k, y - 10 * k, x + 9 * k, y - 6 * k); g.stroke();
}
function micIcon(g: CanvasRenderingContext2D, x: number, y: number, k: number, col: string) {
  g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 1.4 * k;
  rr(g, x - 3 * k, y - 12 * k, 6 * k, 10 * k, 3 * k); g.fill();
  g.beginPath(); g.arc(x, y - 6 * k, 5.5 * k, 0.1 * Math.PI, 0.9 * Math.PI); g.moveTo(x, y - 0.5 * k); g.lineTo(x, y + 3 * k); g.stroke();
}

/* ---------- one scene per project ---------- */
const DRAW: Record<string, Draw> = {
  // a reasoning question, the fine-tuned answer in the \boxed{} format the grader reads, and the model:
  // frozen mixture-of-experts layers (two experts active per token) with small trained LoRA adapters
  nvidia: (g, W, H, p) => {
    const n = W < 460, pad = 16, soft = mix(p.text, p.bg, 0.92);
    const colX = Math.round(W * 0.6), bw = colX - pad - (n ? 22 : 30);
    const px = n ? 11 : 12.5, lh = n ? 14.5 : 17, ip = n ? 9 : 11;
    font(g, px, "serif");
    const q = wrap(g, "A train covers 120 km in 1.5 hours. What is its average speed?", bw - 2 * ip);
    const qy = n ? 30 : 40, qh = q.length * lh + (n ? 10 : 14);
    rr(g, pad, qy, bw, qh, 6); g.fillStyle = soft; g.fill();
    q.forEach((l, i) => txt(g, l, pad + ip, qy + (n ? 5 : 7) + (i + 0.85) * lh, p.muted, px, "left", "serif"));
    txt(g, "prompt · masked", pad, qy - 7, p.faint, 9.5);
    const ay = qy + qh + (n ? 26 : 34);
    font(g, px, "serif");
    const a = wrap(g, "120 ÷ 1.5 = 80, so the train averages 80 km/h.", bw - 2 * ip);
    const ah = a.length * lh + (n ? 32 : 40);
    rr(g, pad, ay, bw, ah, 6); g.fillStyle = p.bg; g.fill(); g.strokeStyle = p.a; g.lineWidth = 1.4; g.stroke();
    a.forEach((l, i) => txt(g, l, pad + ip, ay + (n ? 5 : 7) + (i + 0.85) * lh, p.text, px, "left", "serif"));
    const by = ay + ah - (n ? 10 : 13), mpx = n ? 10.5 : 11.5;
    font(g, mpx, "mono");
    const w0 = g.measureText("\\boxed{").width, w1 = g.measureText("80").width;
    txt(g, "\\boxed{80}", pad + ip, by, p.text, mpx);
    g.strokeStyle = p.a; g.lineWidth = 1.5; g.strokeRect(pad + ip + w0 - 3, by - mpx - 1, w1 + 6, mpx + 5);
    txt(g, "answer · learnt", pad, ay - 7, p.a, 9.5);

    const mx0 = colX, mx1 = W - pad, my0 = n ? 30 : 40, my1 = H - (n ? 34 : 42);
    const layers = 4, gap = n ? 6 : 8, lhh = (my1 - my0 - gap * (layers + 1)) / layers;
    const adW = n ? 10 : 14, ex0 = mx0 + 8, ex1 = mx1 - adW - 16, ne = 8, eg = n ? 2 : 3, ew = (ex1 - ex0 - eg * (ne - 1)) / ne;
    const activeCol = mix(p.text, p.bg, 0.3);
    rr(g, mx0, my0, mx1 - mx0, my1 - my0, 6); g.strokeStyle = p.line; g.lineWidth = 1; g.stroke();
    const act = [[1, 5], [3, 6], [0, 4], [2, 7]];
    for (let l = 0; l < layers; l++) {
      const y = my0 + gap + l * (lhh + gap);
      for (let e = 0; e < ne; e++) { g.fillStyle = act[l].includes(e) ? activeCol : soft; g.fillRect(ex0 + e * (ew + eg), y, ew, lhh); }
      const ax = mx1 - adW - 8;
      g.fillStyle = p.a; g.fillRect(ax, y, adW * 0.34, lhh); g.fillRect(ax + adW * 0.58, y + lhh * 0.22, adW * 0.42, lhh * 0.56);
    }
    txt(g, n ? "Nemotron 30B" : "Nemotron-3-Nano-30B (MoE)", mx0, my0 - 7, p.muted, 9.5);
    const ly = my1 + (n ? 16 : 22);
    g.fillStyle = p.a; g.fillRect(mx0, ly - 8, 8, 8); txt(g, n ? "LoRA" : "LoRA, trained", mx0 + 12, ly, p.a, 9.5);
    const lx2 = mx0 + (n ? 46 : 100);
    g.fillStyle = activeCol; g.fillRect(lx2, ly - 8, 8, 8); txt(g, n ? "active" : "active experts", lx2 + 12, ly, p.muted, 9.5);
    arrow(g, pad + bw + 5, qy + qh / 2, mx0 - 5, qy + qh / 2, p.faint);
    arrow(g, mx0 - 5, ay + ah / 2, pad + bw + 5, ay + ah / 2, p.a);
  },

  // a loan application stamped "refused", the model's risk gauge, and the four main reasons read from SHAP values
  "credit-scoring": (g, W, H, p) => {
    const n = W < 460, pad = 16, soft = mix(p.text, p.bg, 0.86);
    const fx = pad, fy = n ? 22 : 26, fw = Math.round(W * (n ? 0.45 : 0.4)), fh = H - fy - (n ? 14 : 20);
    rr(g, fx, fy, fw, fh, 4); g.fillStyle = mix(p.bg, p.text, 0.025); g.fill(); g.strokeStyle = p.line; g.lineWidth = 1; g.stroke();
    txt(g, "Loan application", fx + 12, fy + (n ? 20 : 25), p.text, n ? 11.5 : 13.5, "left", "serif", 600);
    const rows = n ? ["Amount", "Income", "History"] : ["Amount", "Income", "Employment", "History"];
    const rh = n ? 19 : 23, r0 = fy + (n ? 40 : 50);
    rows.forEach((lab, i) => {
      const y = r0 + i * rh;
      txt(g, lab, fx + 12, y, p.muted, n ? 9 : 10);
      g.fillStyle = soft; g.fillRect(fx + fw * 0.52, y - 7, fw * (0.36 - (i % 2) * 0.12), 6);
      g.strokeStyle = mix(p.text, p.bg, 0.9); g.lineWidth = 1; g.beginPath(); g.moveTo(fx + 12, y + 6.5); g.lineTo(fx + fw - 12, y + 6.5); g.stroke();
    });
    const gx = fx + fw / 2, gy = fy + fh - (n ? 12 : 16), gr = Math.min(fw * 0.26, n ? 28 : 40);
    ([[1, 1.4, p.d], [1.4, 1.7, p.b], [1.7, 2, p.c]] as [number, number, string][]).forEach(([a0, a1, col]) => {
      g.strokeStyle = col; g.lineWidth = n ? 6 : 8; g.beginPath(); g.arc(gx, gy, gr, a0 * Math.PI + 0.02, a1 * Math.PI - 0.02); g.stroke();
    });
    const na = Math.PI * 1.86;
    g.strokeStyle = p.text; g.lineWidth = 2; g.beginPath(); g.moveTo(gx, gy); g.lineTo(gx + Math.cos(na) * gr * 0.86, gy + Math.sin(na) * gr * 0.86); g.stroke();
    g.fillStyle = p.text; g.beginPath(); g.arc(gx, gy, 3, 0, 7); g.fill();
    txt(g, "risk of default", gx, gy - gr - (n ? 9 : 12), p.faint, 9, "center");
    g.save(); g.translate(fx + fw * 0.6, r0 + rh * (rows.length - 1) * 0.55); g.rotate(-0.17);
    font(g, n ? 12 : 15, "mono", 600);
    const sw = g.measureText("REFUSED").width + (n ? 14 : 18), sh = n ? 22 : 27;
    g.globalAlpha = 0.9; g.strokeStyle = p.c; g.lineWidth = 2; g.strokeRect(-sw / 2, -sh / 2, sw, sh);
    g.fillStyle = p.c; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("REFUSED", 0, 1);
    g.restore(); g.globalAlpha = 1; g.textBaseline = "alphabetic";

    const rx = fx + fw + (n ? 16 : 32), rw = W - pad - rx;
    txt(g, n ? "Why: main reasons" : "Why: the four main reasons (SHAP)", rx, fy + 8, p.muted, 9.5);
    const rs: [string, number][] = n
      ? [["Credit scores", 1], ["Debt and income", 0.64], ["Late payments", 0.46], ["Credit history", 0.3]]
      : [["External credit scores", 1], ["Debt and income", 0.64], ["Late or missed payments", 0.46], ["Credit history", 0.3]];
    const step = (fh - 14) / 4;
    rs.forEach(([lab, v], i) => {
      const y = fy + 20 + i * step;
      txt(g, lab, rx, y + (n ? 13 : 15), p.text, n ? 11 : 12.5, "left", "serif");
      g.fillStyle = p.c; g.globalAlpha = 0.85; g.fillRect(rx, y + (n ? 19 : 22), rw * (n ? 0.72 : 0.86) * v, n ? 7 : 9); g.globalAlpha = 1;
    });
    txt(g, "+ risk", rx + rw * (n ? 0.72 : 0.86) + 5, fy + 20 + (n ? 26 : 30), p.c, 9);
  },

  // a car with its price tag, and how the premium moves with the driver's age (the youngest drivers pay the most)
  "motor-insurance": (g, W, H, p) => {
    const n = W < 460, pad = 16;
    const cw = W * (n ? 0.44 : 0.41), k = cw / 200, ground = H - (n ? 24 : 32), cy = ground - 76 * k;
    g.strokeStyle = p.line; g.lineWidth = 1; g.beginPath(); g.moveTo(pad - 4, ground); g.lineTo(pad + cw + 6, ground); g.stroke();
    g.save(); g.translate(pad, cy); g.scale(k, k);
    g.beginPath();
    g.moveTo(8, 61); g.lineTo(8, 46); g.quadraticCurveTo(9, 38, 24, 36); g.lineTo(62, 32); g.quadraticCurveTo(72, 30, 80, 22);
    g.lineTo(92, 12); g.quadraticCurveTo(96, 9, 104, 9); g.lineTo(150, 9); g.quadraticCurveTo(160, 9, 166, 16); g.lineTo(184, 34);
    g.quadraticCurveTo(192, 38, 192, 46); g.lineTo(192, 61); g.closePath();
    g.fillStyle = mix(p.a, p.bg, 0.25); g.fill(); g.strokeStyle = p.text; g.lineWidth = 1.6 / k; g.stroke();
    g.beginPath(); g.moveTo(86, 31); g.lineTo(96, 15); g.quadraticCurveTo(98, 13, 104, 13); g.lineTo(148, 13); g.quadraticCurveTo(156, 13, 161, 19); g.lineTo(173, 31); g.closePath();
    g.fillStyle = mix(p.bg, p.a, 0.12); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(128, 13); g.lineTo(128, 58); g.moveTo(84, 33); g.lineTo(84, 58); g.moveTo(110, 38); g.lineTo(120, 38); g.moveTo(152, 38); g.lineTo(162, 38); g.stroke();
    g.fillStyle = mix(p.b, p.bg, 0.2); g.fillRect(10, 41, 9, 5);
    [46, 156].forEach((wx) => { g.fillStyle = p.text; g.beginPath(); g.arc(wx, 62, 13, 0, 7); g.fill(); g.fillStyle = p.bg; g.beginPath(); g.arc(wx, 62, 5, 0, 7); g.fill(); });
    g.restore();
    // price tag tied to the roof
    const tw = n ? 62 : 78, th = n ? 26 : 32, tx = pad + cw * 0.6, ty = cy - (n ? 34 : 44);
    const ancX = pad + 120 * k, ancY = cy + 9 * k;
    g.strokeStyle = p.muted; g.lineWidth = 1; g.beginPath(); g.moveTo(ancX, ancY); g.quadraticCurveTo(ancX, ty + th / 2, tx + 6, ty + th / 2); g.stroke();
    g.save(); g.translate(tx, ty); g.rotate(-0.08);
    poly(g, [[0, th / 2], [11, 0], [tw, 0], [tw, th], [11, th]], p.bg, p.text, 1.3);
    g.fillStyle = p.muted; g.beginPath(); g.arc(8, th / 2, 2.2, 0, 7); g.fill();
    txt(g, "€ / year", 17, th / 2 + (n ? 4 : 5), p.text, n ? 11 : 13, "left", "serif", 600);
    g.restore();
    // premium by driver age, relative to the average driver
    const x0 = pad + cw + (n ? 22 : 36), x1 = W - pad, y0 = n ? 40 : 48, y1 = H - (n ? 34 : 42);
    const ages = ["18", "21", "26", "31", "41", "51", "61", "71+"], rel = [3.0, 1.3, 1.02, 0.94, 0.92, 0.95, 1.0, 1.16], vmax = 3.1;
    const bwid = (x1 - x0) / ages.length, Y = (v: number) => y1 - (v / vmax) * (y1 - y0);
    rel.forEach((v, i) => { g.fillStyle = i === 0 ? p.b : p.a; g.globalAlpha = i === 0 ? 1 : 0.8; g.fillRect(x0 + i * bwid + 2, Y(v), bwid - 4, y1 - Y(v)); });
    g.globalAlpha = 1;
    g.strokeStyle = p.text; g.lineWidth = 1; g.beginPath(); g.moveTo(x0, y1); g.lineTo(x1, y1); g.stroke();
    pline(g, [[x0, Y(1)], [x1, Y(1)]], p.muted, 1, [3, 3]);
    const ly = n ? y1 + 27 : y0 - 14;
    font(g, 9); const lw2 = g.measureText("average").width;
    pline(g, [[x1 - lw2 - 22, ly - 3], [x1 - lw2 - 6, ly - 3]], p.muted, 1, [3, 3]);
    txt(g, "average", x1, ly, p.muted, 9, "right");
    ages.forEach((a, i) => { if (!n || i === 0 || i === 4 || i === 7) txt(g, a, x0 + i * bwid + bwid / 2, y1 + 13, p.faint, 9, "center"); });
    txt(g, n ? "premium by age" : "premium by driver age", x0, y0 - 14, p.muted, 9.5);
    txt(g, "young drivers", x0 + bwid + 4, Y(3.0) + 10, p.b, 9);
  },

  // a video as a stack of frames: the walker is detected in each frame, its motion estimated and its track followed
  motion: (g, W, H, p, r) => {
    const n = W < 460, raw = view(0.6, 0.14, 16);
    const FW = 2, FH = 1.25, gapY = 1.55, N = 4;
    const corners = (i: number): V3[] => { const y = (N - 1 - i) * gapY; return [[-FW, y, -FH], [FW, y, -FH], [FW, y, FH], [-FW, y, FH]]; };
    const all: V3[] = []; for (let i = 0; i < N; i++) all.push(...corners(i));
    const { P2, s } = fit(raw, all, 16, n ? 28 : 34, W - 16, H - 12);
    const pos = (i: number) => -1.05 + i * 0.62;
    const hips: Pt[] = [];
    for (let i = 0; i < N; i++) {
      const y = (N - 1 - i) * gapY, front = i === N - 1;
      g.globalAlpha = 0.55; poly(g, corners(i).map(P2), p.bg); g.globalAlpha = 1;
      poly(g, corners(i).map(P2), undefined, front ? p.text : p.line, front ? 1.4 : 1);
      const gl0 = P2([-FW, y, -0.75]), gl1 = P2([FW, y, -0.75]);
      pline(g, [gl0, gl1], mix(p.text, p.bg, 0.8), 1);
      walker(g, P2, pos(i), y, s, front ? p.text : mix(p.text, p.bg, 0.72 - i * 0.14), i % 2 ? 0.22 : 0.12);
      hips.push(P2([pos(i), y, -0.12]));
      const c = P2([-FW, y, FH]);
      if (front) txt(g, "t", c[0] + 5, c[1] + 12, p.faint, 9);
    }
    pline(g, hips, p.a, 1.6, [4, 4]);
    hips.forEach(([x, y]) => { g.fillStyle = p.a; g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill(); });
    const cx = pos(N - 1);
    for (let k = 0; k < 46; k++) { const q = P2([cx + gauss(r) * 0.32, 0, -0.05 + gauss(r) * 0.45]); g.fillStyle = p.a; g.globalAlpha = 0.45; g.fillRect(q[0] - 1, q[1] - 1, 2, 2); }
    g.globalAlpha = 1;
    const ell: Pt[] = Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * Math.PI * 2; return P2([cx + 0.05 + Math.cos(a) * 0.5, 0, -0.04 + Math.sin(a) * 0.82]); });
    ell.push(ell[0]);
    pline(g, ell, p.a, 1.4, [4, 3]);
    [0.3, -0.12, -0.5].forEach((z) => { const a = P2([cx + 0.05, 0, z]), b = P2([cx + 0.62, 0, z]); arrow(g, a[0], a[1], b[0], b[1], p.b, 1.4); });
    const lab = P2([cx + 0.55, 0, 0.86]);
    txt(g, "track", lab[0] + 4, lab[1], p.a, 9.5);
    if (!n) { const lb = P2([cx + 0.68, 0, -0.5]); txt(g, "motion", lb[0] + 4, lb[1] + 4, p.b, 9.5); }
    txt(g, "detect · estimate · track", 16, 20, p.muted, 9.5);
  },

  // dashcam view of a road: the detector boxes a pothole and a crack
  yolo26: (g, W, H, p, r) => {
    const n = W < 460, hz = Math.round(H * 0.36), vx = W * 0.5;
    const asphalt = mix(p.text, p.bg, 0.78), mark = mix(p.bg, p.text, 0.03);
    g.fillStyle = mix(p.d, p.bg, 0.82); g.fillRect(0, hz, W, H - hz);
    g.fillStyle = mix(p.d, p.bg, 0.62); g.beginPath(); g.moveTo(0, hz);
    for (let x = 0; x <= W; x += 5) g.lineTo(x, hz - 3 - 7 * Math.abs(Math.sin(x * 0.045)) - 4 * r());
    g.lineTo(W, hz); g.closePath(); g.fill();
    const top = 12, bot = W * 0.78;
    poly(g, [[vx - top, hz], [vx + top, hz], [vx + bot, H], [vx - bot, H]], asphalt);
    pline(g, [[vx - top * 0.85, hz], [vx - bot * 0.9, H]], mark, 2);
    pline(g, [[vx + top * 0.85, hz], [vx + bot * 0.9, H]], mark, 2);
    for (let k = 1; k < 12; k++) {
      const t0 = Math.pow(k / 11, 2), t1 = Math.pow((k + 0.45) / 11, 2);
      if (t1 > 1) break;
      const ya = hz + (H - hz) * t0, yb = hz + (H - hz) * t1, wa = 0.4 + t0 * 4, wb = 0.4 + t1 * 4;
      poly(g, [[vx - wa, ya], [vx + wa, ya], [vx + wb, yb], [vx - wb, yb]], mark);
    }
    [0.1, 0.26, 0.55].forEach((t) => {
      const y = hz + (H - hz) * t, x = vx + (top + (bot - top) * t) * 1.08, h = 5 + t * 48;
      [x, 2 * vx - x].forEach((xx) => pline(g, [[xx, y], [xx, y - h]], mix(p.text, p.bg, 0.45), 1 + t * 2));
    });
    // pothole
    const phx = vx + bot * 0.36, phy = hz + (H - hz) * 0.72, prx = W * (n ? 0.1 : 0.085), pry = prx * 0.34;
    const blob = (sx: number, sy: number, dy: number) => { g.beginPath(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2, q = 1 + 0.16 * Math.sin(3 * a + 1) + 0.08 * Math.sin(5 * a); const x = phx + Math.cos(a) * sx * q, y = phy + dy + Math.sin(a) * sy * q; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.closePath(); };
    blob(prx, pry, 0); g.fillStyle = mix(p.text, p.bg, 0.5); g.fill();
    blob(prx * 0.82, pry * 0.7, pry * 0.18); g.fillStyle = mix(p.text, p.bg, 0.28); g.fill();
    // crack
    const c0x = vx - bot * 0.44, c0y = hz + (H - hz) * 0.5, crack: Pt[] = [[c0x, c0y]];
    for (let i = 0; i < 9; i++) { const [lx, ly] = crack[crack.length - 1]; crack.push([lx + (n ? 6 : 9) + r() * 6, ly + (r() - 0.3) * 9]); }
    pline(g, crack, mix(p.text, p.bg, 0.25), 1.5);
    [3, 6].forEach((i) => { const [bx, byy] = crack[i]; pline(g, [[bx, byy], [bx + 4, byy + 7], [bx + 2, byy + 13]], mix(p.text, p.bg, 0.25), 1.1); });
    const box = (bx: number, byy: number, bw: number, bh: number, col: string, label: string) => {
      g.strokeStyle = col; g.lineWidth = 2; g.strokeRect(bx, byy, bw, bh);
      font(g, n ? 9 : 10); const tw = g.measureText(label).width + 10;
      g.fillStyle = col; g.fillRect(bx - 1, byy - 16, tw, 16);
      txt(g, label, bx + 4, byy - 4.5, "#ffffff", n ? 9 : 10);
    };
    box(phx - prx * 1.25, phy - pry * 2.1, prx * 2.5, pry * 4, p.a, "pothole 0.91");
    const xs = crack.map((q) => q[0]), ys = crack.map((q) => q[1]);
    box(Math.min(...xs) - 6, Math.min(...ys) - 8, Math.max(...xs) - Math.min(...xs) + 12, Math.max(...ys) - Math.min(...ys) + 22, p.b, "crack 0.84");
    txt(g, "dashcam · YOLO26n", 16, 20, p.muted, 9.5);
  },

  // a question in French, the closest article of the Labour Code it retrieves, and the answer that cites it
  "labor-code": (g, W, H, p) => {
    const n = W < 460, pad = 16, soft = mix(p.text, p.bg, 0.92);
    const px = n ? 11 : 12.5, lh = n ? 14 : 16.5;
    const qw = n ? W * 0.44 : W * 0.265, qx = pad, qy = n ? 30 : 48;
    const cw = n ? W * 0.39 : W * 0.27, ch = n ? 108 : 140, cx = n ? W - pad - cw : W * 0.355, cy = n ? 42 : 72;
    const aw = n ? W * 0.5 : W * 0.29, ax = n ? pad : W - pad - aw;
    font(g, px, "serif");
    const ql = wrap(g, "Combien de jours de congés payés par mois\u00a0?", qw - 20), qh = ql.length * lh + 12;
    rr(g, qx, qy, qw, qh, 6); g.fillStyle = soft; g.fill();
    ql.forEach((l, i) => txt(g, l, qx + 10, qy + 6 + (i + 0.85) * lh, p.text, px, "left", "serif"));
    txt(g, "question", qx, qy - 7, p.faint, 9.5);
    for (let k = 2; k >= 1; k--) { rr(g, cx + k * 7, cy - k * 7, cw, ch, 3); g.fillStyle = p.bg; g.fill(); g.strokeStyle = p.line; g.lineWidth = 1; g.stroke(); }
    rr(g, cx, cy, cw, ch, 3); g.fillStyle = p.bg; g.fill(); g.strokeStyle = p.a; g.lineWidth = 1.4; g.stroke();
    txt(g, "Code du travail", cx + 10, cy + 15, p.faint, 9);
    txt(g, "Art. L3141-3", cx + 10, cy + (n ? 31 : 34), p.a, n ? 11.5 : 13.5, "left", "serif", 600);
    para(g, "Le salarié a droit à un congé de deux jours et demi ouvrables par mois de travail effectif…", cx + 10, cy + (n ? 47 : 53), cw - 20, n ? 12.5 : 15, p.muted, n ? 9.5 : 11, "serif", 400, false, n ? 4 : 5);
    txt(g, n ? "closest articles" : "5 closest articles", cx, cy - 22, p.faint, 9.5);
    font(g, px, "serif");
    const al = wrap(g, "2,5 jours ouvrables par mois de travail effectif.", aw - 20), ah = al.length * lh + 30, ay = H - pad - ah - (n ? 0 : 10);
    rr(g, ax, ay, aw, ah, 6); g.fillStyle = p.bg; g.fill(); g.strokeStyle = p.text; g.lineWidth = 1.2; g.stroke();
    al.forEach((l, i) => txt(g, l, ax + 10, ay + 6 + (i + 0.85) * lh, p.text, px, "left", "serif"));
    txt(g, "source\u00a0: art. L3141-3", ax + 10, ay + ah - 9, p.a, 9);
    txt(g, "Llama 3.2", ax, ay - 7, p.faint, 9.5);
    if (n) {
      arrow(g, qx + qw + 4, qy + qh / 2, cx - 4, qy + qh / 2 + 6, p.faint);
      arrow(g, cx + 8, cy + ch + 4, ax + aw + 4, ay + ah / 2, p.a);
    } else {
      arrow(g, qx + qw + 6, qy + qh / 2, cx - 8, Math.max(qy + qh / 2, cy + 24), p.faint);
      arrow(g, cx + cw + 6, cy + ch * 0.7, ax - 6, ay + ah / 2, p.a);
    }
  },

  // a song goes through a U-Net and comes out as two tracks: the voice and the accompaniment
  "source-separation": (g, W, H, p, r) => {
    const n = W < 460, pad = 16, cy = H * 0.54;
    const noise = Array.from({ length: 400 }, () => 0.65 + 0.35 * r());
    const nz = (u: number) => noise[Math.min(399, Math.floor(u * 399))];
    const voice = (u: number) => { const syl = Math.pow(Math.max(0, Math.sin(u * 24)), 0.7), gapv = u > 0.46 && u < 0.56 ? 0.08 : 1; return 0.08 + 0.92 * syl * gapv * nz(u); };
    const music = (u: number) => (0.42 + 0.2 * Math.sin(u * 8) + ((u * 14) % 1 < 0.08 ? 0.35 : 0)) * nz(1 - u);
    const both = (u: number) => Math.min(1, 0.55 * voice(u) + 0.6 * music(u));
    const m1 = W * (n ? 0.26 : 0.27), ux0 = W * (n ? 0.32 : 0.34), ux1 = W * (n ? 0.6 : 0.6), ox0 = W * (n ? 0.67 : 0.68), ox1 = W - pad - (n ? 16 : 22);
    waveform(g, pad, m1, cy, n ? 34 : 46, p.text, both);
    txt(g, n ? "song" : "song (mixture)", pad, cy - (n ? 48 : 62), p.muted, 9.5);
    // U-Net: contracting path, bottleneck, expanding path, with skip connections
    const cols = 7, colW = (ux1 - ux0) / (cols - 1), h0 = n ? 78 : 104, dy = n ? 13 : 18, top0 = cy - h0 / 2;
    const blk = (k: number) => { const lv = k < 4 ? k : 6 - k, h = h0 - lv * 2 * dy, w = 5 + lv * (n ? 2.5 : 3.5); return { x: ux0 + k * colW - w / 2, y: top0 + lv * dy, w, h, lv }; };
    for (let k = 0; k < cols; k++) {
      const b = blk(k);
      g.fillStyle = b.lv === 3 ? mix(p.text, p.bg, 0.35) : mix(p.text, p.bg, 0.68); g.fillRect(b.x, b.y, b.w, b.h);
      if (k < cols - 1) { const c = blk(k + 1); pline(g, [[b.x + b.w, b.y + b.h / 2], [c.x, c.y + c.h / 2]], p.faint, 1); }
    }
    for (let lv = 0; lv < 3; lv++) { const a = blk(lv), b = blk(6 - lv); arrow(g, a.x + a.w + 2, a.y + 5, b.x - 2, b.y + 5, p.faint, 1, [2, 3]); }
    txt(g, "U-Net", (ux0 + ux1) / 2, top0 + h0 + (n ? 14 : 18), p.muted, 9.5, "center");
    arrow(g, m1 + 6, cy, ux0 - 8, cy, p.faint);
    const vy = H * 0.3, ay2 = H * 0.76, amp = n ? 18 : 24;
    waveform(g, ox0, ox1, vy, amp, p.a, voice);
    waveform(g, ox0, ox1, ay2, amp, p.b, music);
    arrow(g, ux1 + 8, cy - 6, ox0 - 6, vy, p.a);
    arrow(g, ux1 + 8, cy + 6, ox0 - 6, ay2, p.b);
    micIcon(g, ox1 + (n ? 10 : 14), vy + 4, n ? 0.9 : 1.1, p.a);
    noteIcon(g, ox1 + (n ? 8 : 11), ay2 + 5, n ? 0.9 : 1.1, p.b);
    txt(g, "voice", ox0, vy - amp - 8, p.a, 9.5);
    txt(g, "accompaniment", ox0, ay2 - amp - 8, p.b, 9.5);
  },

  // text in, a mel spectrogram drawn out of noise by flow matching, speech out
  matcha: (g, W, H, p, r) => {
    const n = W < 460, pad = 16, cy = H * 0.55;
    const tw = W * (n ? 0.24 : 0.26);
    const nl = para(g, n ? "“Printing, in the only sense…”" : "“Printing, in the only sense with which we are at present concerned…”", pad, cy - (n ? 14 : 30), tw, n ? 15 : 18, p.text, n ? 12 : 14, "serif", 400, true);
    txt(g, "text", pad, cy - (n ? 14 : 30) - (n ? 20 : 24), p.faint, 9.5);
    void nl;
    const ps = n ? 30 : 56, pg = n ? 7 : 14, px0 = pad + tw + (n ? 12 : 26), py0 = cy - ps / 2 - 6;
    const cells = n ? 9 : 13, cs = ps / cells;
    const mel = (c: number, row: number) => {
      const f0 = 1.5 + 0.35 * Math.sin(c / 2.2), voiced = c % 6 === 5 ? 0.15 : 1;
      let v = 0; for (let h = 1; h <= 6; h++) v += Math.exp(-Math.pow(row - h * f0 * 1.25, 2) / 0.7) / Math.sqrt(h);
      return Math.min(1, v * voiced);
    };
    const nzv = Array.from({ length: cells * cells * 3 }, () => r());
    for (let k = 0; k < 3; k++) {
      const x = px0 + k * (ps + pg), t = k / 2;
      g.fillStyle = p.bg; g.fillRect(x, py0, ps, ps);
      for (let c = 0; c < cells; c++) for (let row = 0; row < cells; row++) {
        const v = (1 - t) * nzv[(k * cells + c) * cells + row] * 0.9 + t * mel(c, row);
        g.fillStyle = p.a; g.globalAlpha = Math.max(0.04, Math.min(1, v));
        g.fillRect(x + c * cs, py0 + ps - (row + 1) * cs, cs - 0.6, cs - 0.6);
      }
      g.globalAlpha = 1; g.strokeStyle = p.line; g.lineWidth = 1; g.strokeRect(x, py0, ps, ps);
      if (k < 2) arrow(g, x + ps + 2, py0 + ps / 2, x + ps + pg - 2, py0 + ps / 2, p.faint, 1);
    }
    txt(g, "noise", px0, py0 + ps + 13, p.faint, 9);
    txt(g, "mel", px0 + 2 * (ps + pg) + ps, py0 + ps + 13, p.a, 9, "right");
    txt(g, "flow matching", px0 + (3 * ps + 2 * pg) / 2, py0 - 9, p.muted, 9.5, "center");
    arrow(g, pad + tw + 2, cy - 6, px0 - 5, cy - 6, p.faint);
    const wx0 = px0 + 3 * ps + 2 * pg + (n ? 12 : 26), spk = W - pad - (n ? 6 : 16), wx1 = spk - (n ? 16 : 24);
    arrow(g, px0 + 3 * ps + 2 * pg + 3, cy - 6, wx0 - 5, cy - 6, p.faint);
    const env = (u: number) => { const syl = Math.pow(Math.max(0, Math.sin(u * 19 + 0.5)), 0.6); return 0.06 + 0.94 * syl * (0.6 + 0.4 * Math.sin(u * 97)); };
    waveform(g, wx0, wx1, cy - 6, n ? 20 : 30, p.a, env, n ? 1.6 : 2);
    const k = n ? 0.85 : 1.1, sx = spk - 8 * k, sy = cy - 6;
    poly(g, [[sx - 6 * k, sy - 4 * k], [sx - 2 * k, sy - 4 * k], [sx + 4 * k, sy - 9 * k], [sx + 4 * k, sy + 9 * k], [sx - 2 * k, sy + 4 * k], [sx - 6 * k, sy + 4 * k]], p.text);
    g.strokeStyle = p.text; g.lineWidth = 1.3;
    [7, 12].forEach((rad) => { g.beginPath(); g.arc(sx + 4 * k, sy, rad * k, -0.8, 0.8); g.stroke(); });
    txt(g, "speech", wx0, cy - 6 - (n ? 28 : 40), p.a, 9.5);
  },

  // rainforest with a recorder on a tree; in the spectrogram, calls that sound alike are found and linked
  jungle: (g, W, H, p, r) => {
    const n = W < 460, split = Math.round(H * 0.56);
    const layers: [number, number][] = [[0.8, 7], [0.58, 5]];
    layers.forEach(([t, count], li) => {
      const col = mix(p.d, p.bg, t), trunk = mix(p.text, p.bg, li ? 0.55 : 0.75);
      for (let i = 0; i < count; i++) {
        const x = ((i + 0.5 + (r() - 0.5) * 0.5) / count) * W, base = split - 6, h = (li ? 0.62 : 0.72) * split * (0.75 + r() * 0.3);
        pline(g, [[x, base], [x, base - h * 0.75]], trunk, li ? 3 : 2);
        g.fillStyle = col;
        for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(x + (r() - 0.5) * 34, base - h + (r() - 0.3) * 22, (li ? 15 : 13) + r() * 10, 0, 7); g.fill(); }
      }
    });
    pline(g, [[0, split - 6], [W, split - 6]], mix(p.text, p.bg, 0.6), 1);
    const rx = W * (n ? 0.5 : 0.46), ry = split - 30;
    pline(g, [[rx, split - 6], [rx, split - 70]], mix(p.text, p.bg, 0.4), 4);
    g.fillStyle = mix(p.text, p.bg, 0.15); g.fillRect(rx - 6, ry - 10, 12, 18);
    g.fillStyle = p.a; g.beginPath(); g.arc(rx, ry - 4, 2.6, 0, 7); g.fill();
    g.strokeStyle = p.a; g.lineWidth = 1.3;
    [10, 17, 24].forEach((rad, i) => { g.globalAlpha = 1 - i * 0.25; g.beginPath(); g.arc(rx, ry - 4, rad, -0.9, -0.1); g.stroke(); g.beginPath(); g.arc(rx, ry - 4, rad, Math.PI + 0.1, Math.PI + 0.9); g.stroke(); });
    g.globalAlpha = 1;
    const bx = W * (n ? 0.2 : 0.2), byy = split * 0.36;
    pline(g, [[bx - 16, byy + 6], [bx + 18, byy + 4]], mix(p.text, p.bg, 0.4), 2);
    g.fillStyle = p.text;
    g.beginPath(); g.ellipse(bx, byy - 1, 7, 4.5, -0.2, 0, 7); g.fill();
    g.beginPath(); g.arc(bx + 6, byy - 5, 3.2, 0, 7); g.fill();
    poly(g, [[bx - 6, byy], [bx - 14, byy + 3], [bx - 12, byy - 2]], p.text);
    poly(g, [[bx + 9, byy - 6], [bx + 13, byy - 5], [bx + 9, byy - 4]], p.b);
    g.strokeStyle = p.b; g.lineWidth = 1.2; [6, 10].forEach((rad) => { g.beginPath(); g.arc(bx + 12, byy - 6, rad, -0.7, 0.3); g.stroke(); });
    txt(g, "Amazon rainforest", 16, 18, p.muted, 9.5);
    // spectrogram strip
    const cw = n ? 3 : 4, chh = 3, x0 = 16, y0 = split + 10, cols = Math.floor((W - 32) / cw), rows = Math.floor((H - 12 - y0) / chh);
    const tpl = (dc: number) => rows * 0.62 - dc * 1.1 + Math.sin(dc * 0.9) * 1.5;
    const tLen = 9, found = [0.12, 0.47, 0.8].map((u) => Math.floor(u * cols));
    const others = Array.from({ length: 6 }, () => ({ c: Math.floor(r() * cols), f: rows * (0.2 + r() * 0.5), sl: (r() - 0.5) * 2, len: 4 + Math.floor(r() * 5) }));
    g.fillStyle = mix(p.text, p.bg, 0.95); g.fillRect(x0 - 3, y0 - 3, cols * cw + 6, rows * chh + 6);
    for (let c = 0; c < cols; c++) for (let row = 0; row < rows; row++) {
      let v = r() * 0.1, hit = 0;
      if (Math.abs(row - rows * 0.12) < 1.2) v += 0.25 + 0.15 * Math.sin(c / 2);
      found.forEach((f0) => { const dc = c - f0; if (dc >= 0 && dc < tLen) hit += Math.exp(-Math.pow(rows - row - tpl(dc), 2) / 2.2); });
      others.forEach((o) => { const dc = c - o.c; if (dc >= 0 && dc < o.len) v += Math.exp(-Math.pow(rows - row - (o.f + dc * o.sl), 2) / 1.1) * 0.8; });
      const val = v + hit;
      if (val < 0.12) continue;
      g.fillStyle = hit > 0.3 ? p.a : p.text; g.globalAlpha = Math.min(1, hit > 0.3 ? hit * 1.3 : v * 0.55);
      g.fillRect(x0 + c * cw, y0 + row * chh, cw - 0.8, chh - 0.8);
    }
    g.globalAlpha = 1;
    const boxes = found.map((f0) => { const top = rows - (tpl(0) + 2.5), bottom = rows - (tpl(tLen) - 2.5); return [x0 + f0 * cw - 3, y0 + top * chh - 2, tLen * cw + 6, (bottom - top) * chh + 4]; });
    boxes.forEach(([bx2, by2, bw2, bh2]) => { g.strokeStyle = p.a; g.lineWidth = 1.4; g.strokeRect(bx2, by2, bw2, bh2); });
    for (let i = 0; i < boxes.length - 1; i++) {
      const [ax, ay] = boxes[i], [bx3] = boxes[i + 1], aw2 = boxes[i][2];
      g.strokeStyle = p.a; g.setLineDash([3, 3]); g.lineWidth = 1.1; g.beginPath(); g.moveTo(ax + aw2 / 2, ay - 2); g.quadraticCurveTo((ax + bx3) / 2 + aw2 / 2, ay - 18, bx3 + aw2 / 2, ay - 2); g.stroke(); g.setLineDash([]);
    }
    txt(g, n ? "similar calls" : "similar calls, found automatically", W - 16, y0 - 4, p.a, 9.5, "right");
  },

  // the Sevens table (each suit grows out from its 7) and the bot's hand: it plays 2♦
  sevens: (g, W, H, p) => {
    const n = W < 460, face = "#fbfaf6", ink = "#1c1b19", red = "#c8102e", edge = "#cdc7ba";
    const RK = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
    const card = (x: number, y: number, w: number, h: number, rank: string, suit: string, opt: { rot?: number; hi?: boolean } = {}) => {
      g.save(); g.translate(x + w / 2, y + h / 2); g.rotate(opt.rot || 0);
      rr(g, -w / 2, -h / 2, w, h, Math.max(2, w * 0.1)); g.fillStyle = face; g.fill();
      g.strokeStyle = opt.hi ? p.a : edge; g.lineWidth = opt.hi ? 2 : 1; g.stroke();
      const col = suit === "♦" || suit === "♥" ? red : ink, fs = Math.max(8, w * 0.34);
      txt(g, rank, -w / 2 + w * 0.12, -h / 2 + fs + 1, col, fs, "left", "serif", 600);
      txt(g, suit, -w / 2 + w * 0.12, -h / 2 + fs * 2, col, fs * 0.9, "left", "serif");
      txt(g, suit, w * 0.12, h * 0.26, col, w * 0.5, "center", "serif");
      g.restore();
    };
    const cw = n ? 20 : 31, chh = Math.round(cw * 1.4), step = Math.round(cw * 0.46), rg = n ? 5 : 7;
    const suits = ["♦", "♣", "♥", "♠"], played: [number, number][] = [[3, 11], [5, 9], [6, 8], [7, 7]];
    const tx = n ? 18 : 24, ty = n ? 26 : 32;
    const gx = tx + step, gy = ty;
    rr(g, gx, gy, cw, chh, Math.max(2, cw * 0.1)); g.strokeStyle = p.a; g.lineWidth = 1.3; g.setLineDash([3, 3]); g.stroke(); g.setLineDash([]);
    suits.forEach((s, i) => { const [lo, hi] = played[i]; for (let k = lo; k <= hi; k++) card(tx + (k - 1) * step, ty + i * (chh + rg), cw, chh, RK[k - 1], s); });
    // the hand, fanned; the chosen card is raised
    const hw = n ? 32 : 44, hh = Math.round(hw * 1.4), hcx = W * (n ? 0.76 : 0.72), hcy = H * (n ? 0.52 : 0.5);
    const hand: [string, string][] = [["2", "♦"], ["Q", "♣"], ["9", "♥"], ["4", "♣"], ["K", "♠"]];
    const spread = n ? 0.2 : 0.18, R = hh * 2.4;
    hand.forEach(([rk, st], i) => {
      const a = (i - 2) * spread, lift = i === 0 ? hh * 0.32 : 0;
      const x = hcx + Math.sin(a) * R - hw / 2, y = hcy + (1 - Math.cos(a)) * R - hh / 2 - lift;
      card(x, y, hw, hh, rk, st, { rot: a, hi: i === 0 });
    });
    const a0 = -2 * spread, sx = hcx + Math.sin(a0) * R - hw * 0.1, sy = hcy + (1 - Math.cos(a0)) * R - hh / 2 - hh * 0.32 - 4;
    g.strokeStyle = p.a; g.lineWidth = 1.3; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(sx, sy);
    const ex = gx + cw / 2, ey = gy - 3, cx = (sx + ex) / 2, cyc = Math.min(sy, ey) - (n ? 18 : 24);
    g.quadraticCurveTo(cx, cyc, ex, ey); g.stroke(); g.setLineDash([]);
    head(g, cx, cyc, ex, ey, p.a);
    txt(g, n ? "plays 2♦" : "Sentinel7 plays 2♦", hcx, hcy + hh / 2 + R * (1 - Math.cos(2 * spread)) + (n ? 16 : 20), p.a, 9.5, "center");
  },

  // the four-joint arm in 3D, reaching a cube by inverse kinematics, inside its reachable workspace
  pincherx: (g, W, H, p) => {
    const n = W < 460, raw = view(-0.72, 0.52, 13);
    const L0 = 0.55, L1 = 1.25, L2 = 1.15, L3 = 0.42, R = L1 + L2;
    const fx0 = -2.3, fx1 = 2.5, fy0 = -2.1, fy1 = 2.3;
    const { P, P2, s } = fit(raw, [[fx0, fy0, 0], [fx1, fy0, 0], [fx1, fy1, 0], [fx0, fy1, 0], [0, 0, 2.0]], 14, n ? 24 : 28, W - 14, H - 8);
    floorGrid(g, P2, fx0, fx1, fy0, fy1, p);
    // workspace on the floor: the annulus between the inner and outer reach (a section of the torus)
    const ring = (rad: number) => floorEllipse(P2, 0, 0, rad, rad, 0, 64);
    const outer = ring(R * 0.94), inner = ring(0.55);
    g.beginPath(); [outer, inner].forEach((rg) => { rg.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); });
    g.fillStyle = p.b; g.globalAlpha = 0.1; g.fill("evenodd"); g.globalAlpha = 1;
    pline(g, outer.concat([outer[0]]), p.b, 1.1, [4, 3]);
    const place: V3 = [-1.35, -1.0, 0];
    pline(g, [P2([place[0] - 0.25, place[1] - 0.25, 0]), P2([place[0] + 0.25, place[1] - 0.25, 0]), P2([place[0] + 0.25, place[1] + 0.25, 0]), P2([place[0] - 0.25, place[1] + 0.25, 0]), P2([place[0] - 0.25, place[1] - 0.25, 0])], p.muted, 1.2, [3, 3]);
    const cubes: [V3, string][] = [[[1.5, -0.6, 0], p.a], [[1.75, 0.65, 0], p.b], [[0.85, 1.45, 0], p.d]];
    // closed-form inverse kinematics to the top of the blue cube, elbow up
    const tgt = cubes[0][0], th0 = Math.atan2(tgt[1], tgt[0]), rT = Math.hypot(tgt[0], tgt[1]), zT = 0.4 + L3 + 0.04;
    const dx = rT, dz = zT - L0, D = Math.min(L1 + L2 - 1e-3, Math.hypot(dx, dz));
    const t2 = -Math.acos(Math.max(-1, Math.min(1, (D * D - L1 * L1 - L2 * L2) / (2 * L1 * L2))));
    const t1 = Math.atan2(dz, dx) - Math.atan2(L2 * Math.sin(t2), L1 + L2 * Math.cos(t2));
    const j1: Pt = [0, L0], j2: Pt = [L1 * Math.cos(t1), L0 + L1 * Math.sin(t1)], j3: Pt = [j2[0] + L2 * Math.cos(t1 + t2), j2[1] + L2 * Math.sin(t1 + t2)], j4: Pt = [j3[0], j3[1] - L3];
    const to3 = ([rr0, z]: Pt): V3 => [rr0 * Math.cos(th0), rr0 * Math.sin(th0), z];
    const baseD = P([0, 0, 0])[2];
    const drawCube = ([c, col]: [V3, string]) => box3(g, P, [c[0] - 0.2, c[1] - 0.2, 0], [0.4, 0.4, 0.4], col, mix(col, "#000000", 0.35));
    const sorted = cubes.slice().sort((a, b) => P(b[0])[2] - P(a[0])[2]);
    sorted.filter((c) => P(c[0])[2] > baseD).forEach(drawCube);
    cyl3(g, P, [0, 0, 0], 0.38, 0.14, mix(p.text, p.bg, 0.3), mix(p.text, p.bg, 0.45));
    cyl3(g, P, [0, 0, 0.14], 0.2, L0 - 0.14, mix(p.text, p.bg, 0.15), mix(p.text, p.bg, 0.35));
    const arm = [j1, j2, j3, j4].map((q) => P2(to3(q)));
    g.lineCap = "round"; g.lineJoin = "round";
    pline(g, arm, p.text, Math.max(4, s * 0.16));
    g.lineCap = "butt"; g.lineJoin = "miter";
    arm.slice(0, 3).forEach(([x, y]) => { g.fillStyle = p.bg; g.beginPath(); g.arc(x, y, Math.max(4, s * 0.1), 0, 7); g.fill(); g.strokeStyle = p.a; g.lineWidth = 2.2; g.stroke(); });
    const perp: V3 = [-Math.sin(th0) * 0.1, Math.cos(th0) * 0.1, 0];
    [-1, 1].forEach((sg) => { const a = to3(j4), b: V3 = [a[0] + perp[0] * sg, a[1] + perp[1] * sg, a[2]], c: V3 = [b[0], b[1], b[2] - 0.14]; pline(g, [P2(a), P2(b), P2(c)], p.text, 2); });
    sorted.filter((c) => P(c[0])[2] <= baseD).forEach(drawCube);
    // pick-and-place path: from the blue cube up and over to the place square
    const path: Pt[] = [];
    for (let i = 0; i <= 40; i++) { const t = i / 40; path.push(P2([tgt[0] + (place[0] - tgt[0]) * t, tgt[1] + (place[1] - tgt[1]) * t, 0.5 + 1.3 * Math.sin(Math.PI * t)])); }
    pline(g, path, p.a, 1.4, [5, 4]);
    head(g, path[38][0], path[38][1], path[40][0], path[40][1], p.a);
    const pk = P2([tgt[0] + 0.3, tgt[1] - 0.3, 0]); txt(g, "pick", pk[0] + 6, pk[1] + 12, p.a, 9.5);
    const pl = P2([place[0] - 0.3, place[1] - 0.3, 0]); txt(g, "place", pl[0], pl[1] + 14, p.muted, 9.5, "center");
    if (!n) { const wl = P2([R * 0.94 * Math.cos(-1.9), R * 0.94 * Math.sin(-1.9), 0]); txt(g, "reachable workspace", wl[0] - 4, wl[1] + 14, p.b, 9.5, "center"); }
    txt(g, n ? "PincherX-100 · IK" : "PincherX-100 · 4 joints · inverse kinematics", 16, 18, p.muted, 9.5);
  },

  // TurtleBot3 Burger in 3D following the red and green lines, passing an obstacle and scanning a corridor with its LiDAR
  turtlebot3: (g, W, H, p) => {
    const n = W < 460, raw = view(-0.4, 0.6, 13);
    const lane = (x: number) => 0.5 * Math.sin(x * 0.75 + 0.9);
    const fx0 = -4, fx1 = 4.4, fy0 = -1.9, fy1 = 1.9;
    const { P, P2, s } = fit(raw, [[fx0, fy0, 0], [fx1, fy0, 0], [fx1, fy1, 0], [fx0, fy1, 0], [fx1, fy1, 0.6]], 10, n ? 22 : 24, W - 10, H - 6);
    floorGrid(g, P2, fx0, fx1, fy0, fy1, p, 0.6);
    const xc = 2.2, yc = lane(xc);
    ([[-0.42, p.c], [0.42, p.d]] as [number, string][]).forEach(([off, col]) => {
      const pts: Pt[] = [];
      for (let x = fx0 + 0.1; x <= xc; x += 0.08) pts.push(P2([x, lane(x) + off, 0]));
      pline(g, pts, col, Math.max(2.2, s * 0.05));
    });
    const robot: V3 = [-1.7, lane(-1.7), 0];
    const obs: V3[] = [[0.25, lane(0.25) + 0.12, 0]];
    // planned path: swerve around the obstacle, then down the middle of the corridor
    const path: Pt[] = [];
    for (let x = robot[0] + 0.3; x <= fx1 - 0.2; x += 0.06) {
      const base = x < xc ? lane(x) : yc;
      const sw = -0.42 * Math.exp(-Math.pow((x - obs[0][0]) / 0.45, 2));
      path.push(P2([x, base + sw, 0.01]));
    }
    pline(g, path, p.a, 1.5, [5, 4]);
    // LiDAR scan from the robot: rays stop at the obstacle when they hit it
    const lz = 0.55, lid: V3 = [robot[0], robot[1], lz];
    const hits: Pt[] = [];
    g.strokeStyle = p.b; g.lineWidth = 0.8; g.globalAlpha = 0.45; g.beginPath();
    for (let k = 0; k < 36; k++) {
      const a = (k / 36) * Math.PI * 2, ux = Math.cos(a), uy = Math.sin(a);
      let d = 1.55;
      obs.forEach(([ox, oy]) => { const fxv = robot[0] - ox, fyv = robot[1] - oy, b = fxv * ux + fyv * uy, c = fxv * fxv + fyv * fyv - 0.2 * 0.2, disc = b * b - c; if (disc > 0) { const t = -b - Math.sqrt(disc); if (t > 0 && t < d) d = t; } });
      const a2 = P2(lid), b2 = P2([robot[0] + ux * d, robot[1] + uy * d, lz]);
      g.moveTo(a2[0], a2[1]); g.lineTo(b2[0], b2[1]); hits.push(b2);
    }
    g.stroke(); g.globalAlpha = 1;
    hits.forEach(([x, y]) => { g.fillStyle = p.b; g.fillRect(x - 1.2, y - 1.2, 2.4, 2.4); });
    // objects, far to near: walls, obstacle, robot
    const items: { d: number; draw: () => void }[] = [];
    const wallCol = mix(p.text, p.bg, 0.82);
    [[xc + 0.3, yc + 0.6], [xc + 0.3, yc - 0.72]].forEach(([wx, wy]) => items.push({ d: P([wx + 1, wy, 0])[2], draw: () => box3(g, P, [wx, wy, 0], [fx1 - 0.1 - wx, 0.12, 0.45], wallCol, mix(p.text, p.bg, 0.6)) }));
    obs.forEach((o) => items.push({ d: P(o)[2], draw: () => cyl3(g, P, o, 0.2, 0.62, p.a, mix(p.a, "#ffffff", 0.35)) }));
    items.push({ d: P(robot)[2], draw: () => {
      const dark = mix(p.text, p.bg, 0.12), plate = mix(p.text, p.bg, 0.28), [x, y] = robot;
      cyl3(g, P, [x, y, 0.04], 0.3, 0.05, dark, plate);
      const so = (z0: number, z1: number) => [0.8, 2.4, 3.9, 5.5].forEach((a) => pline(g, [P2([x + Math.cos(a) * 0.23, y + Math.sin(a) * 0.23, z0]), P2([x + Math.cos(a) * 0.23, y + Math.sin(a) * 0.23, z1])], dark, 1.4));
      so(0.09, 0.25); cyl3(g, P, [x, y, 0.25], 0.3, 0.04, dark, plate);
      so(0.29, 0.44); cyl3(g, P, [x, y, 0.44], 0.3, 0.04, dark, plate);
      cyl3(g, P, [x, y, 0.48], 0.13, 0.1, dark, mix(p.text, p.bg, 0.5));
    } });
    items.sort((a, b) => b.d - a.d).forEach((it) => it.draw());
    const l1 = P2([fx0 + 0.4, lane(fx0 + 0.4) - 1.2, 0]); txt(g, n ? "lines" : "red / green lines", l1[0], l1[1] + 4, p.muted, 9.5);
    const l2 = P2([obs[0][0], obs[0][1], 0.75]); txt(g, "obstacle", l2[0], l2[1] - 6, p.a, 9.5, "center");
    const l3 = P2([xc + 1.2, yc + 0.7, 0.5]); txt(g, "corridor", l3[0], l3[1] - 6, p.muted, 9.5, "center");
    const l4 = P2([robot[0], robot[1] + 1.55, lz]); txt(g, "LiDAR", l4[0], l4[1] - 4, p.b, 9.5, "center");
    txt(g, "TurtleBot3 · camera + LiDAR", 16, 18, p.muted, 9.5);
  },

  // TurtleBot4 in a room with coloured landmarks: the camera sights one, and the EKF estimate stays on the true path
  turtlebot4: (g, W, H, p) => {
    const n = W < 460, raw = view(-0.5, 0.62, 13);
    const fx0 = -3.2, fx1 = 3.4, fy0 = -2.1, fy1 = 2.7;
    const { P, P2, s } = fit(raw, [[fx0, fy0, 0], [fx1, fy0, 0], [fx1, fy1, 0], [fx0, fy1, 0], [fx0, fy1, 1], [fx1, fy1, 1]], 10, n ? 40 : 26, n ? W - 10 : W * 0.86, H - 6);
    void s;
    floorGrid(g, P2, fx0, fx1, fy0, fy1, p, 0.6);
    const truth = (t: number): V3 => [-2.6 + 4.9 * t, -1.4 + 1.6 * t + 0.55 * Math.sin(t * Math.PI * 1.4), 0];
    const odom = (t: number): V3 => { const [x, y] = truth(t); return [x - 0.35 * t * t, y + 0.95 * t * t, 0]; };
    const ekf = (t: number): V3 => { const [x, y] = truth(t); return [x + 0.03 * Math.sin(t * 21), y + 0.04 * Math.sin(t * 15), 0]; };
    const T = 0.8, curve = (f: (t: number) => V3, t1 = 1) => Array.from({ length: 61 }, (_, i) => P2(f((i / 60) * t1)));
    pline(g, curve(truth), p.faint, 1.2, [2, 3]);
    pline(g, curve(odom), p.b, 1.6, [6, 4]);
    pline(g, curve(ekf, T), p.text, 2.2);
    [0.2, 0.42, 0.62].forEach((t, i) => { const [x, y] = ekf(t), e = floorEllipse(P2, x, y, 0.26 + i * 0.03, 0.15, 0.5); pline(g, e.concat([e[0]]), p.c, 1.1); });
    const lms: [V3, string][] = [[[-2.5, 2.25, 0], p.c], [[0.1, 2.4, 0], p.d], [[2.6, 2.1, 0], p.a], [[3.0, -1.2, 0], p.b]];
    const rb = ekf(T), nx = ekf(T + 0.01), hd = Math.atan2(nx[1] - rb[1], nx[0] - rb[0]);
    const cam: V3 = [rb[0] + Math.cos(hd) * 0.12, rb[1] + Math.sin(hd) * 0.12, 0.62];
    const seen = lms[1][0], bear = Math.atan2(seen[1] - rb[1], seen[0] - rb[0]);
    const fov = [bear - 0.33, bear + 0.33].map((a) => P2([rb[0] + Math.cos(a) * 2.4, rb[1] + Math.sin(a) * 2.4, 0]));
    poly(g, [P2([rb[0], rb[1], 0]), fov[0], fov[1]], mix(p.a, p.bg, 0.86));
    const items: { d: number; draw: () => void }[] = [];
    lms.forEach(([c, col]) => items.push({ d: P(c)[2], draw: () => cyl3(g, P, c, 0.15, 0.95, col, mix(col, "#ffffff", 0.35)) }));
    items.push({ d: P(rb)[2], draw: () => {
      const [x, y] = rb, light = mix(p.text, p.bg, 0.8), dark = mix(p.text, p.bg, 0.15);
      cyl3(g, P, [x, y, 0], 0.34, 0.22, light, mix(p.text, p.bg, 0.88), mix(p.text, p.bg, 0.55));
      [0.8, 2.4, 3.9, 5.5].forEach((a) => pline(g, [P2([x + Math.cos(a) * 0.26, y + Math.sin(a) * 0.26, 0.22]), P2([x + Math.cos(a) * 0.26, y + Math.sin(a) * 0.26, 0.42])], dark, 1.3));
      cyl3(g, P, [x, y, 0.42], 0.32, 0.035, dark, mix(p.text, p.bg, 0.3));
      box3(g, P, [cam[0] - 0.06, cam[1] - 0.06, 0.45], [0.12, 0.12, 0.2], dark);
    } });
    items.sort((a, b) => b.d - a.d).forEach((it) => it.draw());
    const c2 = P2(cam), l2 = P2([seen[0], seen[1], 0.55]);
    pline(g, [c2, l2], p.a, 1.3, [3, 3]);
    // legend
    const lx = n ? 16 : W - 16, al: CanvasTextAlign = n ? "left" : "right", sw = 16;
    const row = (y: number, label: string, col: string, dash: number[], lw: number) => {
      font(g, 9.5); const tw = g.measureText(label).width, x1 = n ? lx : lx - tw - 6 - sw;
      pline(g, [[x1, y - 3], [x1 + sw, y - 3]], col, lw, dash);
      txt(g, label, n ? lx + sw + 6 : lx, y, col === p.text ? p.text : col, 9.5, al);
    };
    row(18, "EKF estimate", p.text, [], 2.2);
    row(32, "wheel odometry", p.b, [6, 4], 1.6);
    if (!n) row(46, "camera → landmark", p.a, [3, 3], 1.3);
    if (!n) txt(g, "TurtleBot4 · EKF", 16, 18, p.muted, 9.5);
  },

  // three documents read on the machine, 17 checks, and the file that fails one goes to a person; all of it stays local
  "kyc-agent": (g, W, H, p) => {
    const n = W < 460, pad = 16, soft = mix(p.text, p.bg, 0.86), paper = mix(p.bg, p.text, 0.025);
    // the machine boundary: nothing crosses it
    rr(g, pad - 6, n ? 26 : 30, W - 2 * pad + 12, H - (n ? 34 : 40), 8);
    g.setLineDash([5, 4]); g.strokeStyle = p.line; g.lineWidth = 1.2; g.stroke(); g.setLineDash([]);
    txt(g, n ? "local model · nothing leaves" : "on this machine · local Mistral · no document leaves", pad, n ? 19 : 22, p.muted, 9.5);
    // documents: ID with photo and MRZ, payslip, bank statement
    const dw = n ? 50 : 72, dh = n ? 36 : 50, dx = pad + 6, gapD = n ? 8 : 12;
    const top = n ? 38 : 48;
    const docs = n ? ["ID", "payslip", "statement"] : ["ID", "payslip", "bank statement"];
    docs.forEach((lab, i) => {
      const y = top + i * (dh + gapD + (n ? 4 : 6));
      rr(g, dx, y, dw, dh, 3); g.fillStyle = paper; g.fill(); g.strokeStyle = p.line; g.lineWidth = 1; g.stroke();
      if (i === 0) {
        g.fillStyle = mix(p.a, p.bg, 0.6); g.fillRect(dx + 5, y + 5, dw * 0.28, dh * 0.5);
        for (let k = 0; k < 3; k++) { g.fillStyle = soft; g.fillRect(dx + dw * 0.4, y + 6 + k * 6, dw * (0.5 - k * 0.08), 3); }
        font(g, n ? 5 : 6.5); g.fillStyle = p.muted; g.textAlign = "left";
        g.fillText(n ? "P<FRA<<<<<" : "P<FRA<<<<<<<<", dx + 4, y + dh - 9); g.fillText(n ? "12AB3456<7" : "12AB3456<7FRA", dx + 4, y + dh - 3);
      } else {
        for (let k = 0; k < 4; k++) { g.fillStyle = soft; g.fillRect(dx + 5, y + 6 + k * (dh - 12) / 4, (dw - 10) * (k === 3 ? 0.5 : 0.9 - k * 0.1), 3); }
        g.fillStyle = mix(p.text, p.bg, 0.5); g.fillRect(dx + dw - 22, y + dh - 9, 17, 3);
      }
      txt(g, lab, dx + dw + 6, y + dh / 2 + 3, p.faint, n ? 8.5 : 9.5);
    });
    // reading: OCR + model -> record
    const lx = dx + dw + (n ? 50 : 88), lw = n ? 58 : 92, lh = n ? 86 : 122, ly = top + (3 * dh + 2 * (gapD + (n ? 4 : 6)) - lh) / 2;
    rr(g, lx, ly, lw, lh, 4); g.fillStyle = p.bg; g.fill(); g.strokeStyle = p.text; g.lineWidth = 1.2; g.stroke();
    txt(g, "read", lx + 8, ly + (n ? 14 : 17), p.text, n ? 10.5 : 12, "left", "serif", 600);
    const fields = n ? ["name", "birth", "income"] : ["name", "date of birth", "income", "IBAN"];
    fields.forEach((f, i) => {
      const y = ly + (n ? 28 : 34) + i * (n ? 17 : 21);
      txt(g, f, lx + 8, y, p.muted, n ? 8 : 9);
      g.fillStyle = mix(p.a, p.bg, 0.55); g.fillRect(lx + 8, y + 3, (lw - 16) * (0.85 - (i % 3) * 0.15), n ? 3 : 4);
    });
    txt(g, "OCR + Mistral", lx + lw / 2, ly + lh + 13, p.faint, 9, "center");
    arrow(g, dx + dw + (n ? 34 : 70), ly + lh / 2, lx - 5, ly + lh / 2, p.faint);
    // checks
    const cx = lx + lw + (n ? 14 : 30), cw = n ? 64 : 104;
    const checks: [string, boolean][] = n
      ? [["MRZ", true], ["sanctions", true], ["income", false], ["IBAN", true]]
      : [["MRZ check digits", true], ["sanctions list", true], ["income vs payslip", false], ["IBAN valid", true], ["address match", true]];
    txt(g, "17 checks", cx, ly - 6, p.muted, 9.5);
    checks.forEach(([c, ok], i) => {
      const y = ly + 8 + i * (n ? 19 : 22);
      g.strokeStyle = ok ? p.d : p.c; g.lineWidth = 2; g.beginPath();
      if (ok) { g.moveTo(cx, y); g.lineTo(cx + 3.5, y + 4); g.lineTo(cx + 10, y - 4); }
      else { g.moveTo(cx + 1, y - 4); g.lineTo(cx + 9, y + 4); g.moveTo(cx + 9, y - 4); g.lineTo(cx + 1, y + 4); }
      g.stroke();
      txt(g, c, cx + 15, y + 4, ok ? p.text : p.c, n ? 9 : 10.5, "left", "serif");
    });
    arrow(g, lx + lw + 4, ly + lh / 2, cx - 6, ly + lh / 2, p.faint);
    // outcome: a person reviews, the decision goes into a hash-chained audit trail
    const ox = cx + cw + (n ? 8 : 16), ow = W - pad - ox, oy = ly + (n ? 0 : 4);
    const hx = ox + ow / 2, hr = n ? 7 : 9;
    g.fillStyle = p.text; g.beginPath(); g.arc(hx, oy + hr, hr, 0, 7); g.fill();
    g.beginPath(); g.arc(hx, oy + hr * 2 + hr * 1.9, hr * 1.7, Math.PI, 0); g.fill();
    txt(g, n ? "review" : "human review", hx, oy + hr * 5.4, p.c, n ? 9.5 : 11, "center", "serif", 600);
    arrow(g, cx + cw - (n ? 4 : 10), ly + 8 + 2 * (n ? 19 : 22), hx - hr * 2.2, oy + hr * 2.6, p.c);
    const by = oy + hr * 5.4 + (n ? 14 : 20), bs = n ? 10 : 14, nb = 3, bw = nb * bs + (nb - 1) * (n ? 5 : 7);
    for (let k = 0; k < nb; k++) {
      const x = hx - bw / 2 + k * (bs + (n ? 5 : 7));
      g.strokeStyle = p.muted; g.lineWidth = 1.2; g.strokeRect(x, by, bs, bs);
      if (k) pline(g, [[x - (n ? 5 : 7), by + bs / 2], [x, by + bs / 2]], p.muted, 1.2);
    }
    txt(g, n ? "audit" : "audit trail", hx, by + bs + 12, p.faint, 9, "center");
  },
};

/* ---------- Paint scheduler ----------
 * Each cover takes ~5–10 ms to draw (much more on a slow phone). Several covers reaching the screen in the same
 * frame (e.g. a menu jump passing the projects) used to be drawn together: a visible freeze. Now:
 *  - covers near the screen (now, not when they were queued) are drawn first, one per frame;
 *  - the others are drawn in the browser's idle time after load, one per idle slot, so they are usually ready
 *    before anyone scrolls to them;
 *  - nothing is drawn while a menu jump is running (the "nav-jump" event from data/site.ts). */
type Job = { el: HTMLElement; run: () => void; near: () => boolean };
const jobs = new Set<Job>();
let frameQueued = false;
let idleQueued = false;
type IdleWin = Window & { requestIdleCallback?: (cb: (d: { timeRemaining: () => number }) => void, o?: { timeout: number }) => number };

function nearest(nearOnly: boolean): Job | null {
  let best: Job | null = null, bestD = Infinity;
  const vh = window.innerHeight;
  jobs.forEach((j) => {
    if (nearOnly && !j.near()) return;
    const r = j.el.getBoundingClientRect();
    const d = r.bottom < 0 ? -r.bottom : r.top > vh ? r.top - vh : 0;
    if (d < bestD) { bestD = d; best = j; }
  });
  return best;
}
function runOne(nearOnly: boolean): boolean {
  const j = nearest(nearOnly);
  if (!j) return false;
  jobs.delete(j);
  j.run();
  return true;
}
function pump() {
  if (typeof window === "undefined") return;
  if (!frameQueued && Array.from(jobs).some((j) => j.near())) {
    frameQueued = true;
    requestAnimationFrame(() => {
      frameQueued = false;
      if (!isJumping()) runOne(true);
      if (!isJumping()) pump();
    });
  }
  if (!idleQueued && jobs.size) {
    idleQueued = true;
    const w = window as IdleWin;
    const idle = (cb: (d: { timeRemaining: () => number }) => void) =>
      w.requestIdleCallback ? w.requestIdleCallback(cb, { timeout: 4000 }) : window.setTimeout(() => cb({ timeRemaining: () => 8 }), 200);
    idle((d) => {
      idleQueued = false;
      if (!isJumping() && d.timeRemaining() > 6) runOne(false);
      pump();
    });
  }
}
if (typeof window !== "undefined") {
  window.addEventListener("nav-jump", (e) => { if (!(e as CustomEvent<{ active: boolean }>).detail?.active) pump(); });
}
function schedule(job: Job) {
  jobs.forEach((j) => { if (j.el === job.el) jobs.delete(j); });
  jobs.add(job);
  pump();
}

export default function ProjectCover({ id, alt }: { id: string; alt: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    const draw = DRAW[id];
    if (!cv || !draw) return;
    // Drawn through the scheduler above (never several covers in one frame), then again only when its size,
    // the theme or the fonts change.
    let near = false, lastW = 0, lastH = 0;
    const request = (force = false) => schedule({ el: cv, near: () => near, run: () => paint(force) });
    const paint = (force = false) => {
      const W = cv.clientWidth, H = cv.clientHeight;
      if (!W || !H || (!force && W === lastW && H === lastH)) return;
      lastW = W; lastH = H;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      const g = cv.getContext("2d");
      if (!g) return;
      const cs = getComputedStyle(cv), v = (n: string, f: string) => cs.getPropertyValue(n).trim() || f;
      const pal: Pal = {
        bg: v("--lab-bg", "#ffffff"), text: v("--text", "#1c1b19"), muted: v("--muted", "#5c5a55"), faint: v("--faint", "#8a8780"),
        line: v("--line-strong", "#b9b4a9"), a: v("--lab-a", "#1f77b4"), b: v("--lab-b", "#ff7f0e"), c: v("--s3", "#d62728"), d: v("--s4", "#2ca02c"),
      };
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = pal.bg; g.fillRect(0, 0, W, H);
      draw(g, W, H, pal, rng(id.length * 7919 + 13));
    };
    const io = new IntersectionObserver(([e]) => {
      near = e.isIntersecting;
      if (near) { if (!lastW) request(); else pump(); }   // about to be seen: anything pending for it goes to the front
    }, { rootMargin: "400px" });
    io.observe(cv);
    request();   // background (idle-time) drawing until it gets near the screen
    // New size, or shown again after being hidden by a filter while its turn came: (re)draw.
    const ro = new ResizeObserver(() => { const w = cv.clientWidth, h = cv.clientHeight; if (w && h && (w !== lastW || h !== lastH)) request(); });
    ro.observe(cv);
    const mo = new MutationObserver(() => request(true));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    // fonts not all in yet: fetch them, and redraw once they are if this cover was already drawn with the fallback
    if (!coverFontsLoaded()) loadCoverFonts().then(() => { if (lastW) request(true); });
    return () => { io.disconnect(); ro.disconnect(); mo.disconnect(); jobs.forEach((j) => { if (j.el === cv) jobs.delete(j); }); };
  }, [id]);

  return <canvas ref={ref} className="project-cover" role="img" aria-label={alt} />;
}
