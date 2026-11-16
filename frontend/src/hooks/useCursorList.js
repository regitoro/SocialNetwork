import { useCallback, useEffect, useRef, useState } from 'react'
import { getErrorMessage } from '../api/axios.js'

// Lista paginada por cursor genérica (amigos, solicitudes...). useFeed hace lo mismo pero con las acciones
// propias de los posts (likes, comentarios...).
// fetchPage({ cursor }) → Promise<{ nextCursor, ...}>; itemsKey: nombre del arreglo en la respuesta
// (ej. 'friends' o 'requests'). fetchPage debe ser estable (useCallback): si cambia, se empieza de cero.
export function useCursorList(fetchPage, itemsKey) {
  const [items, setItems] = useState([])
  const [nextCursor, setNextCursor] = useState(null)
  const [hasMore, setHasMore] = useState(true)
  const [loading, setLoading] = useState(true) // la primera página se pide al montar
  const [error, setError] = useState('')
  const loadingRef = useRef(true) // evita pedir la misma página dos veces

  const applyPage = useCallback(
    (data) => {
      setItems((prev) => {
        const known = new Set(prev.map((item) => item.id))
        return [...prev, ...data[itemsKey].filter((item) => !known.has(item.id))]
      })
      setNextCursor(data.nextCursor)
      setHasMore(data.nextCursor !== null)
      loadingRef.current = false
      setLoading(false)
    },
    [itemsKey],
  )

  const applyError = useCallback((err) => {
    setError(getErrorMessage(err))
    loadingRef.current = false
    setLoading(false)
  }, [])

  useEffect(() => {
    let cancelled = false
    loadingRef.current = true
    fetchPage({}).then(
      (data) => !cancelled && applyPage(data),
      (err) => !cancelled && applyError(err),
    )
    return () => {
      cancelled = true
    }
  }, [fetchPage, applyPage, applyError])

  // Siguiente página (también sirve para "Reintentar")
  const loadMore = useCallback(() => {
    if (loadingRef.current || !hasMore) return
    loadingRef.current = true
    setLoading(true)
    setError('')
    fetchPage({ cursor: nextCursor ?? undefined }).then(applyPage, applyError)
  }, [fetchPage, nextCursor, hasMore, applyPage, applyError])

  // Vuelve a pedir la primera página EN SILENCIO: no vacía la lista ni muestra "cargando";
  // cuando llega la respuesta, reemplaza los elementos. Si falla, se queda lo que había.
  // (Ej. al volver a una pestaña que ya estaba cargada, para traer los cambios sin parpadeos.)
  const refresh = useCallback(() => {
    if (loadingRef.current) return
    loadingRef.current = true
    fetchPage({}).then(
      (data) => {
        setItems(data[itemsKey])
        setNextCursor(data.nextCursor)
        setHasMore(data.nextCursor !== null)
        setError('')
        loadingRef.current = false
      },
      () => {
        loadingRef.current = false
      },
    )
  }, [fetchPage, itemsKey])

  // Quita un elemento sin recargar (ej. después de aceptar una solicitud)
  const removeItem = useCallback((id) => {
    setItems((prev) => prev.filter((item) => item.id !== id))
  }, [])

  return {
    items,
    loading,
    error,
    hasMore,
    isEmpty: !loading && !error && !hasMore && items.length === 0,
    loadMore,
    refresh,
    removeItem,
    setItems, // para cambios que llegan de fuera (ej. una notificación nueva por Socket.IO)
  }
}
