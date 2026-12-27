/**
 * Visitor tracking for the portfolio (owner's choice: no answer to the banner = implicit consent, as the banner says).
 *
 * - "Accept" or no answer -> full visit: IP, approximate location, network/company (ipwho.is), a random visitor ID
 *                 kept in this browser to recognise return visits, plus everything below. With no answer it starts
 *                 IMPLIED_DELAY_MS after load ("implied" in the sheet), leaving a moment to click Decline.
 * - "Decline"  -> nothing more is sent, the stored visitor ID is deleted, and the script is asked to delete the
 *                 rows already recorded for this visit / visitor.
 *
 * NOTE: implied consent is not valid consent under GDPR / CNIL rules for a public site.
 *
 * Collected in memory from page load: link tag (?ref=...), traffic source (LinkedIn, Google, Indeed...), sections
 * viewed and seconds spent on each, the section the visitor left from, scroll depth, time on site and active time
 * (tab in front and used in the last minute), projects opened and seconds on each card, links clicked, email
 * copied, contact-form sends, skills explored (competency map, languages graph), filters used, language/theme
 * switches, use of the mini-AI demo (views opened, sentences generated, text typed into it), and how fast the
 * page loaded (server response, first paint, largest paint). Everything rides on one 1-second timer and passive
 * listeners: nothing extra is downloaded and nothing runs while the tab is hidden.
 * Data goes to a Google Apps Script web app writing one row per visit (tracking/google-apps-script.gs).
 * Owner opt-out: open the site once with ?notrack  (undo with ?track).
 */
import { TRACK_URL } from "../data/site";

export type Consent = "yes" | "no" | null;
const IMPLIED_DELAY_MS = 2000;

const CONSENT_KEY = "consent-tracking";
const OPTOUT_KEY = "notrack";
const SID_KEY = "visit-id";
const REF_KEY = "visit-ref";
const COUNTED_KEY = "visit-counted";
const VISITOR_KEY = "visitor-id";
const VISITS_KEY = "visitor-visits";
const FIRST_KEY = "visitor-first";
const SECTION_IDS = ["home", "projects", "activity", "expertise", "history", "languages", "certifications", "programming-languages", "contact"];

const ls = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  del: (k: string) => { try { localStorage.removeItem(k); } catch { /* private mode */ } },
};
const ss = {
  get: (k: string) => { try { return sessionStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { sessionStorage.setItem(k, v); } catch { /* private mode */ } },
  del: (k: string) => { try { sessionStorage.removeItem(k); } catch { /* private mode */ } },
};
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

const t0 = Date.now();
const sections: string[] = [];
const projects: string[] = [];
const links: string[] = [];
const projectSeconds: Record<string, number> = {};
const sectionSeconds: Record<string, number> = {};
const skills: string[] = [];
const filters: string[] = [];
const switches: string[] = [];
const perf: { ttfb?: number; fcp?: number; lcp?: number } = {};
const lab = { tabs: [] as string[], generations: 0, questions: [] as string[], resets: 0 };
let contactSent = 0;
let emailCopies = 0;
let activeSeconds = 0;
let lastInput = Date.now();
let currentSection = "";
let maxScroll = 0;
let collecting = false;
let started = false;
let geo: Record<string, string> = {};
let visitor: Record<string, string | number> = {};
let sentAny = false;
let geoReady = false;

const pushUnique = (arr: string[], v: string) => { if (v && !arr.includes(v)) arr.push(v); };

/** True when tracking is configured and this visitor is not the owner, a bot, or a local dev server. */
export function trackingAvailable(): boolean {
  if (!TRACK_URL || typeof window === "undefined") return false;
  if (/^(localhost|127\.|192\.168\.|0\.0\.0\.0)/.test(window.location.hostname)) return false;
  if (/bot|crawl|spider|slurp|lighthouse|headless|preview/i.test(navigator.userAgent)) return false;
  return ls.get(OPTOUT_KEY) !== "1";
}

export const getConsent = (): Consent => {
  const v = ls.get(CONSENT_KEY);
  return v === "yes" || v === "no" ? v : null;
};

export function setConsent(v: "yes" | "no") {
  ls.set(CONSENT_KEY, v);
  if (v === "yes") { if (geoReady) send("update"); else start(); return; }   // record "yes" instead of "implied"
  const id = ls.get(VISITOR_KEY);
  if (TRACK_URL && (sentAny || id)) post({ kind: "withdraw", sid: ss.get(SID_KEY) || "", visitor: id || "" });
  started = false; geoReady = false;
  geo = {}; visitor = {};
  [VISITOR_KEY, VISITS_KEY, FIRST_KEY].forEach(ls.del);
  ss.del(SID_KEY); ss.del(COUNTED_KEY);
}

/** On unless the visitor declined. "yes" = clicked Accept, "implied" = no answer. */
function consentLabel(): "yes" | "implied" | null {
  if (!collecting || !trackingAvailable()) return null;
  const c = getConsent();
  return c === "yes" ? "yes" : c === null ? "implied" : null;
}

// text/plain body = "simple" request: no CORS preflight, works with Apps Script.
function post(data: object) {
  const body = JSON.stringify(data);
  const ok = navigator.sendBeacon?.(TRACK_URL, new Blob([body], { type: "text/plain" }));
  if (!ok) fetch(TRACK_URL, { method: "POST", mode: "no-cors", keepalive: true, body }).catch(() => {});
}

function sessionId(): string {
  let id = ss.get(SID_KEY);
  if (!id) { id = newId(); ss.set(SID_KEY, id); }
  return id;
}

/** Link tag from ?ref=bnp (or utm_campaign / utm_source), kept for the whole visit. */
function readRef(): string {
  const q = new URLSearchParams(window.location.search);
  const raw = q.get("ref") || q.get("utm_campaign") || q.get("utm_source") || "";
  const tag = raw.toLowerCase().replace(/[^a-z0-9._-]/g, "").slice(0, 40);
  if (tag) ss.set(REF_KEY, tag);
  return tag || ss.get(REF_KEY) || "";
}

/** Where the visit came from, in plain words (the raw referrer is kept too). */
function sourceOf(): string {
  const q = new URLSearchParams(window.location.search);
  const utm = (q.get("utm_source") || "").toLowerCase();
  const ref = document.referrer;
  let host = "";
  try { host = ref ? new URL(ref).hostname.replace(/^www\./, "") : ""; } catch { host = ref.slice(0, 40); }
  const h = (utm || host || "").toLowerCase();
  const rules: [RegExp, string][] = [
    [/linkedin|lnkd\.in/, "LinkedIn"], [/indeed/, "Indeed"], [/welcometothejungle|wttj/, "Welcome to the Jungle"],
    [/apec/, "APEC"], [/hellowork/, "HelloWork"], [/glassdoor/, "Glassdoor"], [/francetravail|pole-emploi/, "France Travail"],
    [/github/, "GitHub"], [/kaggle/, "Kaggle"], [/google\./, "Google search"], [/bing\./, "Bing"], [/duckduckgo/, "DuckDuckGo"],
    [/qwant/, "Qwant"], [/ecosia/, "Ecosia"], [/mail\.google|outlook|office|live\.com|yahoo|proton/, "Webmail"],
    [/t\.co$|twitter|x\.com/, "X / Twitter"], [/facebook|fb\.com/, "Facebook"], [/teams\.|slack/, "Teams / Slack"],
  ];
  for (const [re, name] of rules) if (re.test(h)) return name;
  if (/^android-app:\/\/com\.linkedin/.test(ref)) return "LinkedIn";
  if (host === window.location.hostname) return "Same site";
  if (h) return h.slice(0, 40);
  return "Direct (typed, bookmark, email or PDF)";
}

/** Return visits (only with consent): random ID kept in this browser, visit number, date of first visit. */
function visitorInfo(): Record<string, string | number> {
  let id = ls.get(VISITOR_KEY);
  if (!id) { id = newId(); ls.set(VISITOR_KEY, id); ls.set(FIRST_KEY, new Date().toISOString().slice(0, 10)); ls.set(VISITS_KEY, "0"); }
  let n = Number(ls.get(VISITS_KEY)) || 0;
  if (!ss.get(COUNTED_KEY)) { n += 1; ls.set(VISITS_KEY, String(n)); ss.set(COUNTED_KEY, "1"); }
  return { visitor: id, visitNo: Math.max(n, 1), firstVisit: ls.get(FIRST_KEY) || "" };
}

function device(): string {
  const ua = navigator.userAgent;
  const os = /Windows/.test(ua) ? "Windows" : /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android"
    : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "Other";
  const br = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox"
    : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Other";
  const kind = /Mobi|iPhone|Android.*Mobile/.test(ua) ? "mobile" : /iPad|Tablet|Android/.test(ua) ? "tablet" : "desktop";
  return `${br} · ${os} · ${kind}`;
}

async function lookupGeo(): Promise<Record<string, string>> {
  const get = async (url: string) => {
    const ctl = new AbortController();
    const timer = window.setTimeout(() => ctl.abort(), 4000);
    try { const r = await fetch(url, { signal: ctl.signal }); return r.ok ? await r.json() : null; }
    finally { window.clearTimeout(timer); }
  };
  try {
    const d = await get("https://ipwho.is/");
    if (d && d.success !== false) return { ip: d.ip, city: d.city, region: d.region, country: d.country, org: d.connection?.org || d.connection?.isp || "" };
  } catch { /* try the fallback */ }
  try {
    const d = await get("https://get.geojs.io/v1/ip/geo.json");
    if (d) return { ip: d.ip, city: d.city, region: d.region, country: d.country, org: d.organization_name || "" };
  } catch { /* give up: the visit is still recorded without location */ }
  return {};
}

const secondsList = (m: Record<string, number>) => Object.entries(m)
  .filter(([, s]) => s >= 2)
  .sort((a, b) => b[1] - a[1])
  .map(([id, s]) => `${id} ${s}s`)
  .join(", ");
const projectTimes = () => secondsList(projectSeconds);
const loadText = () => [perf.lcp != null ? `LCP ${perf.lcp}` : "", perf.fcp != null ? `FCP ${perf.fcp}` : "",
  perf.ttfb != null ? `server ${perf.ttfb}` : ""].filter(Boolean).join(" · ");

const labSummary = () => [
  lab.tabs.length ? `views: ${lab.tabs.join(", ")}` : "",
  lab.generations ? `${lab.generations} generation${lab.generations > 1 ? "s" : ""}` : "",
  lab.questions.length ? `typed: ${lab.questions.map((q) => `“${q}”`).join(", ")}` : "",
  lab.resets ? `${lab.resets} reset${lab.resets > 1 ? "s" : ""}` : "",
].filter(Boolean).join(" · ");

function send(kind: "visit" | "update") {
  const consent = consentLabel();
  if (!consent || !TRACK_URL) return;
  if (!visitor.visitor) visitor = visitorInfo();   // tab hidden before start() finished: send without location
  sentAny = true;
  post({
    sid: sessionId(),
    kind,
    consent,
    ref: readRef(),
    ...geo,
    ...visitor,
    referrer: document.referrer,
    page: window.location.href,
    lang: document.documentElement.lang,
    theme: document.documentElement.dataset.theme || "",
    device: device(),
    screen: `${window.screen.width}x${window.screen.height}`,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "",
    duration: Math.round((Date.now() - t0) / 1000),
    scroll: maxScroll,
    sections: sections.join(" > "),
    projects: projects.join(", "),
    projectTimes: projectTimes(),
    links: links.join(", "),
    contact: contactSent,
    lab: labSummary(),
    source: sourceOf(),
    emailCopies,
    skills: skills.join(", "),
    filters: filters.join(", "),
    sectionTimes: secondsList(sectionSeconds),
    lastSection: currentSection,
    active: activeSeconds,
    switches: switches.join(", "),
    load: loadText(),
    lcp: perf.lcp ?? "",
  });
}

async function start() {
  if (started || !trackingAvailable() || getConsent() === "no") return;
  started = true;
  if (!visitor.visitor) visitor = visitorInfo();
  geo = await lookupGeo();
  geoReady = true;
  if (getConsent() === "no") return;   // declined while the lookup was running
  send("visit");
}

export type TrackEvent = "contact" | "email-copy" | "skill" | "filter" | "lab-tab" | "lab-generate" | "lab-ask" | "lab-reset";

/** Records a meaningful action. A contact-form send or an email copy is sent right away (strongest interest signals). */
export function trackEvent(e: TrackEvent, value = "") {
  if (e === "lab-tab") pushUnique(lab.tabs, value);
  else if (e === "lab-generate") lab.generations += 1;
  else if (e === "lab-ask") { if (lab.questions.length < 10) pushUnique(lab.questions, value); }
  else if (e === "lab-reset") lab.resets += 1;
  else if (e === "skill") { if (skills.length < 30) pushUnique(skills, value); }
  else if (e === "filter") { if (filters.length < 20) pushUnique(filters, value); }
  else if (e === "email-copy") { emailCopies += 1; send("update"); }
  else { contactSent += 1; send("update"); }
}

/** Call once on app mount. Collects behaviour locally; what is sent depends on the consent choice (see top). */
export function initTracking() {
  const q = new URLSearchParams(window.location.search);
  if (q.has("notrack")) ls.set(OPTOUT_KEY, "1");
  if (q.has("track")) ls.del(OPTOUT_KEY);
  if (collecting || !trackingAvailable()) return;
  collecting = true;
  readRef();

  // "active" = the visitor did something in the last minute (setting a number is all these listeners do)
  const touch = () => { lastInput = Date.now(); };
  ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"].forEach((t) => window.addEventListener(t, touch, { passive: true }));

  let pending = 0;
  const onScroll = () => {
    lastInput = Date.now();
    if (pending) return;
    pending = window.setTimeout(() => {
      pending = 0;
      const doc = document.documentElement;
      maxScroll = Math.max(maxScroll, Math.round(((window.scrollY + window.innerHeight) / doc.scrollHeight) * 100));
      const mid = window.innerHeight / 2;
      for (const id of SECTION_IDS) {
        const r = document.getElementById(id)?.getBoundingClientRect();
        if (r && r.top < mid && r.bottom > mid) pushUnique(sections, id);
      }
    }, 400);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // One timer for every "seconds" figure: active time, seconds per section (the one across the middle of the
  // screen, which is also where the visitor left from), and seconds each project card is at least half on screen.
  window.setInterval(() => {
    if (document.visibilityState !== "visible") return;
    if (Date.now() - lastInput < 60000) activeSeconds += 1;
    const vw = window.innerWidth, vh = window.innerHeight;
    let here = "";
    for (const id of SECTION_IDS) {
      const r = document.getElementById(id)?.getBoundingClientRect();
      if (r && r.top < vh / 2 && r.bottom > vh / 2) { here = id; break; }
    }
    if (!here && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) here = "footer";
    if (here) { sectionSeconds[here] = (sectionSeconds[here] || 0) + 1; currentSection = here; }
    document.querySelectorAll<HTMLElement>("article[id^='project-']").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const w = Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0));
      const h = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
      if ((w * h) / (r.width * r.height) >= 0.5) {
        const id = el.id.replace(/^project-/, "");
        projectSeconds[id] = (projectSeconds[id] || 0) + 1;
      }
    });
  }, 1000);

  document.addEventListener("click", (e) => {
    const el = e.target as Element | null;
    const a = el?.closest?.("a[href]") as HTMLAnchorElement | null;
    if (a && a.hostname && a.hostname !== window.location.hostname) pushUnique(links, a.href.replace(/^https?:\/\/(www\.)?/, ""));
    else if (a?.href.startsWith("mailto:")) pushUnique(links, "email");
    if (el?.closest?.(".project-image-button, .project-featured-title-button, .project-more")) {
      pushUnique(projects, (el.closest("article[id^='project-']")?.id || "").replace(/^project-/, ""));
    }
  }, { capture: true, passive: true });
  window.addEventListener("project-focus", (e) => pushUnique(projects, (e as CustomEvent<{ id: string }>).detail?.id || ""));

  // Language / theme switches, read from the page itself (no component has to report them).
  const html = document.documentElement;
  let seen = { lang: html.lang, theme: html.dataset.theme || "dark" };
  new MutationObserver(() => {
    const now = { lang: html.lang, theme: html.dataset.theme || "dark" };
    if (now.lang !== seen.lang && switches.length < 20) switches.push(`language → ${now.lang}`);
    if (now.theme !== seen.theme && switches.length < 20) switches.push(`theme → ${now.theme}`);
    seen = now;
  }).observe(html, { attributes: true, attributeFilter: ["lang", "data-theme"] });

  // How fast the page appeared for this visitor (browser timings, nothing extra measured or downloaded).
  try {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (nav && nav.responseStart > 0) perf.ttfb = Math.round(nav.responseStart);
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (e.name === "first-contentful-paint") perf.fcp = Math.round(e.startTime);
    }).observe({ type: "paint", buffered: true });
    new PerformanceObserver((list) => {
      const all = list.getEntries(); if (all.length) perf.lcp = Math.round(all[all.length - 1].startTime);
    }).observe({ type: "largest-contentful-paint", buffered: true });
  } catch { /* older browser: no timings */ }

  // Final numbers (time on site, scroll depth, what was opened) when the tab is hidden or closed.
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") send("update"); });
  window.addEventListener("pagehide", () => send("update"));

  if (getConsent() === "yes") start();
  else if (getConsent() === null) window.setTimeout(start, IMPLIED_DELAY_MS);
}
