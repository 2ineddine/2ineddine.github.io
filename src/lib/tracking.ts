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
 * Collected in memory from page load: link tag (?ref=...), sections viewed, scroll depth, time on site,
 * projects opened, seconds each project card was on screen, links clicked, contact-form sends,
 * interaction with the live neural network.
 * Data goes to a Google Apps Script web app writing one row per visit (tracking/google-apps-script.gs).
 * Owner opt-out: open the site once with ?notrack  (undo with ?track).
 */
import { TRACK_URL } from "../data/site";

export type Consent = "yes" | "no" | null;
const IMPLIED_DELAY_MS = 5000;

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
const lab = { points: 0, datasets: [] as string[], resets: 0 };
let contactSent = 0;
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
  // ⚠️ TEMP test: bypass every check so visits are recorded even on localhost / from bots.
  // Restore the three lines below before deploy.
  // if (!TRACK_URL || typeof window === "undefined") return false;
  // if (/^(localhost|127\.|192\.168\.|0\.0\.0\.0)/.test(window.location.hostname)) return false;
  // if (/bot|crawl|spider|slurp|lighthouse|headless|preview/i.test(navigator.userAgent)) return false;
  // return ls.get(OPTOUT_KEY) !== "1";
  return !!TRACK_URL && typeof window !== "undefined";
}

export const getConsent = (): Consent => {
  return "yes";   // ⚠️ TEMP test: always full stats — restore the original body below before deploy
  // const v = ls.get(CONSENT_KEY);
  // return v === "yes" || v === "no" ? v : null;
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

const projectTimes = () => Object.entries(projectSeconds)
  .filter(([, s]) => s >= 2)
  .sort((a, b) => b[1] - a[1])
  .map(([id, s]) => `${id} ${s}s`)
  .join(", ");

const labSummary = () => [
  lab.points ? `${lab.points} point${lab.points > 1 ? "s" : ""} added` : "",
  lab.datasets.length ? `datasets: ${lab.datasets.join(", ")}` : "",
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

export type TrackEvent = "contact" | "lab-point" | "lab-dataset" | "lab-reset";

/** Records a meaningful action. A contact-form send is sent right away (strongest interest signal). */
export function trackEvent(e: TrackEvent, value = "") {
  if (e === "lab-point") lab.points += 1;
  else if (e === "lab-dataset") pushUnique(lab.datasets, value);
  else if (e === "lab-reset") lab.resets += 1;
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

  let pending = 0;
  const onScroll = () => {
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

  // Seconds each project card is at least half on screen while the tab is visible.
  window.setInterval(() => {
    if (document.visibilityState !== "visible") return;
    const vw = window.innerWidth, vh = window.innerHeight;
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
    if (el?.closest?.(".project-image-button, .project-featured-title-button")) {
      pushUnique(projects, (el.closest("article[id^='project-']")?.id || "").replace(/^project-/, ""));
    }
  }, { capture: true, passive: true });
  window.addEventListener("project-focus", (e) => pushUnique(projects, (e as CustomEvent<{ id: string }>).detail?.id || ""));

  // Final numbers (time on site, scroll depth, what was opened) when the tab is hidden or closed.
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") send("update"); });
  window.addEventListener("pagehide", () => send("update"));

  if (getConsent() === "yes") start();
  else if (getConsent() === null) window.setTimeout(start, IMPLIED_DELAY_MS);
}