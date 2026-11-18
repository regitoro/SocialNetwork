import { useCallback, useEffect, useState } from 'react'
import { getErrorMessage } from '../api/axios.js'

// Pide UNA página (paginación por número de página) cada vez que cambian los parámetros.
// Lo usan las tablas del panel de administración (usuarios y reportes).
// - fetchPage(params, { signal }) debe ser estable (una función de api/, no una creada en cada render).
// - Mientras llega la nueva página se sigue mostrando la anterior (la lista no "salta"); loading indica que se espera.
// - Si los parámetros cambian antes de que responda, la petición anterior se cancela.
// - updateData(fn) cambia los datos ya cargados sin volver a pedirlos (ej. reemplazar una fila).
// const { data, loading, error, retry, updateData } = usePageQuery(adminApi.getUsers, { q, page })
export function usePageQuery(fetchPage, params) {
  const [reloadKey, setReloadKey] = useState(0)
  const paramsKey = JSON.stringify(params)
  const requestKey = `${paramsKey}#${reloadKey}`
  // key: de qué petición es lo guardado. Si no coincide con requestKey, la petición actual sigue en curso.
  const [loaded, setLoaded] = useState({ key: null, data: null, error: '' })

  useEffect(() => {
    const controller = new AbortController()
    fetchPage(JSON.parse(paramsKey), { signal: controller.signal }).then(
      (data) => setLoaded({ key: requestKey, data, error: '' }),
      (err) => {
        if (controller.signal.aborted) return // la canceló una petición más nueva
        setLoaded((prev) => ({ ...prev, key: requestKey, error: getErrorMessage(err) }))
      },
    )
    return () => controller.abort()
  }, [fetchPage, paramsKey, requestKey])

  const updateData = useCallback((change) => {
    setLoaded((prev) => ({ ...prev, data: prev.data && change(prev.data) }))
  }, [])

  const retry = useCallback(() => setReloadKey((key) => key + 1), [])

  const isCurrent = loaded.key === requestKey
  return {
    data: loaded.data,
    loading: !isCurrent,
    error: isCurrent ? loaded.error : '',
    retry,
    updateData,
  }
}
