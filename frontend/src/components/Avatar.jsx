// "juan perez" → "JP", "maria_lopez" → "ML", "admin" → "AD"
function getInitials(name = '') {
  const parts = name.trim().split(/[\s._-]+/).filter(Boolean)
  if (parts.length === 0) return '?'
  const initials = parts.length > 1 ? parts[0][0] + parts[1][0] : parts[0].slice(0, 2)
  return initials.toUpperCase()
}

const SIZES = {
  sm: 'size-8 text-xs',
  md: 'size-10 text-sm',
  lg: 'size-16 text-xl',
}

// Foto del usuario; si no tiene (src vacío), muestra sus iniciales.
function Avatar({ name, src, size = 'sm' }) {
  const sizeClass = SIZES[size] ?? SIZES.sm

  if (src) {
    return <img src={src} alt={name} className={`${sizeClass} shrink-0 rounded-full object-cover`} />
  }

  return (
    <span
      aria-hidden="true"
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-white`}
    >
      {getInitials(name)}
    </span>
  )
}

export default Avatar
