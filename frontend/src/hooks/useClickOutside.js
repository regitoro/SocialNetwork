import { useEffect } from 'react'

// Llama a onOutside cuando se hace clic fuera de ref o se presiona Escape.
// enabled: solo escucha mientras sea true (por ejemplo, cuando el menú está abierto).
export function useClickOutside(ref, onOutside, enabled = true) {
  useEffect(() => {
    if (!enabled) return

    const handlePointer = (event) => {
      if (ref.current && !ref.current.contains(event.target)) onOutside()
    }
    const handleKey = (event) => {
      if (event.key === 'Escape') onOutside()
    }

    document.addEventListener('mousedown', handlePointer)
    document.addEventListener('touchstart', handlePointer)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handlePointer)
      document.removeEventListener('touchstart', handlePointer)
      document.removeEventListener('keydown', handleKey)
    }
  }, [ref, onOutside, enabled])
}
