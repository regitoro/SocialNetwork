import { useEffect, useState } from 'react'

// Devuelve value, pero solo cuando deja de cambiar durante delay ms.
// Ej.: la búsqueda no consulta al servidor en cada tecla, sino 300 ms después de que dejas de escribir.
export function useDebounce(value, delay = 300) {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer) // si value cambia antes, se cancela y empieza de nuevo
  }, [value, delay])

  return debounced
}
