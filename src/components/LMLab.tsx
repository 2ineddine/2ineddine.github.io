/**
 * Hero demo, written for non-technical visitors: a tiny AI reads my profile and a mix of real research abstracts
 * (finance, AI, space), learns to guess the next word, then writes.
 * Everything runs in a Web Worker (src/lib/lm.worker.ts), started once the page has loaded; the research text is a
 * separate small file fetched at that point, so the page itself stays fast.
 * Two views, both running by themselves until the visitor takes over: "complete a sentence" and "how it reads text".
 * So that something is written from the very first second, a sentence recorded from the trained model plays at once
 * (src/data/intro.ts) while the live model loads; the live model then takes over with new sentence starts.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import type { FromWorker, GenStep, Guess, Piece, Stats, ToWorker } from "../lib/lm.worker";
import type { Doc } from "../lib/minilm";
import { corpusDocs } from "../data/corpus";
import { INTRO } from "../data/intro";
import { trackEvent } from "../lib/tracking";

type Lang = "en" | "fr";
type Tab = "write" | "read";

// sentence starts for the self-running demo, mixing my profile and phrases the research papers use
const STARTS: Record<Lang, string[]> = {
  en: ["I build models", "Stock returns", "Large language models", "Planet formation",
    "Since February", "The risk", "In this paper", "We find that"],
  fr: ["Je construis des modèles", "L'intelligence artificielle", "Le changement climatique", "Cette étude",
    "Depuis février", "Les réseaux neuronaux", "Cet article", "Nous proposons"],
};
const PROFILE_SAMPLE: Record<Lang, string> = {
  en: "Motor pricing on 678k French policies with GLMs and LightGBM.",
  fr: "Tarification automobile sur 678 000 contrats avec des GLM et LightGBM.",
};
// decorative only, and hidden on phones (.emo)
const TAB_ICON: Record<Tab, string> = { write: "✍", read: "🧩" };
const GEN_TOKENS = 20;
const STEP_MS = 300;     // average pause per word piece: long enough to watch the guesses race
const IDLE_MS = 10000;   // the self-running demos resume this long after the visitor's last action

const TXT = {
  en: {
    title: "A tiny AI, learning live",
    steps: ["Reads", "Learns", "Writes"],
    status: { read: "reading", learn: "learning", ready: "ready", paused: "paused" },
    tabs: { write: "Complete a sentence", read: "How it reads text" } as Record<Tab, string>,
    own: "Type the start of a sentence…",
    go: "Write",
    readingMsg: (n: number) => (n ? `Reading my profile and ${n} research papers (finance, AI, space)…` : "Reading my profile…"),
    learningMsg: (p: number) => `Learning to guess the next word… ${p}%`,
    considers: "Its guesses for the next word",
    picked: "picked",
    creativity: "Creativity",
    careful: "careful",
    creative: "creative",
    readIntro: "An AI reads text in small chunks, and each chunk becomes a number. Type anything:",
    summary: (c: number, t: number) => `${c} characters → ${t} tokens`,
  },
  fr: {
    title: "Une mini-IA qui apprend en direct",
    steps: ["Lit", "Apprend", "Écrit"],
    status: { read: "lecture", learn: "apprentissage", ready: "prête", paused: "en pause" },
    tabs: { write: "Compléter une phrase", read: "Comment elle lit" } as Record<Tab, string>,
    own: "Tapez un début de phrase…",
    go: "Écrire",
    readingMsg: (n: number) => (n ? `Lecture de mon profil et de ${n} articles de recherche (finance, IA, Terre & espace)…` : "Lecture de mon profil…"),
    learningMsg: (p: number) => `Apprend à deviner le mot suivant… ${p} %`,
    considers: "Ses idées pour le mot suivant",
    picked: "choisi",
    creativity: "Créativité",
    careful: "prudente",
    creative: "créative",
    readIntro: "Une IA lit le texte par petits morceaux, et chaque morceau devient un nombre. Tapez ce que vous voulez :",
    summary: (c: number, t: number) => `${c} caractères → ${t} tokens`,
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
/** sentences for the self-typing tokenizer view, taken from the text the AI reads (profile and papers mixed) */
function samplesOf(docs: Doc[], lang: Lang): string[] {
  const out = [PROFILE_SAMPLE[lang]];
  for (const d of docs) {
    if (!d.url) continue;
    const s = (d.text.match(/[^.!?]+[.!?]/) || [""])[0].trim();
    if (s.length >= 35 && s.length <= 110) out.push(s);
    if (out.length >= 7) break;
  }
  return out;
}

const show = (t: string) => t.replace(/\n/g, "↵");
// the unfinished word at the end of a text: a guess that glues onto it is shown completing it ("Vi" + "o")
const wordTail = (text: string) => (text.match(/[A-Za-z0-9À-ÖØ-öø-ÿŒœ’'-]+$/) || [""])[0];
const glues = (token: string) => /^[A-Za-z0-9À-ÖØ-öø-ÿŒœ’'-]/.test(token);
const pct = (x: number) => Math.round(x * 100);
const reducedMotion = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

function Chip({ p, i }: { p: Piece; i: number }) {
  const lead = p.t.startsWith(" ");
  return (
    <span className={`lm-tok c${i % 4}${p.id === 1 ? " unk" : ""}`} title={`token #${p.id}`}>
      <span>{lead && <i>·</i>}{show(lead ? p.t.slice(1) : p.t) || " "}</span>
      <small>{p.id}</small>
    </span>
  );
}

export default function LMLab({ language = "en" }: { language?: Lang }) {
  const L = TXT[language];
  const worker = useRef<Worker | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const lastTouch = useRef(0);            // time of the visitor's last action (0 = never)
  const ownInput = useRef<HTMLInputElement>(null);
  const sampleBox = useRef<HTMLTextAreaElement>(null);
  const genId = useRef(0);
  const epoch = useRef(0);
  const timer = useRef(0);
  const regen = useRef(0);
  const demoIdx = useRef(-1);
  const intro = useRef(false);            // the recorded first sentence is playing
  const ctxRef = useRef("");              // the text the idle guesses continue (for a worker that starts later)
  const typeIdx = useRef(0);
  const tempRef = useRef(0.6);
  const rewrite = useRef<() => void>(() => {});
  const onGen = useRef<(id: number, steps: GenStep[]) => void>(() => {});

  const [workerReady, setWorkerReady] = useState(0);
  const [nPapers, setNPapers] = useState(0);
  const [tab, setTab] = useState<Tab>("write");
  const [seen, setSeen] = useState<Tab[]>(["write"]);   // a view not opened yet carries an inviting dot
  const [idleCheck, setIdleCheck] = useState(0);
  const [stats, setStats] = useState<Stats | null>(null);
  const [inView, setInView] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);
  const [base, setBase] = useState("");          // the sentence start (visitor's or demo's)
  const [gen, setGen] = useState("");            // what the AI wrote after it
  const [live, setLive] = useState<{ options: Guess[]; picked: string; tail: string } | null>(null);
  const [ctxText, setCtxText] = useState("");   // the text the idle guesses continue
  const [generating, setGenerating] = useState(false);
  const [custom, setCustom] = useState("");
  const [temp, setTemp] = useState(0.6);
  const [samples, setSamples] = useState<string[]>([]);
  const [sample, setSample] = useState("");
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
      window.clearTimeout(regen.current);
      worker.current?.terminate(); worker.current = null;
    };
  }, []);

  // (re)start on language change: new text, new tokenizer, new model
  useEffect(() => {
    if (!workerReady) return;
    const my = ++epoch.current;
    setStats(null); setCustom(""); setSample("");
    typeIdx.current = 0;
    if (!intro.current) {                            // the recorded first sentence keeps playing meanwhile
      window.clearTimeout(timer.current);
      genId.current++;
      setBase(""); setGen(""); setCtxText(""); ctxRef.current = ""; setLive(null); setGenerating(false);
      demoIdx.current = -1;
    }
    loadDocs(language).then(({ docs, papers }) => {
      if (my !== epoch.current) return;              // the language changed meanwhile
      setNPapers(papers);
      setSamples(samplesOf(docs, language));
      post({ type: "init", epoch: my, docs, prompt: ctxRef.current, sample: "" });
      post({ type: "temp", temp: tempRef.current });
      post({ type: "page", visible: !document.hidden });
    });
  }, [language, workerReady, post]);

  // learning pauses with the browser tab; being on screen only changes how often the panel redraws
  useEffect(() => {
    const el = wrap.current;
    const onVis = () => { setPageVisible(!document.hidden); post({ type: "page", visible: !document.hidden }); };
    document.addEventListener("visibilitychange", onVis);
    const io = el ? new IntersectionObserver(([e]) => { setInView(e.isIntersecting); post({ type: "view", inView: e.isIntersecting }); }) : null;
    if (el && io) io.observe(el);
    return () => { document.removeEventListener("visibilitychange", onVis); io?.disconnect(); };
  }, [post, workerReady]);

  /* ---- writing: the worker returns every step at once; the page plays them back word by word ---- */
  const play = useCallback((id: number, start: string, steps: GenStep[], mine: boolean, after?: () => void) => {
    const done = (text: string) => {
      if (mine) lastTouch.current = Date.now();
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
    // the visitor's own sentence (they acted just now): the idle pause counts from when it is finished
    const mine = lastTouch.current > 0 && Date.now() - lastTouch.current < IDLE_MS;
    setGenerating(true); setLive(null);
    onGen.current = (rid, steps) => { if (rid === genId.current) play(rid, start, steps, mine); };
    post({ type: "generate", text: start, n: GEN_TOKENS, temp: tempRef.current, seed: Math.floor(Math.random() * 1e9), id });
  }, [post, play]);

  // the first sentence plays the moment the panel appears (recorded from the trained model), before the live
  // model has loaded; the live demo then continues with the next sentence starts
  useEffect(() => {
    const { start, steps } = INTRO[language];
    window.clearTimeout(timer.current);
    const id = ++genId.current;
    intro.current = true;
    setBase(start); setGen(""); setLive(null); setGenerating(true);
    play(id, start, steps, false, () => { intro.current = false; demoIdx.current = 0; });
    return () => { intro.current = false; };
  }, [language, play]);

  const begin = useCallback((start: string) => { setBase(start); setGen(""); write(start); }, [write]);
  const ready = !!stats?.ready;
  const hasModel = !!stats;
  const starts = STARTS[language];
  rewrite.current = () => { if (ready && tab === "write") begin(base || starts[0]); };

  // self-running demo, for as long as the visitor is on the page: one sentence start after another.
  // It pauses while the visitor uses the demo and resumes once they have been idle for IDLE_MS
  // (never while they are typing in the box).
  useEffect(() => {
    if (!ready || !inView || !pageVisible || generating || tab !== "write") return;
    const idleIn = lastTouch.current ? lastTouch.current + IDLE_MS - Date.now() : 0;
    const t = window.setTimeout(() => {
      const busy = Date.now() - lastTouch.current < IDLE_MS || document.activeElement === ownInput.current;
      if (busy) { setIdleCheck((n) => n + 1); return; }   // look again later
      demoIdx.current = (demoIdx.current + 1) % starts.length;
      begin(starts[demoIdx.current]);
    }, demoIdx.current < 0 ? 400 : Math.max(3200, idleIn));
    return () => window.clearTimeout(t);
  }, [ready, inView, pageVisible, generating, tab, starts, begin, idleCheck]);

  // self-typing tokenizer view: sentences from the text type themselves and are cut into tokens live;
  // the visitor's own typing pauses it (resumes after IDLE_MS, never while the box has the focus)
  useEffect(() => {
    if (tab !== "read" || !inView || !pageVisible || !samples.length || !hasModel) return;
    const target = samples[typeIdx.current % samples.length];
    const busy = Date.now() - lastTouch.current < IDLE_MS || document.activeElement === sampleBox.current;
    let delay = 1000, next: string | null = null;
    if (busy) next = null;
    else if (reducedMotion()) { next = sample === target ? samples[(typeIdx.current + 1) % samples.length] : target; delay = sample === target ? 4000 : 0; }
    else if (sample.length < target.length && target.startsWith(sample)) { next = target.slice(0, sample.length + 1); delay = /[ ,.]/.test(target[sample.length]) ? 90 : 40; }
    else if (sample === target) { next = ""; delay = 2600; }
    else { next = ""; delay = 500; }
    const t = window.setTimeout(() => {
      if (next === null) { setIdleCheck((n) => n + 1); return; }
      if (sample === target) typeIdx.current++;
      setSample(next); post({ type: "sample", text: next });
    }, delay);
    return () => window.clearTimeout(t);
  }, [tab, inView, pageVisible, samples, sample, hasModel, idleCheck, post]);

  const takeOver = () => { lastTouch.current = Date.now(); };
  const submitCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const text = custom.trim();
    if (!text || !ready) return;
    takeOver(); trackEvent("lab-ask", text.slice(0, 80)); trackEvent("lab-generate");
    begin(text);
  };
  const typeCustom = (v: string) => { takeOver(); setCustom(v); if (!generating) { setCtxText(v); post({ type: "prompt", text: v }); } };
  // opening a view asks to see it run: it starts at once
  const pickTab = (t: Tab) => { lastTouch.current = 0; setTab(t); setSeen((v) => (v.includes(t) ? v : [...v, t])); trackEvent("lab-tab", t); };
  // creativity: the guesses reshape at once, and the sentence is rewritten when the slider stops
  const changeTemp = (v: number) => {
    takeOver(); setTemp(v); tempRef.current = v;
    post({ type: "temp", temp: v });
    window.clearTimeout(regen.current);
    regen.current = window.setTimeout(() => rewrite.current(), 350);
  };

  if (unsupported) return null;

  /* ---- render ---- */
  const s = stats;
  const phase = s ? s.phase : "read";
  const learned = phase === "done";
  // each stage on its own: it reads, then learns while it already writes (the first sentence plays from the start)
  const stepState = [phase === "read" ? "now" : "done", learned ? "done" : phase === "learn" ? "now" : "", ready || base ? "now" : ""];
  const statusText = !pageVisible && s ? L.status.paused : learned ? L.status.ready : phase === "read" ? L.status.read : `${L.status.learn} ${pct(s!.progress)}%`;
  const guesses = live?.options || (ready && !generating ? s?.next || [] : []);
  const tail = live ? live.tail : wordTail(ctxText);

  return (
    <div className="lab lm" ref={wrap}>
      <div className="lab-head">
        <span className="lab-file lm-title">{L.title}</span>
        <span className={`lab-status${!learned && pageVisible ? " on" : ""}${learned ? " ok" : ""}`}><i />{statusText}</span>
      </div>


      {/* the three stages a visitor watches: read -> learn -> write */}
      <div className="lm-stage">
        <ol className="lm-steps" aria-label={L.title}>
          {L.steps.map((label, i) => (
            <li key={label} className={stepState[i]}>
              <b>{stepState[i] === "done" ? "✓" : i + 1}</b><span>{label}</span>
            </li>
          ))}
        </ol>
        <span className="lm-progress" aria-hidden="true"><i style={{ width: `${pct(s?.progress || 0)}%` }} /></span>
      </div>

      <div className="lm-tabs" role="tablist">
        {(["write", "read"] as Tab[]).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={t === tab}
            className={`${t === tab ? "on" : ""}${seen.includes(t) ? "" : " fresh"}`} onClick={() => pickTab(t)}><span className="emo" aria-hidden="true">{TAB_ICON[t]} </span>{L.tabs[t]}</button>
        ))}
      </div>

      <div className="lm-body" role="tabpanel">
        {tab === "write" ? (
          <div className="lm-write">
            <form className="lm-own" onSubmit={submitCustom}>
              <input ref={ownInput} value={custom} maxLength={120} placeholder={L.own} aria-label={L.own} spellCheck={false}
                disabled={!ready} onChange={(e) => typeCustom(e.target.value)} />
              <button type="submit" className="lm-btn" disabled={!ready || !custom.trim()}><span className="emo" aria-hidden="true">▶ </span>{L.go}</button>
            </form>

            <div className={`lm-out${ready || base ? "" : " waiting"}`} aria-live="polite">
              {base ? (
                <p className="lm-text"><span className="lm-you">{base}</span><span className="lm-ai">{gen}</span>{generating && <span className="lm-caret" />}</p>
              ) : !ready ? (
                <p className="lm-msg">{!s || s.phase === "read" ? L.readingMsg(nPapers) : L.learningMsg(pct(s.progress))}</p>
              ) : null}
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
                      <span className="lm-bar"><i style={{ width: g ? `${Math.min(100, g.p * 100)}%` : 0 }} /></span>
                      <span className="lm-p">{g ? `${pct(g.p)}%` : ""}{hit && <em> ✓<span className="lm-picked-w"> {L.picked}</span></em>}</span>
                    </li>
                  );
                })}
              </ol>
            </div>

            <div className="lm-controls">
              <label className="lm-temp">
                <span>{L.creativity}</span>
                <small>{L.careful}</small>
                <input type="range" min={0.2} max={1.4} step={0.1} value={temp} onChange={(e) => changeTemp(Number(e.target.value))} />
                <small>{L.creative}</small>
              </label>
            </div>
          </div>
        ) : (
          <div className="lm-read">
            <p className="lm-intro">{L.readIntro}</p>
            <textarea ref={sampleBox} className="lm-input" rows={2} value={sample} maxLength={300} spellCheck={false} aria-label="text"
              onFocus={takeOver}
              onChange={(e) => { takeOver(); setSample(e.target.value); post({ type: "sample", text: e.target.value }); }} />
            <div className="lm-chips">{(s?.sample || []).map((p, i) => <Chip key={i} p={p} i={i} />)}</div>
            <p className="lm-sum">{L.summary(sample.length, s?.sample.length || 0)}</p>
          </div>
        )}
      </div>
    </div>
  );
}
