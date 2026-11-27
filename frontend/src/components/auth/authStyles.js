// Clases compartidas por las páginas de acceso (login, registro y recuperar contraseña)

// Foco visible para enlaces y botones secundarios (el dorado se reserva para el botón principal y los campos)
export const AUTH_FOCUS_RING =
  'rounded-sm outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white'

// Botón principal: dorado sólido con texto marino; el hover oscurece un poco el dorado
export const AUTH_PRIMARY_BUTTON =
  'flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-uvaq-gold font-semibold text-uvaq-navy transition-colors duration-150 outline-none hover:bg-uvaq-gold-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-70'

// Enlace de acento ("Crear cuenta", "Inicia sesión"): el único texto en dorado
export const AUTH_ACCENT_LINK = `font-semibold text-uvaq-gold underline-offset-4 hover:underline ${AUTH_FOCUS_RING}`

// Enlace secundario ("¿Olvidaste tu contraseña?", "Volver a iniciar sesión")
export const AUTH_SUBTLE_LINK = `text-sm text-white/75 hover:text-white hover:underline ${AUTH_FOCUS_RING}`

// Avisos dentro de la tarjeta: barra de color a la izquierda sobre un tinte oscuro
export const AUTH_NOTICE_TONES = {
  success: 'border-green-400 bg-green-50 text-green-800',
  warning: 'border-amber-400 bg-amber-50 text-amber-800',
  error: 'border-red-400 bg-red-50 text-red-800',
}
