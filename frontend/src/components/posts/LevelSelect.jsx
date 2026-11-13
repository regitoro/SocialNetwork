import { ChevronDown } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.jsx'
import { useLevels } from '../../hooks/useLevels.js'
import { getLevelDisplay } from '../../constants/levels.js'

// Selector del nivel de visibilidad. Trabaja con el NOMBRE del nivel (value / onChange).
// Solo muestra los niveles que el backend permite a tu rol (GET /posts/levels).
// El nivel Amigos se muestra como "Todos (cuenta pública)" o "Amigos" según tu privacidad.
// value null = todavía no hay nivel elegido (mientras cargan los niveles).
function LevelSelect({ value, onChange, disabled = false }) {
  const { user } = useAuth()
  const { levels, error } = useLevels()
  const isPrivate = user.profile?.is_private

  const names = levels.map((level) => level.name)
  // Al editar un post viejo, su nivel puede no estar entre los permitidos: se muestra igual
  if (value && !names.includes(value)) names.push(value)

  const display = value ? getLevelDisplay(value, isPrivate) : null
  const Icon = display?.icon

  return (
    <label className="relative inline-flex items-center" title={error || display?.hint}>
      <span className="sr-only">Visibilidad</span>
      {Icon && (
        <Icon className="pointer-events-none absolute left-2.5 size-4 text-gray-500" aria-hidden="true" />
      )}
      <select
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled || names.length === 0}
        className="appearance-none rounded-full border border-gray-200 bg-gray-50 py-1.5 pr-8 pl-8 text-sm text-gray-700 outline-none hover:bg-gray-100 focus:ring-2 focus:ring-primary/30 disabled:opacity-60"
      >
        {names.length === 0 && <option value="">{error ? 'Sin niveles' : 'Cargando...'}</option>}
        {names.map((name) => (
          <option key={name} value={name}>
            {getLevelDisplay(name, isPrivate).label}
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
