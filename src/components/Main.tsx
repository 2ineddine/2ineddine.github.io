import React, { Suspense, lazy } from "react";
import { EmailIcon, GitHubIcon, LinkedInIcon } from "./icons";
import { EMAIL, GITHUB, LINKEDIN, goTo } from "../data/site";
import { mountUpTo } from "../lazy/registry";
import "../assets/styles/Hero.scss";

// The language-model demo (and its Web Worker) loads as separate files after the first paint.
const LMLab = lazy(() => import("./LMLab"));

const PUB = process.env.PUBLIC_URL || "";
const AVATAR = `${PUB}/img/me-480.2db1cb10.webp`;

type L2 = { en: string; fr: string };

/** Headline results, each verified against the project's repository; a click opens the project card. */
const RESULTS: { value: L2; label: L2; project: string }[] = [
  { value: { en: "0.796", fr: "0,796" }, label: { en: "AUC · credit scoring", fr: "AUC · scoring crédit" }, project: "credit-scoring" },
  { value: { en: "0.359", fr: "0,359" }, label: { en: "Gini · motor pricing", fr: "Gini · tarification auto" }, project: "motor-insurance" },
  { value: { en: "3.86", fr: "3,86" }, label: { en: "MOS · Matcha-TTS", fr: "MOS · Matcha-TTS" }, project: "matcha" },
  { value: { en: "678k", fr: "678 k" }, label: { en: "policies modelled", fr: "contrats modélisés" }, project: "motor-insurance" },
];

async function openProject(id: string) {
  await mountUpTo("projects");   // the projects section is lazy: mount it, then let it open and scroll to the card
  window.dispatchEvent(new CustomEvent("project-focus", { detail: { id } }));
}

function Main({ language = "en" }: { language?: "en" | "fr" }) {
  const fr = language === "fr";
  const lang = fr ? "fr" : "en";

  const tags = fr
    ? ["modélisation statistique", "machine learning", "deep learning", "vision par ordinateur", "audio", "LLM & RAG", "MLOps"]
    : ["statistical modelling", "machine learning", "deep learning", "computer vision", "audio", "LLMs & RAG", "MLOps"];

  const now: [string, string][] = fr
    ? [["Stagiaire ingénieur IA · Orange", "fév. 2026 –"], ["Master Ingénierie des systèmes intelligents · Sorbonne Université", "2024 – 2026"], ["Ouvert aux postes en CDI", "France"]]
    : [["AI Engineer Intern · Orange", "Feb 2026 –"], ["Master’s, Intelligent Systems Engineering · Sorbonne University", "2024 – 2026"], ["Open to full-time roles", "France"]];

  return (
    <div className="container" id="home">
      <section className="hero">
        <div className="hero-grid">
          <div className="hero-copy">
            <p className="hero-kicker"><span className="cell">In [1]:</span> whoami</p>
            <h1 className="hero-name">Zineddine<br />Bouhadjira</h1>
            <p className="hero-role">Data Scientist <span>·</span> {fr ? "Ingénieur IA" : "AI Engineer"}</p>
            <p className="hero-lead">
              {fr
                ? "Je construis des modèles qui apprennent des données et savent s’expliquer : risque de crédit et tarification d’assurance, vision par ordinateur, audio et LLM, de la référence statistique jusqu’à la production."
                : "I build models that learn from data and can explain themselves: credit risk and insurance pricing, computer vision, audio and LLMs, taken from the statistical baseline to production."}
            </p>
            <ul className="hero-tags">{tags.map((t) => <li key={t}>{t}</li>)}</ul>

            <div className="hero-now">
              <div className="hero-now-head">
                <img src={AVATAR} width={40} height={40} alt="" decoding="async" />
                <span className="cell">Out[1]:</span>
                <span className="hero-now-title">{fr ? "statut" : "status"}</span>
                <span className="hero-open"><i />{fr ? "disponible" : "available"}</span>
              </div>
              <ul>
                {now.map(([what, when]) => <li key={what}><span>{what}</span><time>{when}</time></li>)}
              </ul>
            </div>

            <div className="hero-cta">
              <button className="hero-btn primary" onClick={() => goTo("projects")}>{fr ? "Voir les projets" : "See the projects"} →</button>
              <button className="hero-btn" onClick={() => goTo("contact")}>{fr ? "Me contacter" : "Get in touch"}</button>
              <div className="hero-social">
                <a href={GITHUB} target="_blank" rel="noreferrer" aria-label="GitHub"><GitHubIcon /></a>
                <a href={LINKEDIN} target="_blank" rel="noreferrer" aria-label="LinkedIn"><LinkedInIcon /></a>
                <a href={`mailto:${EMAIL}`} aria-label="Email"><EmailIcon /></a>
              </div>
            </div>
          </div>

          <Suspense fallback={<div className="lab lm lm-skeleton" aria-hidden="true" />}>
            <LMLab language={language} />
          </Suspense>
        </div>

        <div className="hero-results" aria-label={fr ? "Résultats clés" : "Key results"}>
          <span className="hero-results-k">{fr ? "résultats" : "results"}</span>
          {RESULTS.map((r) => (
            <button key={r.label.en} type="button" onClick={() => openProject(r.project)}>
              <b>{r.value[lang]}</b>
              <span>{r.label[lang]}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

export default Main;
