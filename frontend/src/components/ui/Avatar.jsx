import { useState } from 'react'

// "juan perez" → "JP", "maria_lopez" → "ML", "admin" → "AD"
function getInitials(name = '') {
  const parts = name.trim().split(/[\s._-]+/).filter(Boolean)
  if (parts.length === 0) return '?'
  const initials = parts.length > 1 ? parts[0][0] + parts[1][0] : parts[0].slice(0, 2)
  return initials.toUpperCase()
}

const SIZES = {
  xs: 'size-5 text-[9px]',
  sm: 'size-8 text-xs',
  md: 'size-10 text-sm',
  lg: 'size-20 text-2xl sm:size-24 sm:text-3xl',
}

// Foto de perfil reutilizable. Si no hay foto (src vacío) o no carga, muestra las iniciales.
// <Avatar name={user.full_name} (las iniciales salen del nombre completo) src={user.avatar_url} size="md" />
function Avatar({ name, src, size = 'sm' }) {
  const sizeClass = SIZES[size] ?? SIZES.sm
  // Si la imagen falla (archivo borrado, sin conexión...) se cae a las iniciales
  const [failedSrc, setFailedSrc] = useState(null)

  if (src && src !== failedSrc) {
    return (
      <img
        src={src}
        alt={name}
        onError={() => setFailedSrc(src)}
        className={`${sizeClass} shrink-0 rounded-full bg-gray-100 object-cover`}
      />
    )
  }

  return (
    <span
      role="img"
      aria-label={name}
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-white select-none`}
    >
      {getInitials(name)}
    </span>
  )
}

export default Avatar
