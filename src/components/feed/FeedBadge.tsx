export default function FeedBadge({
  children,
  tone = "muted",
}: {
  children: React.ReactNode;
  tone?: "muted" | "primary" | "accent";
}) {
  // El tono «primary» (publicación nueva) se distingue por el borde y la
  // tinta de acento; «muted» y «accent» comparten la etiqueta sobria.
  const toneClass =
    tone === "primary"
      ? "border-[color:var(--site-accent-ink)] text-[color:var(--site-accent-ink)]"
      : "";

  return <span className={`site-chip ${toneClass}`.trim()}>{children}</span>;
}
