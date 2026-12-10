/**
 * Visitor tracking (IP, approximate location, network/company, what was viewed).
 *
 * - Behaviour is collected in memory from page load, but NOTHING leaves the browser
 *   until the visitor clicks "Accept" in the consent banner (required in France / EU for IP storage).
 * - Data is sent to a Google Apps Script web app that writes one row per visit in a Google Sheet
 *   (see tracking/google-apps-script.gs and tracking/README.md).
 * - Owner opt-out: open the site once with ?notrack  (undo with ?track).
 */
import { TRACK_URL } from "../data/site";

export type Consent = "yes" | "no" | null;

const CONSENT_KEY = "consent-tracking";
const OPTOUT_KEY = "notrack";
const SID_KEY = "visit-id";
const SECTION_IDS = ["home", "projects", "activity", "expertise", "history", "languages", "certifications", "programming-languages", "contact"];

const ls = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  del: (k: string) => { try { localStorage.removeItem(k); } catch { /* private mode */ } },
};

const t0 = Date.now();
const sections: string[] = [];
const projects: string[] = [];
const links: string[] = [];
let maxScroll = 0;
let collecting = false;
let started = false;
let geo: Record<string, string> = {};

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
  if (v === "yes") start();
  else { started = false; try { sessionStorage.removeItem(SID_KEY); } catch { /* ignore */ } }
}

function sessionId(): string {
  try {
    let id = sessionStorage.getItem(SID_KEY);
    if (!id) { id = Date.now().toString(36) + Math.random().toString(36).slice(2, 10); sessionStorage.setItem(SID_KEY, id); }
    return id;
  } catch { return Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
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

function send(kind: "visit" | "update") {
  if (!started || !TRACK_URL) return;
  const body = JSON.stringify({
    sid: sessionId(),
    kind,
    ...geo,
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
    links: links.join(", "),
  });
  // text/plain body = "simple" request: no CORS preflight, works with Apps Script.
  const ok = navigator.sendBeacon?.(TRACK_URL, new Blob([body], { type: "text/plain" }));
  if (!ok) fetch(TRACK_URL, { method: "POST", mode: "no-cors", keepalive: true, body }).catch(() => {});
}

async function start() {
  if (started || !trackingAvailable() || getConsent() !== "yes") return;
  started = true;
  geo = await lookupGeo();
  send("visit");
}

/** Call once on app mount. Collects behaviour locally; sends only if consent is (or later becomes) "yes". */
export function initTracking() {
  const q = new URLSearchParams(window.location.search);
  if (q.has("notrack")) ls.set(OPTOUT_KEY, "1");
  if (q.has("track")) ls.del(OPTOUT_KEY);
  if (collecting || !trackingAvailable()) return;
  collecting = true;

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

  start();
}
