/**
 * Registry of lazily-mounted page sections.
 *
 * Sections below the fold are code-split and only rendered shortly before they scroll into view.
 * Anything that jumps to a section programmatically (nav links, hero buttons, ticker, timeline tags…)
 * calls `mountUpTo(id)` first, so every section above the target has its real height before we scroll.
 */
export type SectionEntry = {
  id: string;
  el: () => HTMLElement | null;
  ensure: () => Promise<void>; // start loading + mounting; resolves once the component is in React state
  mounted: () => boolean;
  /** false = only mount on demand (near viewport / explicit jump), never in the background idle pass */
  idle?: boolean;
  /** download + evaluate the section's code without mounting it (used in idle time for idle:false sections) */
  prefetch?: () => Promise<unknown>;
};

/* While a menu jump is running (the "nav-jump" event from data/site.ts), sections that would mount only because
 * they came near the screen wait for it to finish: mounting one mid-jump (e.g. the contact form, passed on the way
 * to "Programming") is a long freeze. Sections the jump itself needs are mounted by mountUpTo, unaffected. */
let jumping = false;
const afterJump = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("nav-jump", (e) => {
    jumping = !!(e as CustomEvent<{ active: boolean }>).detail?.active;
    if (!jumping) { const fns = Array.from(afterJump); afterJump.clear(); fns.forEach((fn) => fn()); }
  });
}
/** Run fn now, or once the current menu jump has finished. */
export function whenNotJumping(fn: () => void): void {
  if (jumping) afterJump.add(fn); else fn();
}

const entries = new Map<string, SectionEntry>();

export function registerSection(entry: SectionEntry): () => void {
  entries.set(entry.id, entry);
  return () => { if (entries.get(entry.id) === entry) entries.delete(entry.id); };
}

const nextFrames = (n: number) =>
  new Promise<void>((resolve) => {
    const step = (left: number): void => { if (left <= 0) resolve(); else requestAnimationFrame(() => step(left - 1)); };
    step(n);
    setTimeout(resolve, 120 * n + 200); // never hang in a background tab where rAF is paused
  });

/** Mount every section that comes before `id` in the page (and `id` itself); no id = all sections. */
export async function mountUpTo(id?: string): Promise<void> {
  const target = id ? document.getElementById(id) : null;
  const need = Array.from(entries.values()).filter((e) => {
    if (e.mounted()) return false;
    if (!target) return true;
    const el = e.el();
    return !el || el === target || !!(el.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  if (!need.length) return;
  // Download every chunk at once, but mount the sections one per frame, in page order: mounting them all in the same
  // task is one long freeze in the middle of the scroll; one at a time, the scroll keeps moving between them. The
  // first one waits a frame too, so the page starts moving the instant the link is pressed.
  need.forEach((e) => { e.prefetch?.().catch(() => {}); });
  const before = (a: SectionEntry, b: SectionEntry) => {
    const x = a.el(), y = b.el();
    return x && y ? (x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1) : 0;
  };
  for (const e of need.sort(before)) {
    await nextFrames(1);
    await e.ensure();
  }
  await nextFrames(2); // let React commit the last one and the browser lay it out
}

/**
 * A few seconds after load, quietly mount the sections nobody has scrolled to yet — one per idle slot, so it never
 * competes with the first paint or with input. This keeps browser find-in-page (Ctrl+F), keyboard navigation and
 * crawlers working across the whole page, and makes later jumps instant.
 */
export function mountRemainingWhenIdle(delayMs = 6000): () => void {
  let timer = 0, cancelled = false;
  const idle = (fn: () => void) => {
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(fn, { timeout: 2500 }); else window.setTimeout(fn, 250);
  };
  const prefetched = new Set<SectionEntry>();
  const next = () => {
    if (cancelled) return;
    const pending = Array.from(entries.values()).find((e) => !e.mounted() && e.idle !== false);
    if (pending) { pending.ensure().then(() => idle(next)); return; }
    // Then prepare the code of on-demand sections (not mounted), so mounting them later is quick.
    const heavy = Array.from(entries.values()).find((e) => !e.mounted() && e.idle === false && e.prefetch && !prefetched.has(e));
    if (heavy) { prefetched.add(heavy); heavy.prefetch!().catch(() => {}).then(() => idle(next)); }
  };
  timer = window.setTimeout(() => idle(next), delayMs);
  return () => { cancelled = true; window.clearTimeout(timer); };
}
