// Fila de pestañas reutilizable (solo los botones; cada página decide qué contenido mostrar).
// tabs: [{ id, label, icon?, badge? }]  (icon: componente de lucide-react; badge: nodo extra, ej. <CountBadge />)
// <Tabs tabs={TABS} active={tab} onChange={setTab} label="Secciones del panel" />
//
// La línea gris de abajo es una sombra interior (no un borde) para que la línea de la pestaña activa
// quede encima sin márgenes negativos: así la fila no se desborda ni hace aparecer una barra de scroll.
function Tabs({ tabs, active, onChange, label }) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="mb-4 flex gap-1 overflow-x-auto shadow-[inset_0_-1px_0_var(--color-gray-200)] [scrollbar-width:none]"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon
        const selected = tab.id === active
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.id)}
            className={`flex shrink-0 items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap ${
              selected
                ? 'border-primary text-primary'
                : 'border-transparent text-gray-600 hover:border-gray-300 hover:text-gray-900'
            }`}
          >
            {Icon && <Icon className="size-4" aria-hidden="true" />}
            {tab.label}
            {tab.badge}
          </button>
        )
      })}
    </div>
  )
}

export default Tabs
