import { useCallback, useEffect, useState } from 'react'
import * as sportsApi from '../api/sports.js'
import { getErrorMessage } from '../api/axios.js'

// Canchas de Deportes. includeInactive: también las inactivas (solo sirve para los responsables; el backend se las
// da solo a ellos). → { courts, loading, error, reload, setCourts }
// setCourts: para reflejar un cambio (crear, renombrar, activar) sin volver a pedir la lista.
export function useCourts({ includeInactive = false } = {}) {
  const [courts, setCourts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    sportsApi.getCourts({ includeInactive }).then(
      (list) => {
        if (cancelled) return
        setCourts(list)
        setError('')
        setLoading(false)
      },
      (err) => {
        if (cancelled) return
        setError(getErrorMessage(err))
        setLoading(false)
      },
    )
    return () => {
      cancelled = true
    }
  }, [includeInactive, reloadKey])

  const reload = useCallback(() => setReloadKey((key) => key + 1), [])
  return { courts, loading, error, reload, setCourts }
}
