// Clases de Tailwind que comparten los formularios y botones de Deportes (para no repetirlas en cada componente)

export const INPUT_CLASS =
  'w-full rounded-lg border border-gray-300 bg-surface px-3 py-2 text-gray-900 outline-none placeholder:text-gray-400 focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:bg-gray-50'

export const LABEL_CLASS = 'mb-1 block text-sm font-medium text-gray-700'

export const PRIMARY_BUTTON =
  'flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50'

export const SECONDARY_BUTTON =
  'flex items-center justify-center gap-2 rounded-lg border border-gray-300 bg-surface px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60'

// Botón pequeño de las tarjetas (Editar, Cargar resultado...)
export const SMALL_BUTTON =
  'flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50'

// Chip de filtro (activo o no)
export const chipClass = (active) =>
  `flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium ${
    active ? 'border-primary bg-primary text-white' : 'border-gray-300 bg-surface text-gray-700 hover:bg-gray-50'
  }`
