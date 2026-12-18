import React, { useEffect, useState } from "react";
import { GITHUB, LINKEDIN, TRACK_URL } from "../data/site";
import CopyEmail from "./CopyEmail";
import "../assets/styles/Footer.scss";

function useClock() {
  const fmt = () => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).format(new Date());
  const [t, setT] = useState(fmt);
  useEffect(() => { const id = setInterval(() => setT(fmt()), 20000); return () => clearInterval(id); }, []);
  return t;
}

function Footer({ language = "en" }: { language?: "en" | "fr" }) {
  const fr = language === "fr";
  const time = useClock();
  return (
    <footer className="ft">
      <div className="ft-top">
        <div>
          <p className="ft-cta">{fr ? "Disponible pour un CDI en data science et IA." : "Open to full-time roles in data science and AI."}</p>
          <CopyEmail language={language} />
        </div>
        <div className="ft-links">
          <a href={GITHUB} target="_blank" rel="noreferrer">GitHub ↗︎</a>
          <a href={LINKEDIN} target="_blank" rel="noreferrer">LinkedIn ↗︎</a>
        </div>
      </div>
      <p className="ft-colophon">
        {fr
          ? "Composé en Source Serif 4 et IBM Plex Mono. Les figures sont dessinées dans votre navigateur à partir des chiffres publiés par chaque projet ; le modèle de langage en haut de la page s’entraîne sur votre appareil."
          : "Set in Source Serif 4 and IBM Plex Mono. The figures are drawn in your browser from the numbers each project reports; the language model at the top of the page trains on your device."}
      </p>
      <div className="ft-bottom">
        <span>{fr ? "Heure de Paris" : "Paris time"} {time}</span>
        <span>
          ©︎ {new Date().getFullYear()} Zineddine Bouhadjira
          {TRACK_URL && <> · <button className="ft-privacy" onClick={() => window.dispatchEvent(new Event("consent-open"))}>{fr ? "Confidentialité" : "Privacy"}</button></>}
        </span>
        <button onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>{fr ? "Haut de page ↑" : "Back to top ↑"}</button>
      </div>
    </footer>
  );
}

export default Footer;
