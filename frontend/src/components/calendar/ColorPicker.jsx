import { Check, Loader2 } from 'lucide-react'

// Selector de color con círculos (sin selector libre): solo se puede elegir uno de `colors`.
// <ColorPicker label="Color" colors={['#2563EB', ...]} names={{ '#2563EB': 'Azul' }} value={color} onChange={setColor} />
// colors null = las paletas todavía se están cargando (useCalendarColors).
function ColorPicker({ label, colors, names, value, onChange, error }) {
  if (error) return <p className="text-xs text-red-600">No se pudieron cargar los colores. {error}</p>
  if (!colors) {
    return (
      <p className="flex items-center gap-2 text-xs text-gray-500">
        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
        Cargando colores...
      </p>
    )
  }

  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {colors.map((color) => {
        const selected = color === value
        const name = names?.[color] ?? color
        return (
          <button
            key={color}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={name}
            title={name}
            onClick={() => onChange(color)}
            style={{ backgroundColor: color }}
            className={`flex size-7 shrink-0 items-center justify-center rounded-full ring-offset-2 ring-offset-surface transition-transform focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
              selected ? 'ring-2 ring-gray-900' : 'hover:scale-110'
            }`}
          >
            {selected && <Check className="size-4 text-white" aria-hidden="true" />}
          </button>
        )
      })}
    </div>
  )
}

export default ColorPicker
