/** A section title whose last word is set in the italic display face: "Competency <em>Map</em>". */
export default function Accent({ children }: { children: string }) {
  const i = children.lastIndexOf(" ");
  return <>{children.slice(0, i + 1)}<em className="ttl-em">{children.slice(i + 1)}</em></>;
}
