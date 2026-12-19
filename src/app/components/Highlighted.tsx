/** Wrap every evidence quote found in the text with <mark>. */
export function Highlighted({ text, quotes }: { text: string; quotes: string[] }) {
  const clean = quotes.map((q) => q.trim()).filter(Boolean);
  if (clean.length === 0) return <>{text}</>;
  const escaped = clean.map((q) => q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const parts = text.split(new RegExp(`(${escaped.join("|")})`, "gi"));
  return (
    <>
      {parts.map((p, i) =>
        clean.some((q) => q.toLowerCase() === p.toLowerCase()) ? <mark key={i}>{p}</mark> : <span key={i}>{p}</span>,
      )}
    </>
  );
}
