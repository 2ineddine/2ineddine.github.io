import React, { useEffect, useState } from "react";
import { getConsent, setConsent, trackingAvailable } from "../lib/tracking";
import "../assets/styles/Consent.scss";

const AUTO_HIDE_MS = 1000;   // the banner shown on arrival goes away by itself after this (no answer = implied consent)

/** Tells visitors about tracking; no answer = implicit consent (see lib/tracking.ts). Re-opened from the footer ("Privacy") via the `consent-open` event. */
function ConsentBanner({ language = "en" }: { language?: "en" | "fr" }) {
  const [open, setOpen] = useState(() => trackingAvailable() && getConsent() === null);
  const [auto, setAuto] = useState(true);    // false once reopened from the footer: then it stays until answered
  const [held, setHeld] = useState(false);   // pointer or keyboard focus on the banner: don't hide it mid-read
  const fr = language === "fr";

  useEffect(() => {
    if (!open || !auto || held) return;
    const t = window.setTimeout(() => setOpen(false), AUTO_HIDE_MS);
    return () => window.clearTimeout(t);
  }, [open, auto, held]);

  useEffect(() => {
    const reopen = () => { if (trackingAvailable()) { setAuto(false); setOpen(true); } };
    window.addEventListener("consent-open", reopen);
    return () => window.removeEventListener("consent-open", reopen);
  }, []);

  if (!open) return null;
  const choose = (v: "yes" | "no") => { setConsent(v); setOpen(false); };

  return (
    <div className="consent" role="dialog" aria-live="polite" aria-label={fr ? "Confidentialité" : "Privacy"}
      onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      <p>
        {fr
          ? "Sans réponse de votre part, vous acceptez (consentement implicite) que j’enregistre votre adresse IP, votre localisation approximative, votre fournisseur d’accès, un identifiant aléatoire pour reconnaître vos retours, ce que vous consultez ici et le texte saisi dans la démo IA. Pour refuser, cliquez sur « Refuser » : ce qui a déjà été enregistré sur vous est supprimé. Conservé 13 mois maximum, jamais partagé. Modifiable via « Confidentialité » en bas de page."
          : "If you don’t answer, you agree (implicit consent) that I record your IP address, approximate location, network provider, a random ID to recognise return visits, what you view here and the text you type into the AI demo. To refuse, click Decline: anything already recorded about you is deleted. Kept 13 months at most, never shared. Change your mind via “Privacy” in the footer."}
      </p>
      <div className="consent-actions">
        <button type="button" onClick={() => choose("no")}>{fr ? "Refuser" : "Decline"}</button>
        <button type="button" onClick={() => choose("yes")}>{fr ? "Accepter" : "Accept"}</button>
      </div>
    </div>
  );
}

export default ConsentBanner;
