import { useEffect, useRef } from 'react'

// Llama a callback cuando el elemento "centinela" (al final de la lista) entra en pantalla.
// Uso: const sentinelRef = useInfiniteScroll(loadMore, { enabled: hasMore && !loading })
//      <div ref={sentinelRef} />
// enabled: apágalo mientras carga, si hay error o si ya no hay más páginas.
// rootMargin: empieza a cargar un poco antes de llegar al final.
export function useInfiniteScroll(callback, { enabled = true, rootMargin = '400px' } = {}) {
  const sentinelRef = useRef(null)

  // Siempre la versión más reciente del callback, sin volver a crear el observer en cada render
  const callbackRef = useRef(callback)
  useEffect(() => {
    callbackRef.current = callback
  })

  useEffect(() => {
    const node = sentinelRef.current
    if (!enabled || !node) return

    // Al volver a activarse (por ejemplo, al terminar de cargar una página) el observer se crea de nuevo
    // y, si el centinela sigue visible porque la página era corta, vuelve a disparar.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) callbackRef.current()
      },
      { rootMargin },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [enabled, rootMargin])

  return sentinelRef
}
