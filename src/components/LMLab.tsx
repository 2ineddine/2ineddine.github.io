/**
 * Hero demo: a small language model trained in the visitor's browser (a Web Worker, src/lib/lm.worker.ts) on my profile
 * and public-domain research abstracts, writing one sentence after another on its own. Read-only: the panel shows the
 * sentence being written, the model's four most likely next words with their probabilities, and the training figures.
 * So that something is written from the very first second, a sentence recorded from the trained model plays at once
 * (src/data/intro.ts) while the live model loads; the live model then takes over with new sentence starts.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import type { FromWorker, GenStep, Guess, Stats, ToWorker } from "../lib/lm.worker";
import type { Doc } from "../lib/minilm";
import { corpusDocs } from "../data/corpus";
import { INTRO } from "../data/intro";

type Lang = "en" | "fr";

// sentence starts for the self-running demo, mixing my profile and phrases the research papers use
const STARTS: Record<Lang, string[]> = {
  en: ["I build models", "Stock returns", "Large language models", "Planet formation",
    "Since February", "The risk", "In this paper", "We find that"],
  fr: ["Je construis des modèles", "L'intelligence artificielle", "Le changement climatique", "Cette étude",
    "Depuis février", "Les réseaux neuronaux", "Cet article", "Nous proposons"],
};
const GEN_TOKENS = 20;
const STEP_MS = 300;     // average pause per word piece: long enough to watch the guesses race
const PAUSE_MS = 3200;   // pause on a finished sentence before the next one
const TEMP = 0.6;

const TXT = {
  en: {
    title: "Next-word model",
    sub: "trained in this browser",
    readingMsg: (n: number) => (n ? `Tokenizing my profile and ${n} research abstracts…` : "Tokenizing my profile…"),
    learningMsg: (p: number) => `Training… ${p}%`,
    considers: "Next-word probabilities",
  },
  fr: {
    title: "Modèle de mot suivant",
    sub: "entraîné dans ce navigateur",
    readingMsg: (n: number) => (n ? `Tokenisation de mon profil et de ${n} résumés de recherche…` : "Tokenisation de mon profil…"),
    learningMsg: (p: number) => `Entraînement… ${p} %`,
    considers: "Probabilités du mot suivant",
  },
};

/** the text it reads: my profile (ships with the demo) + research abstracts (a small separate file) */
async function loadDocs(lang: Lang): Promise<{ docs: Doc[]; papers: number }> {
  const profile = corpusDocs(lang);
  try {
    const m = await import(`../data/corpora/research-${lang}.json`);
    const papers = ((m.default || m) as { docs: Doc[] }).docs;
    return { docs: [...profile, ...papers], papers: papers.length };
  } catch {
    return { docs: profile, papers: 0 };     // offline or blocked: my profile alone still works
  }
}
const show = (t: string) => t.replace(/\n/g, "↵");
// the unfinished word at the end of a text: a guess that glues onto it is shown completing it ("Vi" + "o")
const wordTail = (text: string) => (text.match(/[A-Za-z0-9À-ÖØ-öø-ÿŒœ’'-]+$/) || [""])[0];
const glues = (token: string) => /^[A-Za-z0-9À-ÖØ-öø-ÿŒœ’'-]/.test(token);
const pct = (x: number) => Math.round(x * 100);
const reducedMotion = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export default function LMLab({ language = "en" }: { language?: Lang }) {
  const L = TXT[language];
  const worker = useRef<Worker | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const genId = useRef(0);
  const epoch = useRef(0);
  const timer = useRef(0);
  const demoIdx = useRef(-1);
  const intro = useRef(false);            // the recorded first sentence is playing
  const ctxRef = useRef("");              // the text the idle guesses continue (for a worker that starts later)
  const onGen = useRef<(id: number, steps: GenStep[]) => void>(() => {});

  const [workerReady, setWorkerReady] = useState(0);
  const [nPapers, setNPapers] = useState(0);
  const [stats, setStats] = useState<Stats | null>(null);
  const [pageVisible, setPageVisible] = useState(true);
  const [base, setBase] = useState("");          // the sentence start (visitor's or demo's)
  const [gen, setGen] = useState("");            // what the AI wrote after it
  const [live, setLive] = useState<{ options: Guess[]; picked: string; tail: string } | null>(null);
  const [ctxText, setCtxText] = useState("");   // the text the idle guesses continue
  const [generating, setGenerating] = useState(false);
  const [unsupported, setUnsupported] = useState(false);

  const post = useCallback((m: ToWorker) => worker.current?.postMessage(m), []);

  /* ---- worker: created once the page has loaded and the browser is idle (keeps the first paint fast) ---- */
  useEffect(() => {
    if (typeof Worker === "undefined") { setUnsupported(true); return; }
    let cancelled = false;
    const start = () => {
      if (cancelled || worker.current) return;
      try {
        const w = new Worker(new URL("../lib/lm.worker.ts", import.meta.url));
        worker.current = w;
        w.onmessage = (e: MessageEvent<FromWorker>) => {
          const m = e.data;
          if (m.type === "stats") { if (m.stats.epoch === epoch.current) setStats(m.stats); }
          else onGen.current(m.id, m.steps);
        };
        w.onerror = () => setUnsupported(true);
        setWorkerReady((n) => n + 1);
      } catch { setUnsupported(true); }
    };
    const idle = (window as any).requestIdleCallback as ((cb: () => void, o?: { timeout: number }) => number) | undefined;
    const later = () => { if (idle) idle(start, { timeout: 1200 }); else window.setTimeout(start, 200); };
    if (document.readyState === "complete") later(); else window.addEventListener("load", later, { once: true });
    return () => {
      cancelled = true;
      window.removeEventListener("load", later);
      window.clearTimeout(timer.current);
      worker.current?.terminate(); worker.current = null;
    };
  }, []);

  // (re)start on language change: new text, new tokenizer, new model
  useEffect(() => {
    if (!workerReady) return;
    const my = ++epoch.current;
    setStats(null);
    if (!intro.current) {                            // the recorded first sentence keeps playing meanwhile
      window.clearTimeout(timer.current);
      genId.current++;
      setBase(""); setGen(""); setCtxText(""); ctxRef.current = ""; setLive(null); setGenerating(false);
      demoIdx.current = -1;
    }
    loadDocs(language).then(({ docs, papers }) => {
      if (my !== epoch.current) return;              // the language changed meanwhile
      setNPapers(papers);
      post({ type: "init", epoch: my, docs, prompt: ctxRef.current, sample: "" });
      post({ type: "temp", temp: TEMP });
      post({ type: "page", visible: !document.hidden });
    });
  }, [language, workerReady, post]);

  // learning pauses with the browser tab; being on screen only changes how often the panel redraws
  useEffect(() => {
    const el = wrap.current;
    const onVis = () => { setPageVisible(!document.hidden); post({ type: "page", visible: !document.hidden }); };
    document.addEventListener("visibilitychange", onVis);
    const io = el ? new IntersectionObserver(([e]) => { post({ type: "view", inView: e.isIntersecting }); }) : null;
    if (el && io) io.observe(el);
    return () => { document.removeEventListener("visibilitychange", onVis); io?.disconnect(); };
  }, [post, workerReady]);

  /* ---- writing: the worker returns every step at once; the page plays them back word by word ---- */
  const play = useCallback((id: number, start: string, steps: GenStep[], after?: () => void) => {
    const done = (text: string) => {
      setGen(text); setLive(null); setGenerating(false);
      setCtxText(start + text); ctxRef.current = start + text; post({ type: "prompt", text: start + text });
      after?.();
    };
    if (!steps.length || reducedMotion()) { done(steps.map((x) => x.t).join("")); return; }
    let i = 0, text = "";
    // a slightly uneven pace reads as "thinking": closer races take a little longer
    const next = () => {
      if (id !== genId.current) return;     // superseded by a newer request or a change of text
      if (i >= steps.length) { done(text); return; }
      const st = steps[i++];
      const tail = wordTail(start + text);
      text += st.t;
      setGen(text);
      setLive({ options: st.options, picked: st.t, tail });
      const lead = st.options.length > 1 ? st.options[0].p - st.options[1].p : 1;
      timer.current = window.setTimeout(next, STEP_MS * (0.8 + 0.6 * (1 - lead)) + Math.random() * 60);
    };
    next();
  }, [post]);

  const write = useCallback((start: string) => {
    if (!worker.current || !start.trim()) return;
    window.clearTimeout(timer.current);
    intro.current = false;
    const id = ++genId.current;
    setGenerating(true); setLive(null);
    onGen.current = (rid, steps) => { if (rid === genId.current) play(rid, start, steps); };
    post({ type: "generate", text: start, n: GEN_TOKENS, temp: TEMP, seed: Math.floor(Math.random() * 1e9), id });
  }, [post, play]);

  // the first sentence plays the moment the panel appears (recorded from the trained model), before the live
  // model has loaded; the live demo then continues with the next sentence starts
  useEffect(() => {
    const { start, steps } = INTRO[language];
    window.clearTimeout(timer.current);
    const id = ++genId.current;
    intro.current = true;
    setBase(start); setGen(""); setLive(null); setGenerating(true);
    play(id, start, steps, () => { intro.current = false; demoIdx.current = 0; });
    return () => { intro.current = false; };
  }, [language, play]);

  const begin = useCallback((start: string) => { setBase(start); setGen(""); write(start); }, [write]);
  const ready = !!stats?.ready;
  const starts = STARTS[language];

  // self-running for as long as the page is open: one sentence start after another, wherever the visitor has scrolled
  // (it only waits while the browser tab itself is hidden, which nobody can see)
  useEffect(() => {
    if (!ready || !pageVisible || generating) return;
    const t = window.setTimeout(() => {
      demoIdx.current = (demoIdx.current + 1) % starts.length;
      begin(starts[demoIdx.current]);
    }, demoIdx.current < 0 ? 400 : PAUSE_MS);
    return () => window.clearTimeout(t);
  }, [ready, pageVisible, generating, starts, begin]);

  if (unsupported) return null;

  /* ---- render ---- */
  const s = stats;
  const guesses = live?.options || (ready && !generating ? s?.next || [] : []);
  const tail = live ? live.tail : wordTail(ctxText);

  return (
    <div className="lab lm" ref={wrap} aria-label={`${L.title}, ${L.sub}`}>
      <div className="lm-body">
        <div className={`lm-out${ready || base ? "" : " waiting"}`} aria-live="polite">
          {base ? (
            <p className="lm-text"><span className="lm-you">{base}</span><span className="lm-ai">{gen}</span>{generating && <span className="lm-caret" />}</p>
          ) : (
            <p className="lm-msg">{!s || s.phase === "read" ? L.readingMsg(nPapers) : L.learningMsg(pct(s.progress))}</p>
          )}
        </div>

        <div className="lm-guess">
          <span className="lm-k">{L.considers}</span>
          <ol>
            {[0, 1, 2, 3].map((i) => {
              const g = guesses[i];
              const hit = !!(live && g && g.t === live.picked);
              return (
                <li key={i} className={`${hit ? "hit" : ""}${g ? "" : " empty"}`}>
                  <span className="lm-word">{g && tail && glues(g.t) && <i>{tail}</i>}{g ? show(g.t).trim() || "␣" : ""}</span>
                  <span className="lm-bar"><i style={{ transform: `translateX(${g ? Math.min(100, g.p * 100) - 100 : -100}%)` }} /></span>
                  <span className="lm-p">{g ? `${pct(g.p)}%` : ""}</span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>

    </div>
  );
}
