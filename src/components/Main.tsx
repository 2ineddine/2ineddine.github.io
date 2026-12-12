import React, { Suspense, lazy } from "react";
import { EmailIcon, GitHubIcon, LinkedInIcon } from "./icons";
import { EMAIL, GITHUB, LINKEDIN, PROJECTS, goTo } from "../data/site";
import { TOOL_COUNT } from "../data/skills";
import { CERT_COUNT } from "../data/certs";
import { LANG_COUNT } from "../data/languages";
import "../assets/styles/Hero.scss";

// The language-model demo (and its Web Worker) loads as separate files after the first paint.
const LMLab = lazy(() => import("./LMLab"));

type L2 = { en: string; fr: string };

/** The portfolio in four numbers, counted from the site's own data; each one jumps to its section. */
const COUNTS: { n: number; label: L2; section: string }[] = [
  { n: PROJECTS.length, label: { en: "projects", fr: "projets" }, section: "projects" },
  { n: CERT_COUNT, label: { en: "certifications", fr: "certifications" }, section: "certifications" },
  { n: TOOL_COUNT, label: { en: "tools & methods", fr: "outils & méthodes" }, section: "expertise" },
  { n: LANG_COUNT, label: { en: "programming languages", fr: "langages de programmation" }, section: "programming-languages" },
];

function Main({ language = "en" }: { language?: "en" | "fr" }) {
  const fr = language === "fr";
  const lang = fr ? "fr" : "en";

  const now: [string, string][] = fr
    ? [["Stagiaire ingénieur IA · Orange", "fév. 2026 –"], ["Master Ingénierie des systèmes intelligents · Sorbonne Université", "2024 – 2026"], ["Ouvert aux postes en CDI", "France"]]
    : [["AI Engineer Intern · Orange", "Feb 2026 –"], ["Master’s, Intelligent Systems Engineering · Sorbonne University", "2024 – 2026"], ["Open to full-time roles", "France"]];

  return (
    <div className="container" id="home">
      <section className="hero">
        <div className="hero-grid">
          <div className="hero-copy">
            <h1 className="hero-name">Zineddine<br /><em className="ttl-em">Bouhadjira</em></h1>
            <p className="hero-role">Data Scientist <span>·</span> {fr ? "Ingénieur IA" : "AI Engineer"}</p>
            <p className="hero-lead">
              {fr
                ? "Je travaille sur le risque de crédit, la tarification d’assurance, la vision par ordinateur, l’audio et les modèles de langage."
                : "I work on credit risk, insurance pricing, computer vision, audio and language models."}
            </p>

            <div className="hero-now">
              <div className="hero-now-head">
                <span className="hero-mono" aria-hidden="true">ZB</span>
                <span className="hero-now-title">{fr ? "En ce moment" : "Right now"}</span>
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

        <div className="hero-results" aria-label={fr ? "En chiffres" : "In numbers"}>
          {COUNTS.map((c) => (
            <button key={c.section} type="button" onClick={() => goTo(c.section)}>
              <b>{c.n}</b>
              <span>{c.label[lang]}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

export default Main;
