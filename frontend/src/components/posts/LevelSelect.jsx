import { ChevronDown } from 'lucide-react'
import { useLevels } from '../../hooks/useLevels.js'
import { getLevelInfo } from '../../constants/levels.js'

// Selector del nivel de visibilidad. Trabaja con el NOMBRE del nivel (value / onChange);
// los niveles se cargan de /posts/levels (una sola vez para toda la app, ver useLevels).
function LevelSelect({ value, onChange, disabled = false }) {
  const { levels, error } = useLevels()
  const { icon: Icon, hint } = getLevelInfo(value)
  // Mientras cargan, se muestra al menos el valor actual
  const options = levels.length > 0 ? levels : [{ id: 0, name: value }]

  return (
    <label className="relative inline-flex items-center" title={error || hint}>
      <span className="sr-only">Visibilidad</span>
      <Icon className="pointer-events-none absolute left-2.5 size-4 text-gray-500" aria-hidden="true" />
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled || levels.length === 0}
        className="appearance-none rounded-full border border-gray-200 bg-gray-50 py-1.5 pr-8 pl-8 text-sm text-gray-700 outline-none hover:bg-gray-100 focus:ring-2 focus:ring-primary/30 disabled:opacity-60"
      >
        {options.map((level) => (
          <option key={level.name} value={level.name}>
            {level.name}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-2.5 size-4 text-gray-500"
        aria-hidden="true"
      />
    </label>
  )
}

export default LevelSelect
