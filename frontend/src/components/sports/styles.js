import { buttonClasses } from '../ui/buttonStyles.js'
import { FORM_INPUT_CLASS } from '../ui/fieldStyles.js'

// Clases de Tailwind que comparten los formularios y botones de Deportes (para no repetirlas en cada componente).
// Salen del sistema de diseño (ver DESIGN.md): campos, botones y chips iguales al resto de la app.

export const INPUT_CLASS = `${FORM_INPUT_CLASS} disabled:bg-white/[0.02]`

export const LABEL_CLASS = 'mb-1.5 block text-[13px] font-medium text-gray-700'

export const PRIMARY_BUTTON = buttonClasses({ variant: 'primary' })

// La acción principal de la sección ("Nuevo partido"), en el naranja de Deportes
export const ACCENT_BUTTON = buttonClasses({ variant: 'accent' })

export const SECONDARY_BUTTON = buttonClasses({ variant: 'secondary' })

// Botón pequeño de las tarjetas (Editar, Cargar resultado...)
export const SMALL_BUTTON = buttonClasses({ variant: 'ghost', size: 'sm' })

// Chip de filtro (activo o no): el mismo estilo que ui/FilterChip
export const chipClass = (active) =>
  `flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium whitespace-nowrap transition-colors duration-150 ${
    active
      ? 'border-white/[0.14] bg-pill text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]'
      : 'border-line bg-white/[0.02] text-gray-600 hover:bg-white/[0.05] hover:text-gray-900'
  }`
