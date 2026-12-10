import React, { useEffect, useState } from "react";
import { getConsent, setConsent, trackingAvailable } from "../lib/tracking";
import "../assets/styles/Consent.scss";

/** Asks before recording a visit. Re-opened from the footer ("Privacy") via the `consent-open` event. */
function ConsentBanner({ language = "en" }: { language?: "en" | "fr" }) {
  const [open, setOpen] = useState(() => trackingAvailable() && getConsent() === null);
  const fr = language === "fr";

  useEffect(() => {
    const reopen = () => { if (trackingAvailable()) setOpen(true); };
    window.addEventListener("consent-open", reopen);
    return () => window.removeEventListener("consent-open", reopen);
  }, []);

  if (!open) return null;
  const choose = (v: "yes" | "no") => { setConsent(v); setOpen(false); };

  return (
    <div className="consent" role="dialog" aria-live="polite" aria-label={fr ? "Confidentialité" : "Privacy"}>
      <p>
        {fr
          ? "Avec votre accord, j’enregistre votre adresse IP, votre localisation approximative, votre fournisseur d’accès et les sections consultées, pour savoir qui visite ce site. Conservé 13 mois maximum, jamais partagé. Modifiable à tout moment via « Confidentialité » en bas de page."
          : "With your OK, I record your IP address, approximate location, network provider and the sections you view, to see who visits this site. Kept for 13 months at most, never shared. You can change your mind any time via “Privacy” in the footer."}
      </p>
      <div className="consent-actions">
        <button type="button" onClick={() => choose("no")}>{fr ? "Refuser" : "Decline"}</button>
        <button type="button" onClick={() => choose("yes")}>{fr ? "Accepter" : "Accept"}</button>
      </div>
    </div>
  );
}

export default ConsentBanner;
