import { mountUpTo } from "../lazy/registry";

export const EMAIL = "zineddine.bouhadjira@outlook.fr";
/** Where contact-form messages are delivered (by FormSubmit). The address shown on the site stays EMAIL.
 *  The first message sent to a new address triggers FormSubmit's "Activate Form" email; nothing is delivered until it is clicked. */
export const FORM_TO = "zed.bouhadjira@gmail.com";
export const GITHUB_USER = "2ineddine";
export const GITHUB = `https://github.com/${GITHUB_USER}`;
export const LINKEDIN = "https://fr.linkedin.com/in/zineddine-bouhadjira";
/** Google Apps Script web-app URL that records visits (see tracking/README.md). Empty = tracking and consent banner off. */
export const TRACK_URL = process.env.REACT_APP_TRACK_URL || "";

// Order and category of the project cards; their content is in projects.ts.
export const PROJECTS = [
  { id: "kyc-agent", title: "GenAI KYC Assistant – Local Document Agent", cat: "LLM" },
  { id: "nvidia", title: "NVIDIA Nemotron Fine-tuning – Kaggle Competition", cat: "LLM" },
  { id: "credit-scoring", title: "Explainable Credit Scoring", cat: "ML" },
  { id: "motor-insurance", title: "Motor Insurance Pricing", cat: "ML" },
  { id: "motion", title: "Motion Detection, Estimation and Tracking on Images", cat: "Vision" },
  { id: "yolo26", title: "YOLO26 – Pothole and Crack Detection on Roads", cat: "Vision" },
  { id: "labor-code", title: "Retrieval-Augmented Generation System for French Labor Code", cat: "LLM" },
  { id: "source-separation", title: "Singing Voice Separation with Deep U-Net", cat: "Audio" },
  { id: "matcha", title: "Matcha-TTS Implementation Analysis", cat: "Audio" },
  { id: "jungle", title: "Self-Supervised Acoustic Representation Learning for Forest Soundscapes", cat: "Audio" },
  { id: "sevens", title: "Sevens Card Game – C++ Engine and Strategy", cat: "Game AI" },
  { id: "pincherx", title: "PincherX-100 Robot Arm – Simulation and Control", cat: "Robotics" },
  { id: "turtlebot3", title: "TurtleBot3 – Autonomous Navigation Challenges", cat: "Robotics" },
  { id: "turtlebot4", title: "TurtleBot4 – Camera and Odometry Fusion with an EKF", cat: "Robotics" },
] as const;

export const SECTIONS: { id: string; en: string; fr: string }[] = [
  { id: "home", en: "Home", fr: "Accueil" },
  { id: "projects", en: "Projects", fr: "Projets" },
  { id: "expertise", en: "Skills", fr: "Compétences" },
  { id: "history", en: "Experience", fr: "Parcours" },
  { id: "languages", en: "Languages", fr: "Langues" },
  { id: "certifications", en: "Certifications", fr: "Certifications" },
  { id: "programming-languages", en: "Programming", fr: "Langages" },
  { id: "contact", en: "Contact", fr: "Contact" },
];

/* ---------- Smooth scrolling (one engine for the whole site) ----------
 * The browser's own smooth scroll takes up to ~2.5 s over a long page and can't be steered. This one:
 * eases over 0.3–0.7 s whatever the distance, follows its target if the layout shifts while it
 * runs (lazy sections, images), stops the moment the visitor scrolls by hand, and is instant with
 * "reduce motion". Listeners can follow it through the "nav-jump" event (the menu uses it to stop flickering). */
let jumpId = 0;
let jumpActive = false;
/** True while a menu jump is animating. Code loaded in the middle of a jump (a lazy section's chunk) missed the
 *  "nav-jump" start event, so it reads this instead. */
export const isJumping = () => jumpActive;
const reduceMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
/** CSS-style cubic-bezier easing. */
function bezier(x1: number, y1: number, x2: number, y2: number) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = (t: number) => ((ax * t + bx) * t + cx) * t;
  const Y = (t: number) => ((ay * t + by) * t + cy) * t;
  const dX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) { const d = dX(t); if (Math.abs(d) < 1e-6) break; t -= (X(t) - x) / d; }
    return Y(Math.max(0, Math.min(1, t)));
  };
}
// "Fast out, slow in": gets going at once and spends its time on a long, soft landing.
const ease = bezier(0.4, 0, 0.2, 1);
const maxScroll = () => document.documentElement.scrollHeight - window.innerHeight;
const headerPad = () => parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
// The stylesheet has no scroll-behavior: smooth (this engine does every smooth scroll), so a plain scrollTo is instant
// and costs nothing: no style change per frame.
const jumpTo = (y: number) => window.scrollTo(0, y);
const SCROLL_KEYS = ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "];
// Last time the visitor scrolled by hand: a jump never re-aims against them.
let userScrollAt = 0;
if (typeof window !== "undefined") {
  const mark = (e: Event) => { if (e.type !== "keydown" || SCROLL_KEYS.includes((e as KeyboardEvent).key)) userScrollAt = performance.now(); };
  ["wheel", "touchstart", "keydown", "pointerdown"].forEach((t) => window.addEventListener(t, mark, { passive: true, capture: true }));
}

/** Smoothly scroll so that dest() (re-read every frame) is reached. Resolves when done or cancelled. */
function endJump(target: string) {
  jumpActive = false;
  window.dispatchEvent(new CustomEvent("nav-jump", { detail: { id: target, active: false } }));
}

/** `hold` = the caller (scrollToId) ends the jump itself, after its own follow-up work. */
export function smoothScroll(dest: () => number, target = "", hold = false): Promise<void> {
  const id = ++jumpId;
  const clamp = (y: number) => Math.max(0, Math.min(maxScroll(), y));
  const start = window.scrollY;
  const dist = Math.abs(clamp(dest()) - start);
  jumpActive = true;
  window.dispatchEvent(new CustomEvent("nav-jump", { detail: { id: target, active: true } }));
  let cancelled = false;
  const cancel = (e: Event) => { if (e.type !== "keydown" || SCROLL_KEYS.includes((e as KeyboardEvent).key)) cancelled = true; };
  const finish = () => {
    ["wheel", "touchstart", "keydown"].forEach((t) => window.removeEventListener(t, cancel));
    if (id === jumpId && !hold) endJump(target);
  };
  ["wheel", "touchstart", "keydown"].forEach((t) => window.addEventListener(t, cancel, { passive: true }));
  if (dist < 2 || reduceMotion()) { jumpTo(clamp(dest())); finish(); return Promise.resolve(); }
  // Long jumps 0.7 s at most; short corrections a quick 0.3 s.
  const duration = Math.min(700, Math.max(300, 300 + dist * 0.08));
  // Elapsed time advances at most 34 ms per frame: if the browser stalls (a section mounting), the scroll carries on
  // from where it was instead of leaping ahead.
  let elapsed = 0, last = performance.now(), first = true;
  return new Promise((resolve) => {
    const step = (now: number) => {
      if (cancelled || id !== jumpId) { finish(); resolve(); return; }
      // The first frame always moves (its timestamp can be slightly before the click, which would read as no time
      // at all and leave the page still until the next frame, possibly behind a section mounting).
      elapsed += first ? 16 : Math.max(0, Math.min(34, now - last));
      first = false;
      last = now;
      const t = Math.min(1, elapsed / duration);
      jumpTo(start + (clamp(dest()) - start) * ease(t));
      if (t < 1) requestAnimationFrame(step); else { finish(); resolve(); }
    };
    requestAnimationFrame(step);
  });
}

/**
 * Scroll an element to just under the fixed header (or to the very top for "home"), landing exactly on it.
 * `ready` = sections still loading above the target: the scroll starts at once and follows the target while they
 * arrive, then re-aims once they are in.
 */
export async function scrollToId(id: string, ready?: Promise<void>): Promise<void> {
  const el = () => document.getElementById(id);
  if (!el()) return;
  const pad = headerPad();   // read once per jump, not on every frame
  const dest = () => (id === "home" ? 0 : (el()?.getBoundingClientRect().top || 0) + window.scrollY - pad);
  const began = performance.now();
  // The jump counts as running ("nav-jump" active) until the very end, through the wait for sections still mounting
  // and the correction: what waits for it to finish (deferred section mounts, cover drawing, the menu's scroll-spy)
  // must not start in between, right before the landing.
  const main = smoothScroll(dest, id, true);
  const mine = jumpId;   // read now: a later click starts a newer jump, and this one must then leave it alone
  const owned = () => jumpId === mine;
  try {
    await main;
    if (ready && owned() && userScrollAt <= began) await untilSettledOrUserScroll(ready, began);
    if (userScrollAt > began || !owned()) return;   // the visitor (or another jump) took over
    // Sections that just mounted may have moved it: one quick correction, then hold it in place while the page settles.
    if (Math.abs(clampY(dest()) - window.scrollY) > 3) await smoothScroll(dest, id);   // ends the jump itself
    holdAnchor(dest, began);
  } finally {
    if (owned()) endJump(id);
  }
}

/** Resolves once `p` settles, or as soon as the visitor scrolls by hand. */
function untilSettledOrUserScroll(p: Promise<unknown>, since: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => { window.clearInterval(poll); resolve(); };
    const poll = window.setInterval(() => { if (userScrollAt > since) done(); }, 100);
    p.then(done, done);
  });
}

const clampY = (y: number) => Math.max(0, Math.min(maxScroll(), y));

/**
 * For a moment after a jump lands, keep the target exactly where it is if something above it changes height
 * (data arriving, a late image): what browsers' scroll anchoring does, which section reveal animations can switch
 * off. Any touch, wheel, key or click from the visitor ends it at once.
 */
function holdAnchor(dest: () => number, began: number, ms = 2500) {
  const mine = jumpId;
  let raf = 0;
  const ro = new ResizeObserver(() => { if (!raf) raf = requestAnimationFrame(fix); });
  const stop = () => { ro.disconnect(); window.clearTimeout(timer); cancelAnimationFrame(raf); };
  function fix() {
    raf = 0;
    if (userScrollAt > began || jumpId !== mine) { stop(); return; }
    const y = clampY(dest());
    if (Math.abs(y - window.scrollY) > 1) jumpTo(y);
  }
  document.querySelectorAll<HTMLElement>(".lazy-section, #home").forEach((s) => ro.observe(s));
  const timer = window.setTimeout(stop, ms);
}

/** Smooth scroll back to the top of the page. */
export const scrollToTop = () => smoothScroll(() => 0, "home");

/** Jump to a section. Lazy sections above it start mounting and the scroll starts at the same time. */
export async function goTo(id: string): Promise<void> {
  const ready = mountUpTo(id);
  await scrollToId(id, ready);
}

/** Jump to the competency map and highlight a tool/domain (used by the journey tags). */
export async function focusSkill(id: string): Promise<void> {
  await mountUpTo("expertise");
  window.dispatchEvent(new CustomEvent("skill-focus", { detail: { id } }));
}

export async function copyEmail(): Promise<boolean> {
  try { await navigator.clipboard.writeText(EMAIL); return true; } catch { return false; }
}


/** True on phones/tablets (coarse primary pointer) — used to say "tap" instead of "click"/"hover". */
export const isTouch = () => typeof window !== "undefined" && !!window.matchMedia?.("(pointer: coarse)").matches;
