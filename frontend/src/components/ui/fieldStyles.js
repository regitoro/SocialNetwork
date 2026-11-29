// Clases de los campos de texto, selects y buscadores (ver DESIGN.md → Campos): fondo blanco al 3 %, borde al 10 %,
// radio de 10px y, con el foco, borde azul y un anillo suave.
export const FIELD_CLASS =
  'h-10 w-full rounded-[var(--radius-control)] border border-line-strong bg-white/[0.03] px-3 text-sm text-gray-900 outline-none transition-[border-color,box-shadow,background-color] duration-150 placeholder:text-gray-500 hover:bg-white/[0.05] focus:border-primary/60 focus:bg-surface focus:ring-4 focus:ring-primary/15'

// Buscador con lupa a la izquierda: usar junto a <Search className={SEARCH_ICON_CLASS} /> dentro de un "relative"
export const SEARCH_FIELD_CLASS = `${FIELD_CLASS} pl-9 [&::-webkit-search-cancel-button]:hidden`
export const SEARCH_ICON_CLASS = 'pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-500'

// Campo de formulario sin alto fijo (inputs, selects y textareas dentro de los modales)
export const FORM_INPUT_CLASS =
  'w-full rounded-[var(--radius-control)] border border-line-strong bg-white/[0.03] px-3 py-2 text-[15px] text-gray-900 outline-none transition-[border-color,box-shadow,background-color] duration-150 placeholder:text-gray-500 focus:border-primary/60 focus:bg-surface focus:ring-4 focus:ring-primary/15 disabled:opacity-60'
