import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useLockBodyScroll } from '../../hooks/useLockBodyScroll.js'

// Visor de imágenes a pantalla completa (reutilizable: posts, perfil, Marketplace...).
// Se monta solo cuando está abierto:
//   {viewerIndex !== null && <ImageViewer images={imgs} startIndex={viewerIndex} onClose={...} />}
// images: [{ id, url }]. Navegación: flechas, teclado (← → Esc), deslizar en celular y tocar fuera para cerrar.
function ImageViewer({ images, startIndex = 0, onClose }) {
  const [index, setIndex] = useState(startIndex)
  const closeRef = useRef(null)
  const touchStartX = useRef(null)
  const total = images.length
  const hasMany = total > 1

  // Da la vuelta: después de la última sigue la primera
  const show = useCallback((next) => setIndex((next + total) % total), [total])
  const prev = useCallback(() => show(index - 1), [show, index])
  const next = useCallback(() => show(index + 1), [show, index])

  useLockBodyScroll(true)

  useEffect(() => {
    closeRef.current?.focus()
  }, [])

  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === 'Escape') onClose()
      else if (event.key === 'ArrowLeft' && hasMany) prev()
      else if (event.key === 'ArrowRight' && hasMany) next()
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [onClose, prev, next, hasMany])

  // Solo cierra si el clic fue en el fondo, no en la imagen ni en los botones
  const handleBackdropClick = (event) => {
    if (event.target === event.currentTarget) onClose()
  }

  // Deslizar en celular: más de 50 px a un lado cambia de imagen
  const handleTouchStart = (event) => {
    touchStartX.current = event.touches[0].clientX
  }
  const handleTouchEnd = (event) => {
    if (touchStartX.current === null || !hasMany) return
    const deltaX = event.changedTouches[0].clientX - touchStartX.current
    if (deltaX > 50) prev()
    else if (deltaX < -50) next()
    touchStartX.current = null
  }

  const ARROW_CLASS =
    'absolute top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-2 text-white hover:bg-white/25 sm:p-3'

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      // Capa superior: sus clics y su Escape no cierran el Modal que pueda estar debajo (useClickOutside)
      data-top-layer=""
      aria-label={`Imagen ${index + 1} de ${total}`}
      onClick={handleBackdropClick}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 sm:p-12"
    >
      <img
        key={images[index].id}
        src={images[index].url}
        alt={`Imagen ${index + 1} de ${total}`}
        className="max-h-full max-w-full rounded-lg object-contain shadow-[var(--shadow-modal)]"
      />

      {hasMany && (
        <span className="absolute top-4 left-1/2 -translate-x-1/2 rounded-full bg-black/50 px-3 py-1 text-sm font-medium text-white">
          {index + 1} / {total}
        </span>
      )}

      <button
        ref={closeRef}
        type="button"
        onClick={onClose}
        aria-label="Cerrar visor"
        className="absolute top-3 right-3 rounded-full bg-white/10 p-2 text-white hover:bg-white/25"
      >
        <X className="size-6" aria-hidden="true" />
      </button>

      {hasMany && (
        <>
          <button type="button" onClick={prev} aria-label="Imagen anterior" className={`${ARROW_CLASS} left-2 sm:left-4`}>
            <ChevronLeft className="size-6" aria-hidden="true" />
          </button>
          <button type="button" onClick={next} aria-label="Imagen siguiente" className={`${ARROW_CLASS} right-2 sm:right-4`}>
            <ChevronRight className="size-6" aria-hidden="true" />
          </button>
        </>
      )}
    </div>,
    document.body,
  )
}

export default ImageViewer
