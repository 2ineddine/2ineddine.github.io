import React from "react";
import { FaDef, mdiEmail, mdiGitHub, mdiLinkedIn, mdiMenu, mdiSend } from "./iconData";

/** Font Awesome icon rendered as a plain inline SVG (1em tall, width from the icon's aspect ratio). */
export function FaIcon({ icon, className }: { icon: FaDef; className?: string }) {
  const [w, h, d] = icon;
  return (
    <svg className={`fa-i${className ? " " + className : ""}`} viewBox={`0 0 ${w} ${h}`} width={`${(w / h).toFixed(3)}em`} height="1em" aria-hidden="true" focusable="false">
      <path fill="currentColor" d={d} />
    </svg>
  );
}

/** 24x24 Material icon as inline SVG (same box model as the former MUI SvgIcon: 1em, font-size 1.5rem). */
function Mdi({ d, className }: { d: string; className?: string }) {
  return (
    <svg className={`ic${className ? " " + className : ""}`} viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" focusable="false">
      <path d={d} />
    </svg>
  );
}

export const GitHubIcon = (p: { className?: string }) => <Mdi d={mdiGitHub} {...p} />;
export const LinkedInIcon = (p: { className?: string }) => <Mdi d={mdiLinkedIn} {...p} />;
export const EmailIcon = (p: { className?: string }) => <Mdi d={mdiEmail} {...p} />;
export const MenuIcon = (p: { className?: string }) => <Mdi d={mdiMenu} {...p} />;
export const SendIcon = (p: { className?: string }) => <Mdi d={mdiSend} {...p} />;

/** Sun / moon drawn as a line icon (a text glyph like ☀ turns into a colour emoji on phones). */
export function ThemeIcon({ dark }: { dark: boolean }) {
  return (
    <svg className="theme-icon" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {dark ? (
        <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </>
      ) : (
        <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
      )}
    </svg>
  );
}
