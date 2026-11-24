import { useEffect, useState } from 'react'
import * as marketplaceApi from '../api/marketplace.js'
import { getErrorMessage } from '../api/axios.js'

// Categorías del Marketplace (GET /marketplace/categories). Son iguales para todos y casi nunca cambian: se piden
// UNA vez y se comparten (filtros de /marketplace y formulario de producto), como useCalendarColors.
let request = null // promesa compartida
let loaded = null // ya cargadas (para no parpadear al montar otro componente)

// → { categories: [{ id, name }], error }  (lista vacía mientras carga)
export function useMarketplaceCategories() {
  const [categories, setCategories] = useState(loaded ?? [])
  const [error, setError] = useState('')

  useEffect(() => {
    if (loaded) return
    let cancelled = false
    if (!request) request = marketplaceApi.getCategories()
    request.then(
      (data) => {
        loaded = data
        if (!cancelled) setCategories(data)
      },
      (err) => {
        request = null // permite reintentar la próxima vez
        if (!cancelled) setError(getErrorMessage(err))
      },
    )
    return () => {
      cancelled = true
    }
  }, [])

  return { categories, error }
}
