/**
 * "Is the page scrolling right now?" for decorative animations that should rest while the visitor moves
 * (the skill graphs): every frame of a scroll then goes to the scroll itself. One passive listener for the
 * whole site; subscribers are told when the scroll has stopped (QUIET ms without movement).
 */
const QUIET = 150;
let scrolling = false;
let timer = 0;
let ready = false;
const onStop = new Set<() => void>();

function init() {
  if (ready || typeof window === "undefined") return;
  ready = true;
  window.addEventListener("scroll", () => {
    scrolling = true;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => { scrolling = false; onStop.forEach((fn) => fn()); }, QUIET);
  }, { passive: true });
}

export function isScrolling(): boolean {
  init();
  return scrolling;
}

/** Call fn each time a scroll comes to rest. Returns an unsubscribe function. */
export function onScrollStop(fn: () => void): () => void {
  init();
  onStop.add(fn);
  return () => { onStop.delete(fn); };
}
