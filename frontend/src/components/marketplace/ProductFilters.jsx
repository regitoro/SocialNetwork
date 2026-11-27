import { useEffect, useId, useState } from 'react'
import { MAX_PRICE, SORT_OPTIONS } from '../../constants/marketplace.js'
import { useDebounce } from '../../hooks/useDebounce.js'
import Switch from '../ui/Switch.jsx'

const INPUT_CLASS =
  'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none placeholder:text-gray-400 focus:border-primary focus:ring-2 focus:ring-primary/20'

// Panel de filtros de "Explorar" (/marketplace): rango de precio, orden y "Mostrar vendidos".
// values: { minPrice, maxPrice, sort, includeSold } (los de la URL). onChange(cambios): los aplica a la URL
// (estable: useCallback).
// El rango de precio se aplica 400 ms después de dejar de escribir (no en cada tecla).
function ProductFilters({ values, onChange }) {
  const ids = { min: useId(), max: useId(), sort: useId() }
  const [minPrice, setMinPrice] = useState(values.minPrice)
  const [maxPrice, setMaxPrice] = useState(values.maxPrice)
  const debouncedMin = useDebounce(minPrice, 400)
  const debouncedMax = useDebounce(maxPrice, 400)
  const isInvalid = (min, max) => min !== '' && max !== '' && Number(min) > Number(max)
  const rangeInvalid = isInvalid(minPrice, maxPrice)
  const debouncedInvalid = isInvalid(debouncedMin, debouncedMax)

  // Solo se manda a la URL un rango válido y que cambió de verdad (onChange debe ser estable)
  const { minPrice: urlMin, maxPrice: urlMax } = values
  useEffect(() => {
    if (debouncedInvalid) return
    if (debouncedMin !== urlMin || debouncedMax !== urlMax) {
      onChange({ minPrice: debouncedMin, maxPrice: debouncedMax })
    }
  }, [debouncedMin, debouncedMax, debouncedInvalid, urlMin, urlMax, onChange])

  return (
    <div className="space-y-5 rounded-xl border border-gray-200 bg-surface p-4 shadow-sm">
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-gray-900">Precio (MXN)</legend>
        <div className="flex items-center gap-2">
          <label htmlFor={ids.min} className="sr-only">
            Precio mínimo
          </label>
          <input
            id={ids.min}
            type="number"
            inputMode="decimal"
            min="0"
            max={MAX_PRICE}
            step="0.01"
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
            placeholder="Mínimo"
            className={INPUT_CLASS}
          />
          <span className="text-gray-400" aria-hidden="true">
            –
          </span>
          <label htmlFor={ids.max} className="sr-only">
            Precio máximo
          </label>
          <input
            id={ids.max}
            type="number"
            inputMode="decimal"
            min="0"
            max={MAX_PRICE}
            step="0.01"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder="Máximo"
            className={INPUT_CLASS}
          />
        </div>
        {rangeInvalid && <p className="mt-1 text-xs text-red-600">El mínimo no puede ser mayor que el máximo.</p>}
      </fieldset>

      <div>
        <label htmlFor={ids.sort} className="mb-2 block text-sm font-semibold text-gray-900">
          Ordenar por
        </label>
        <select id={ids.sort} value={values.sort} onChange={(e) => onChange({ sort: e.target.value })} className={INPUT_CLASS}>
          {SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <Switch
        label="Mostrar vendidos"
        description="Incluye los productos que ya no están disponibles."
        checked={values.includeSold}
        onChange={(includeSold) => onChange({ includeSold })}
      />
    </div>
  )
}

export default ProductFilters
