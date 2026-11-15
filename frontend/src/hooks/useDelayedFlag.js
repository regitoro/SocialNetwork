import { useEffect, useState } from 'react'

// Devuelve true solo si flag lleva al menos `delay` ms en true.
// Sirve para no mostrar indicadores de carga que aparecerían y desaparecerían al instante (parpadeo)
// cuando el servidor responde rápido: const showSkeleton = useDelayedFlag(loading, 250)
export function useDelayedFlag(flag, delay = 250) {
  const [delayed, setDelayed] = useState(false)

  useEffect(() => {
    if (!flag) return
    const timer = setTimeout(() => setDelayed(true), delay)
    return () => {
      clearTimeout(timer)
      setDelayed(false)
    }
  }, [flag, delay])

  return flag && delayed
}
