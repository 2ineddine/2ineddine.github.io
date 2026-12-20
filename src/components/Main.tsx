import React, { Suspense, lazy } from "react";
import { EMAIL, GITHUB, LINKEDIN, PROJECTS, goTo } from "../data/site";
import { TOOL_COUNT } from "../data/skills";
import { CERT_COUNT } from "../data/certs";
import { LANG_COUNT } from "../data/languages";
import "../assets/styles/Hero.scss";

// The language-model demo (and its Web Worker) loads as separate files after the first paint.
const LMLab = lazy(() => import("./LMLab"));

type L2 = { en: string; fr: string };

/** What the page holds, counted from the site's own data; each count jumps to its section. */
const COUNTS: { n: number; label: L2; section: string }[] = [
  { n: PROJECTS.length, label: { en: "projects", fr: "projets" }, section: "projects" },
  { n: CERT_COUNT, label: { en: "certifications", fr: "certifications" }, section: "certifications" },
  { n: TOOL_COUNT, label: { en: "tools and methods", fr: "outils et méthodes" }, section: "expertise" },
  { n: LANG_COUNT, label: { en: "programming languages", fr: "langages de programmation" }, section: "programming-languages" },
];

/** "a, b, c and d" in either language */
const listJoin = (items: React.ReactNode[], fr: boolean) =>
  items.map((it, i) => (
    <React.Fragment key={i}>
      {i > 0 && (i === items.length - 1 ? (fr ? " et " : " and ") : ", ")}
      {it}
    </React.Fragment>
  ));

function Main({ language = "en" }: { language?: "en" | "fr" }) {
  const fr = language === "fr";
  const lang = fr ? "fr" : "en";

  return (
    <div className="container" id="home">
      <section className="hero">
        <div className="hero-grid">
          <div className="hero-copy">
            <p className="hero-role">Data scientist · {fr ? "ingénieur IA" : "AI engineer"} · France</p>
            <h1 className="hero-name">Zineddine <em>Bouhadjira.</em></h1>
            <p className="hero-lead">
              {fr
                ? "Je construis des modèles de machine learning pour le risque de crédit et la tarification d’assurance, et des systèmes de deep learning pour l’image, le son et le texte."
                : "I build machine-learning models for credit risk and insurance pricing, and deep-learning systems for images, sound and text."}
            </p>
            <p className="hero-now">
              {fr
                ? "Stagiaire ingénieur IA chez Orange depuis février 2026, en dernière année du master Ingénierie des systèmes intelligents à Sorbonne Université. Je cherche un CDI en France."
                : "AI engineer intern at Orange since February 2026, in the final year of a master’s in intelligent systems engineering at Sorbonne University. Looking for a full-time role in France."}
            </p>
            <p className="hero-counts">
              {fr ? "Sur cette page : " : "On this page: "}
              {listJoin(COUNTS.map((c) => (
                <button key={c.section} type="button" className="hero-count" onClick={() => goTo(c.section)}>
                  {c.n} {c.label[lang]}
                </button>
              )), fr)}.
            </p>
            <p className="hero-links">
              <button type="button" onClick={() => goTo("projects")}>{fr ? "Voir les projets" : "See the projects"} ↓</button>
              <button type="button" onClick={() => goTo("contact")}>{fr ? "Me contacter" : "Contact me"}</button>
              <a href={GITHUB} target="_blank" rel="noreferrer">GitHub ↗︎</a>
              <a href={LINKEDIN} target="_blank" rel="noreferrer">LinkedIn ↗︎</a>
              <a href={`mailto:${EMAIL}`}>Email</a>
            </p>
          </div>

          <figure className="hero-fig">
            <Suspense fallback={<div className="lab lm lm-skeleton" aria-hidden="true" />}>
              <LMLab language={language} />
            </Suspense>
          </figure>
        </div>
      </section>
    </div>
  );
}

export default Main;
