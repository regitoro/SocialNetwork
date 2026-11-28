// Burbuja con un número (ej. solicitudes sin leer). No se pinta si count es 0.
// Más de 99 se muestra como "99+". label: texto para lectores de pantalla.
// Siempre en el azul principal (no en el acento de la sección): así un contador se reconoce igual en todo el menú.
function CountBadge({ count, label, className = '' }) {
  if (!count) return null
  return (
    <span
      aria-label={label}
      className={`min-w-5 rounded-full bg-primary px-1.5 py-[3px] text-center text-[11px] leading-none font-semibold text-white tabular-nums ${className}`}
    >
      {count > 99 ? '99+' : count}
    </span>
  )
}

export default CountBadge
