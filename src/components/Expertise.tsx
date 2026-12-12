import React, { useEffect, useMemo, useState } from "react";
import { FaIcon } from "./icons";
import { FaDef, faBrain, faDocker, faEye, faRobot, faWaveSquare } from "./iconData";
import NeuralGraph, { GLink, GNode } from "./NeuralGraph";
import { SHARED, STACKS, TOOL_LABEL, slug } from "../data/skills";
import { trackEvent } from "../lib/tracking";
import { scrollToId } from "../data/site";
import "../assets/styles/Expertise.scss";
import Accent from "./Accent";

type L2 = { en: string; fr: string };

const HUBS: { id: string; icon: FaDef; color: string; short: L2; title: L2; desc: L2; stack: string[] }[] = [
  {
    id: "dl", icon: faBrain, color: "var(--s1)",
    short: { en: "Deep Learning", fr: "Deep Learning" },
    title: { en: "Deep Learning & Generative Modeling", fr: "Apprentissage profond et modélisation générative" },
    desc: {
      en: "Training and fine-tuning neural networks: CNNs, transformers, GANs, diffusion and flow-matching models.",
      fr: "Entraîner et affiner des réseaux de neurones : CNN, transformeurs, GAN, modèles de diffusion et de flow matching.",
    },
    stack: STACKS.dl,
  },
  {
    id: "cv", icon: faEye, color: "var(--s2)",
    short: { en: "Vision", fr: "Vision" },
    title: { en: "Computer Vision & Multimodal Perception", fr: "Vision par ordinateur et perception multimodale" },
    desc: {
      en: "Object detection, segmentation and tracking, and fusing camera data with other sensors.",
      fr: "Détection d'objets, segmentation et suivi, et fusion des images avec d'autres capteurs.",
    },
    stack: STACKS.cv,
  },
  {
    id: "audio", icon: faWaveSquare, color: "var(--s3)",
    short: { en: "Audio", fr: "Audio" },
    title: { en: "Audio & Speech Processing", fr: "Traitement audio et vocal" },
    desc: {
      en: "Source separation, speech synthesis and signal processing.",
      fr: "Séparation de sources, synthèse vocale et traitement du signal.",
    },
    stack: STACKS.audio,
  },
  {
    id: "mlops", icon: faDocker, color: "var(--s4)",
    short: { en: "MLOps", fr: "MLOps" },
    title: { en: "MLOps & Cloud Infrastructure", fr: "MLOps et infrastructure cloud" },
    desc: {
      en: "Putting models into production: Docker, Kubernetes, CI/CD, experiment tracking and cloud platforms.",
      fr: "Mettre des modèles en production : Docker, Kubernetes, CI/CD, suivi d'expériences et plateformes cloud.",
    },
    stack: STACKS.mlops,
  },
  {
    id: "llm", icon: faRobot, color: "var(--s5)",
    short: { en: "LLMs", fr: "LLM" },
    title: { en: "LLM Engineering & Retrieval Systems", fr: "Ingénierie LLM et systèmes de recherche" },
    desc: {
      en: "Retrieval-augmented generation and agents built with LangChain and LangGraph, on top of vector search.",
      fr: "Génération augmentée par recherche (RAG) et agents avec LangChain et LangGraph, sur une recherche vectorielle.",
    },
    stack: STACKS.llm,
  },
];

function Expertise({ language = "en" }: { language?: "en" | "fr" }) {
  const fr = language === "fr";
  const lang = fr ? "fr" : "en";
  const [sel, setSel] = useState<{ hub: string; leaf: string | null }>({ hub: "dl", leaf: null });
  const [chipHover, setChipHover] = useState<string | null>(null);

  const { leafLabel, leafHubs, hubLeaves, links } = useMemo(() => {
    const leafLabel: Record<string, string> = {};
    const leafHubs: Record<string, string[]> = {};
    const ls: GLink[] = [];
    HUBS.forEach((h) => h.stack.forEach((label) => {
      const id = slug(label);
      leafLabel[id] = label;
      (leafHubs[id] ||= []).push(h.id);
      ls.push([h.id, id]);
    }));
    Object.entries(SHARED).forEach(([id, hubs]) => hubs.forEach((h) => {
      if (!leafHubs[id].includes(h)) { leafHubs[id].push(h); ls.push([h, id]); }
    }));
    const hubLeaves: Record<string, string[]> = {};
    Object.entries(leafHubs).forEach(([id, hs]) => hs.forEach((h) => (hubLeaves[h] ||= []).push(id)));
    return { leafLabel, leafHubs, hubLeaves, links: ls };
  }, []);

  const nodes: GNode[] = useMemo(() => {
    const color = Object.fromEntries(HUBS.map((h) => [h.id, h.color]));
    return [
      ...HUBS.map<GNode>((h) => ({ id: h.id, label: h.short[lang], kind: "hub", color: h.color, icon: <FaIcon icon={h.icon} /> })),
      ...Object.keys(leafLabel).map<GNode>((id) => ({ id, label: leafLabel[id], kind: "leaf", color: color[leafHubs[id][0]] })),
    ];
  }, [lang, leafLabel, leafHubs]);

  const hub = HUBS.find((h) => h.id === sel.hub)!;
  const selectedId = sel.leaf ?? sel.hub;

  const select = (id: string) => {
    trackEvent("skill", TOOL_LABEL[id] || HUBS.find((h) => h.id === id)?.short.en || id);
    if (HUBS.some((h) => h.id === id)) setSel({ hub: id, leaf: null });
    else setSel((s) => ({ hub: leafHubs[id].includes(s.hub) ? s.hub : leafHubs[id][0], leaf: id }));
  };

  // Other sections (e.g. the timeline tags) can jump here and light up a node.
  useEffect(() => {
    const onFocus = (e: Event) => {
      const id = (e as CustomEvent<{ id: string }>).detail?.id;
      if (!id || (!leafLabel[id] && !HUBS.some((h) => h.id === id))) return;
      select(id);
      scrollToId("expertise");
    };
    window.addEventListener("skill-focus", onFocus);
    return () => window.removeEventListener("skill-focus", onFocus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leafLabel, leafHubs]);

  const also = sel.leaf ? leafHubs[sel.leaf].filter((h) => h !== sel.hub).map((h) => HUBS.find((x) => x.id === h)!.short[lang]) : [];

  return (
    <div className="container">
      <div className="skills-container">
        <h1><Accent>{fr ? "Carte des compétences" : "Competency Map"}</Accent></h1>
        <div className="gx">
          <NeuralGraph
            nodes={nodes}
            links={links}
            selected={selectedId}
            hoverId={chipHover}
            onSelect={select}
            ariaLabel={fr ? "Graphe interactif des compétences" : "Interactive skills graph"}
            hint={fr ? "Glisser · Survoler · Cliquer" : "Drag · Hover · Click"}
            height={600}
          />

          <aside className="gx-panel" style={{ ["--pc" as any]: hub.color }} aria-live="polite">
            <span className="gx-kicker">{fr ? "Domaine" : "Domain"}</span>
            <div className="gx-title">
              <span className="gx-ico"><FaIcon icon={hub.icon} /></span>
              <h3>{hub.title[lang]}</h3>
            </div>
            <p>{hub.desc[lang]}</p>
            {sel.leaf && (
              <p className="gx-also">
                <b>{leafLabel[sel.leaf]}</b>
                {also.length
                  ? (fr ? " sert aussi : " : " also powers: ") + also.join(" · ")
                  : fr ? " — outil spécifique à ce domaine" : " — specific to this domain"}
              </p>
            )}
            <span className="gx-kicker" style={{ marginTop: 6 }}>{fr ? "Pile technologique" : "Tech stack"}</span>
            <div className="gx-chips">
              {hubLeaves[hub.id].map((id) => (
                <button
                  key={id}
                  className={`gx-chip${sel.leaf === id ? " on" : ""}${leafHubs[id][0] !== hub.id ? " shared" : ""}`}
                  onMouseEnter={() => setChipHover(id)}
                  onMouseLeave={() => setChipHover(null)}
                  onFocus={() => setChipHover(id)}
                  onBlur={() => setChipHover(null)}
                  onClick={() => select(id)}
                >
                  {leafLabel[id]}
                </button>
              ))}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

export default Expertise;
