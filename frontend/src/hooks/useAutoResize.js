import { useLayoutEffect } from 'react'

// Hace que un <textarea> crezca con el texto (hasta maxHeight; después aparece scroll).
// Uso: const ref = useRef(null); useAutoResize(ref, value)
export function useAutoResize(ref, value, maxHeight = 400) {
  useLayoutEffect(() => {
    const textarea = ref.current
    if (!textarea) return
    textarea.style.height = 'auto' // primero se encoge para medir bien al borrar texto
    textarea.style.height = `${Math.min(textarea.scrollHeight, maxHeight)}px`
    textarea.style.overflowY = textarea.scrollHeight > maxHeight ? 'auto' : 'hidden'
  }, [ref, value, maxHeight])
}
