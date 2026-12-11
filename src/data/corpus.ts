/**
 * The text the in-browser language model learns from: every project card plus a few profile documents. Facts here mirror the rest of the site
 * (hero, timeline, skills, languages); update them together.
 */
import type { Doc } from "../lib/minilm";
import { EMAIL, PROJECTS } from "./site";
import { PROJECT_CONTENT } from "./projects";
import { STACKS } from "./skills";
import { LANG_DEFS } from "./languages";

type Lang = "en" | "fr";

const list = (xs: string[]) => xs.join(", ");

const PROFILE: Record<Lang, Doc[]> = {
  en: [
    { id: "about", title: "About me", text: "I am Zineddine Bouhadjira, a data scientist and AI engineer. I build models that learn from data and can explain themselves: credit risk and insurance pricing, computer vision, audio and LLMs, taken from the statistical baseline to production. I am open to full-time roles in France." },
    { id: "orange", title: "AI Engineer Intern · Orange", text: "Since February 2026 I have been an AI engineer intern at Orange in Rennes, France. The work covers deep learning, GANs, transformers, MLOps and experiment tracking." },
    { id: "sorbonne-intern", title: "Data Scientist Intern · Sorbonne University", text: "From May to September 2025 I was a data scientist intern at Sorbonne University in Paris, working on camera and LiDAR sensor fusion, computer vision, state estimation with Kalman and particle filters, and robotics." },
    { id: "education", title: "Education", text: "I am finishing a Master’s degree in Intelligent Systems Engineering at Sorbonne University in Paris (2024 – 2026). Before that, a Bachelor’s degree in Electronics, Electrical Energy and Automation at Claude Bernard Lyon 1 University (2021 – 2024)." },
    { id: "skills", title: "Tools and skills", text: `Deep learning: ${list(STACKS.dl)}. Computer vision: ${list(STACKS.cv)}. Audio: ${list(STACKS.audio)}. LLMs: ${list(STACKS.llm)}. MLOps: ${list(STACKS.mlops)}. Programming languages: ${list(LANG_DEFS.map((l) => l.name))}; Python is my main language.` },
    { id: "contact", title: "Contact", text: `To contact me, use the form at the bottom of this page or write to ${EMAIL}. My GitHub and LinkedIn are linked at the top. I am open to full-time roles in France.` },
  ],
  fr: [
    { id: "about", title: "À propos", text: "Je suis Zineddine Bouhadjira, data scientist et ingénieur IA. Je construis des modèles qui apprennent des données et savent s’expliquer : risque de crédit et tarification d’assurance, vision par ordinateur, audio et LLM, de la référence statistique jusqu’à la production. Je suis ouvert aux postes en CDI en France." },
    { id: "orange", title: "Stagiaire ingénieur IA · Orange", text: "Depuis février 2026, je suis stagiaire ingénieur IA chez Orange à Rennes. Le travail couvre le deep learning, les GAN, les transformers, le MLOps et le suivi des expériences." },
    { id: "sorbonne-intern", title: "Stagiaire data scientist · Sorbonne Université", text: "De mai à septembre 2025, j’ai été stagiaire data scientist à Sorbonne Université à Paris : fusion de capteurs caméra et LiDAR, vision par ordinateur, estimation d’état avec filtres de Kalman et particulaires, et robotique." },
    { id: "education", title: "Formation", text: "Je termine un Master Ingénierie des systèmes intelligents à Sorbonne Université à Paris (2024 – 2026). Auparavant, une Licence Électronique, énergie électrique et automatisation à l’Université Claude Bernard Lyon 1 (2021 – 2024)." },
    { id: "skills", title: "Outils et compétences", text: `Deep learning : ${list(STACKS.dl)}. Vision par ordinateur : ${list(STACKS.cv)}. Audio : ${list(STACKS.audio)}. LLM : ${list(STACKS.llm)}. MLOps : ${list(STACKS.mlops)}. Langages de programmation : ${list(LANG_DEFS.map((l) => l.name))} ; Python est mon langage principal.` },
    { id: "contact", title: "Contact", text: `Pour me contacter, utilisez le formulaire en bas de cette page ou écrivez à ${EMAIL}. Mes liens GitHub et LinkedIn sont en haut de page. Je suis ouvert aux postes en CDI en France.` },
  ],
};

export function corpusDocs(lang: Lang): Doc[] {
  const projects: Doc[] = PROJECTS.map(({ id }) => {
    const p = PROJECT_CONTENT[id];
    return { id, title: p.title[lang], text: p.text[lang] };
  });
  return [...PROFILE[lang], ...projects];
}
