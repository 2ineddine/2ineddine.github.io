/**
 * Smooth wheel scrolling: the page glides to a stop instead of moving in notches.
 *
 * Only for mouse wheels and trackpads on devices with a fine pointer. Touch screens keep their native
 * scrolling, and so do keyboards and scrollbars. Off with "reduce motion". Things that need the wheel
 * keep it: Ctrl+wheel zoom, horizontal scrolling, and any inner element that can scroll itself.
 * Programmatic jumps (menu links) stop the glide via the "nav-jump" event from data/site.ts.
 */
const TAU = 95;   // ms: how quickly the page catches up with the wheel (higher = floatier)

export function initSmoothWheel(): () => void {
  if (typeof window === "undefined") return () => {};
  const fine = window.matchMedia?.("(pointer: fine)").matches;
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (!fine || reduce) return () => {};

  const html = document.documentElement;
  let target = window.scrollY;
  let current = window.scrollY;
  let running = false;
  let last = 0;
  let frame = 0;
  let expected = 0;   // where the page should be after our last move

  const maxScroll = () => html.scrollHeight - window.innerHeight;
  const set = (y: number) => {
    const prev = html.style.scrollBehavior;
    html.style.scrollBehavior = "auto";
    window.scrollTo(0, y);
    html.style.scrollBehavior = prev;
  };
  const stop = () => { running = false; cancelAnimationFrame(frame); };

  const step = (now: number) => {
    if (!running) return;
    // Someone else moved the page (scrollbar drag, keyboard, find-in-page): let them have it.
    if (Math.abs(window.scrollY - expected) > 3) { stop(); return; }
    // rAF's timestamp can be slightly earlier than the wheel event's: never let the step go negative.
    const dt = Math.max(0, Math.min(64, now - last));
    last = now;
    current += (target - current) * (1 - Math.exp(-dt / TAU));
    if (Math.abs(target - current) < 0.5) current = target;
    set(current);
    expected = window.scrollY;
    if (current === target) { stop(); return; }
    frame = requestAnimationFrame(step);
  };

  const scrollsItself = (el: Element | null, dy: number): boolean => {
    for (let n = el; n && n !== document.body && n !== html; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (!/(auto|scroll|overlay)/.test(s.overflowY) || n.scrollHeight <= n.clientHeight + 1) continue;
      if ((dy < 0 && n.scrollTop > 0) || (dy > 0 && n.scrollTop + n.clientHeight < n.scrollHeight - 1)) return true;
    }
    return false;
  };

  const onWheel = (e: WheelEvent) => {
    if (e.defaultPrevented || e.ctrlKey || html.classList.contains("nav-locked")) return;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;   // horizontal: carousels, trackpad swipes
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * window.innerHeight : e.deltaY;
    if (scrollsItself(e.target as Element, dy)) return;
    e.preventDefault();
    if (!running) { target = current = expected = window.scrollY; last = performance.now(); }
    target = Math.max(0, Math.min(maxScroll(), target + dy));
    if (!running) { running = true; frame = requestAnimationFrame(step); }
  };

  const onJump = (e: Event) => { if ((e as CustomEvent<{ active: boolean }>).detail?.active) stop(); };

  window.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("nav-jump", onJump);
  return () => {
    stop();
    window.removeEventListener("wheel", onWheel);
    window.removeEventListener("nav-jump", onJump);
  };
}
