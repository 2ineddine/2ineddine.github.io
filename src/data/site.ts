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
 * eases in and out over 0.4–0.75 s whatever the distance, follows its target if the layout shifts while it
 * runs (lazy sections, images), stops the moment the visitor scrolls by hand, and is instant with
 * "reduce motion". Listeners can follow it through the "nav-jump" event (the menu uses it to stop flickering). */
let jumpId = 0;
const reduceMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const maxScroll = () => document.documentElement.scrollHeight - window.innerHeight;
const headerPad = () => parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
const jumpTo = (y: number) => {
  const html = document.documentElement;
  const prev = html.style.scrollBehavior;
  html.style.scrollBehavior = "auto";   // the stylesheet's scroll-behavior: smooth would fight each frame
  window.scrollTo(0, y);
  html.style.scrollBehavior = prev;
};

/** Smoothly scroll so that dest() (re-read every frame) is reached. Resolves when done or cancelled. */
export function smoothScroll(dest: () => number, target = ""): Promise<void> {
  const id = ++jumpId;
  const clamp = (y: number) => Math.max(0, Math.min(maxScroll(), y));
  const start = window.scrollY;
  const dist = Math.abs(clamp(dest()) - start);
  window.dispatchEvent(new CustomEvent("nav-jump", { detail: { id: target, active: true } }));
  const finish = () => {
    ["wheel", "touchstart", "keydown"].forEach((t) => window.removeEventListener(t, cancel));
    if (id === jumpId) window.dispatchEvent(new CustomEvent("nav-jump", { detail: { id: target, active: false } }));
  };
  let cancelled = false;
  const SCROLL_KEYS = ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "];
  const cancel = (e: Event) => { if (e.type !== "keydown" || SCROLL_KEYS.includes((e as KeyboardEvent).key)) cancelled = true; };
  ["wheel", "touchstart", "keydown"].forEach((t) => window.addEventListener(t, cancel, { passive: true }));
  if (dist < 2 || reduceMotion()) { jumpTo(clamp(dest())); finish(); return Promise.resolve(); }
  const duration = Math.min(750, Math.max(400, 280 + dist * 0.1));
  const t0 = performance.now();
  return new Promise((resolve) => {
    const step = (now: number) => {
      if (cancelled || id !== jumpId) { finish(); resolve(); return; }
      const t = Math.min(1, (now - t0) / duration);
      jumpTo(start + (clamp(dest()) - start) * ease(t));
      if (t < 1) requestAnimationFrame(step); else { finish(); resolve(); }
    };
    requestAnimationFrame(step);
  });
}

/** Scroll an element to just under the fixed header (or to the very top for "home"), landing exactly on it. */
export async function scrollToId(id: string): Promise<void> {
  const el = () => document.getElementById(id);
  if (!el()) return;
  const dest = () => (id === "home" ? 0 : (el()?.getBoundingClientRect().top || 0) + window.scrollY - headerPad());
  await smoothScroll(dest, id);
  // Late layout changes (a lazy section finishing above) can still move it after we land: re-aim once.
  await new Promise((r) => setTimeout(r, 180));
  const off = Math.abs(Math.max(0, Math.min(maxScroll(), dest())) - window.scrollY);
  if (off > 4) await smoothScroll(dest, id);
}

/** Smooth scroll back to the top of the page. */
export const scrollToTop = () => smoothScroll(() => 0, "home");

/** Jump to a section. Lazy sections above it are mounted first so the target is where it will stay. */
export async function goTo(id: string): Promise<void> {
  await mountUpTo(id);
  await scrollToId(id);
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
