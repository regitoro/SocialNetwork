import { useEffect } from 'react'

// Capa que se abre ENCIMA de otra (ej. ImageViewer, en un portal): mientras está abierta, sus clics y su Escape son
// suyos y no cierran lo que está debajo (un Modal, un menú). <div data-top-layer>...</div>
export const TOP_LAYER_ATTRIBUTE = 'data-top-layer'
const TOP_LAYER_SELECTOR = `[${TOP_LAYER_ATTRIBUTE}]`

// ¿Hay una capa superior abierta que no contiene a ref? (entonces el evento es de esa capa)
const topLayerAbove = (ref) => {
  const layer = document.querySelector(TOP_LAYER_SELECTOR)
  return Boolean(layer) && !layer.contains(ref.current)
}

// Llama a onOutside cuando se hace clic fuera de ref o se presiona Escape (salvo si hay una capa superior abierta,
// ver TOP_LAYER_ATTRIBUTE).
// enabled: solo escucha mientras sea true (por ejemplo, cuando el menú está abierto).
export function useClickOutside(ref, onOutside, enabled = true) {
  useEffect(() => {
    if (!enabled) return

    const handlePointer = (event) => {
      if (!ref.current || ref.current.contains(event.target)) return
      if (event.target.closest?.(TOP_LAYER_SELECTOR) && topLayerAbove(ref)) return
      onOutside()
    }
    const handleKey = (event) => {
      if (event.key === 'Escape' && !topLayerAbove(ref)) onOutside()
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
