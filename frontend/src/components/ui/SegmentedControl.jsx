import { useId } from 'react'
import { motion } from 'framer-motion'

// Control segmentado (ver DESIGN.md → Filtros y pestañas): contenedor en píldora y una píldora #2A2D35 que se
// DESLIZA hasta la opción elegida (framer-motion layoutId con un spring suave; con "reducir movimiento" salta).
// options: [{ id, label, icon?, badge? }]  (icon: componente de lucide-react; badge: nodo extra, ej. <CountBadge />)
// <SegmentedControl options={FILTERS} value={filter} onChange={setFilter} label="Filtrar publicaciones" />
// size: sm (filtros dentro de una card) | md. Si no caben, el control se desplaza horizontalmente.
const SPRING = { type: 'spring', stiffness: 520, damping: 40, mass: 0.9 }

function SegmentedControl({ options, value, onChange, label, size = 'md', className = '' }) {
  const pillId = useId() // un layoutId por control: dos controles en la misma página no comparten píldora

  return (
    <div className={`max-w-full overflow-x-auto [scrollbar-width:none] ${className}`}>
      <div
        role="tablist"
        aria-label={label}
        className="inline-flex items-center gap-0.5 rounded-full border border-line bg-white/[0.04] p-1"
      >
        {options.map((option) => {
          const Icon = option.icon
          const selected = option.id === value
          return (
            <button
              key={option.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onChange(option.id)}
              className={`relative flex shrink-0 items-center gap-1.5 rounded-full font-medium whitespace-nowrap transition-colors duration-200 ${
                size === 'sm' ? 'h-7 px-3 text-[13px]' : 'h-8 px-3.5 text-sm'
              } ${selected ? 'text-white' : 'text-gray-500 hover:text-gray-800'}`}
            >
              {selected && (
                <motion.span
                  layoutId={pillId}
                  transition={SPRING}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full bg-pill shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_1px_2px_rgb(0_0_0/0.4)]"
                />
              )}
              <span className="relative flex items-center gap-1.5">
                {Icon && <Icon className="size-4" aria-hidden="true" />}
                {option.label}
                {option.badge}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export default SegmentedControl
