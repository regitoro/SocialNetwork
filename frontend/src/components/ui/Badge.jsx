// Insignia / chip (ver DESIGN.md → Badges): fondo tenue (12 %), borde (30 %) y texto del color.
// accent: sección o "gold" (lo institucional). Sin accent usa el de la sección actual (--accent).
// tone="neutral": gris, para datos sin color (p. ej. un rol).
// <Badge accent="gold" icon={BadgeCheck}>Oficial</Badge>
function Badge({ accent, tone, icon: Icon, title, className = '', children }) {
  const neutral = tone === 'neutral'
  return (
    <span
      data-accent={accent}
      title={title}
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] leading-4 font-semibold ${
        neutral ? 'border-line-strong bg-white/[0.05] text-gray-600' : 'accent-soft accent-line accent-text'
      } ${className}`}
    >
      {Icon && <Icon className="size-3.5" aria-hidden="true" />}
      {children}
    </span>
  )
}

export default Badge
