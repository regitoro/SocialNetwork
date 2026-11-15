// Burbuja roja con un número (ej. solicitudes sin leer). No se pinta si count es 0.
// Más de 99 se muestra como "99+". label: texto para lectores de pantalla.
function CountBadge({ count, label }) {
  if (!count) return null
  return (
    <span
      aria-label={label}
      className="min-w-5 rounded-full bg-red-600 px-1.5 py-0.5 text-center text-xs leading-none font-semibold text-white"
    >
      {count > 99 ? '99+' : count}
    </span>
  )
}

export default CountBadge
