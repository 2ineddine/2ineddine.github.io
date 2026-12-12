import React, { useEffect, useRef, useState } from "react";
import { getConsent, setConsent, trackingAvailable } from "../lib/tracking";
import "../assets/styles/Consent.scss";

const AUTO_HIDE_MS = 1000;   // the banner shown on arrival goes away by itself after this (no answer = implied consent)

/**
 * Tells visitors about tracking; no answer = implicit consent (see lib/tracking.ts). Re-opened from the footer
 * ("Privacy") via the `consent-open` event. On arrival it hides itself after AUTO_HIDE_MS; a thin bar shows the time
 * left, and both pause while the pointer or keyboard focus is on the banner.
 */
function ConsentBanner({ language = "en" }: { language?: "en" | "fr" }) {
  const [open, setOpen] = useState(() => trackingAvailable() && getConsent() === null);
  const [auto, setAuto] = useState(true);    // false once reopened from the footer: then it stays until answered
  const [held, setHeld] = useState(false);   // pointer or keyboard focus on the banner: don't hide it mid-read
  const left = useRef(AUTO_HIDE_MS);         // time left on the countdown (it resumes where it paused)
  const fr = language === "fr";

  useEffect(() => {
    if (!open || !auto || held) return;
    const started = Date.now();
    const t = window.setTimeout(() => setOpen(false), left.current);
    return () => { window.clearTimeout(t); left.current = Math.max(0, left.current - (Date.now() - started)); };
  }, [open, auto, held]);

  useEffect(() => {
    const reopen = () => { if (trackingAvailable()) { setAuto(false); setOpen(true); } };
    window.addEventListener("consent-open", reopen);
    return () => window.removeEventListener("consent-open", reopen);
  }, []);

  if (!open) return null;
  const choose = (v: "yes" | "no") => { setConsent(v); setOpen(false); };

  return (
    <div className="consent" role="dialog" aria-live="polite" aria-labelledby="consent-title"
      onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      <p className="consent-title" id="consent-title">{fr ? "Journal des visites" : "Visit log"}</p>
      <p className="consent-text">
        {fr
          ? "Ce site enregistre votre adresse IP, votre localisation approximative, votre fournisseur d’accès, un identifiant aléatoire pour reconnaître vos retours, les pages consultées et le texte saisi dans la démo. Conservé 13 mois, jamais partagé. Sans réponse, vous acceptez ; « Refuser » supprime ce qui a été enregistré. Modifiable ensuite via « Confidentialité » en bas de page."
          : "This site records your IP address, approximate location, network provider, a random ID to recognise return visits, the pages you view and what you type into the demo. Kept 13 months, never shared. If you don’t answer, you agree; Decline deletes what was recorded. You can change this later under “Privacy” at the bottom of the page."}
      </p>
      <div className="consent-actions">
        <button type="button" className="consent-no" onClick={() => choose("no")}>{fr ? "Refuser" : "Decline"}</button>
        <button type="button" className="consent-yes" onClick={() => choose("yes")}>{fr ? "Accepter" : "Accept"}</button>
      </div>
      {auto && (
        <i className="consent-timer" aria-hidden="true"
          style={{ animationDuration: `${AUTO_HIDE_MS}ms`, animationPlayState: held ? "paused" : "running" }} />
      )}
    </div>
  );
}

export default ConsentBanner;
