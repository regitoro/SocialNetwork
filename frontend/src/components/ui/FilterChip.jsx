// Chip de filtro (categorías del Marketplace, del calendario institucional, prioridades de Noticias...).
// Activo: la misma píldora #2A2D35 del control segmentado. dot (opcional): color del punto (ej. el de la categoría).
// Va dentro de un contenedor con role="group" y aria-label (lo pone quien lo usa).
// <FilterChip active={id === selected} onClick={() => select(id)} dot="#2563EB">Académico</FilterChip>
function FilterChip({ active, onClick, dot, icon: Icon, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium whitespace-nowrap transition-colors duration-150 ${
        active
          ? 'border-white/[0.14] bg-pill text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]'
          : 'border-line bg-white/[0.02] text-gray-600 hover:bg-white/[0.05] hover:text-gray-900'
      }`}
    >
      {dot && <span className="size-2 rounded-full" style={{ backgroundColor: dot }} aria-hidden="true" />}
      {Icon && <Icon className="size-3.5" aria-hidden="true" />}
      {children}
    </button>
  )
}

export default FilterChip
