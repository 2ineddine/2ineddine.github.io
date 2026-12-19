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
