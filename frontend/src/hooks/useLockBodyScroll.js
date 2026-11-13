import { useEffect } from 'react'

// Mientras locked sea true, la página de fondo no hace scroll (modales, menú lateral en móvil).
export function useLockBodyScroll(locked) {
  useEffect(() => {
    if (!locked) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [locked])
}
