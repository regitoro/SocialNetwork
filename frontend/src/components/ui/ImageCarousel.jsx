import { useEffect, useImperativeHandle, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import ImageViewer from './ImageViewer.jsx'

// Proporción del carrusel (ancho / alto), como Instagram: la de la primera imagen, limitada entre 4:5 (vertical)
// y 1.91:1 (horizontal). Mientras carga la primera imagen se usa cuadrado.
const MIN_RATIO = 4 / 5
const MAX_RATIO = 1.91
const DEFAULT_RATIO = 1

const clampRatio = (ratio) => Math.min(MAX_RATIO, Math.max(MIN_RATIO, ratio))

// Flechas: solo con mouse (pointer-fine) y al pasar el cursor o con el foco dentro; en celular se desliza
const ARROW_CLASS =
  'absolute top-1/2 hidden -translate-y-1/2 items-center justify-center rounded-full bg-white/90 p-1.5 text-neutral-800  transition-opacity hover:bg-white focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-primary pointer-fine:flex opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'

// Carrusel de imágenes reutilizable (posts con 2 o más imágenes, galería del Marketplace...).
// - Una imagen a la vez; en celular se desliza con el dedo (CSS scroll-snap, sin librerías).
// - Flechas a los lados (se ocultan en los extremos), puntos abajo y contador "2/4" (solo con 2 o más).
// - Con el foco en el carrusel, ← y → cambian de imagen. Al hacer clic en una imagen se abre ImageViewer en ella.
// Props:
// - images: [{ id, url }]
// - alt: texto alternativo base ("Foto del producto" → "Foto del producto, imagen 2 de 4")
// - fit: 'cover' (recorta, por defecto) | 'contain' (muestra la imagen completa con fondo gris)
// - ratio: proporción fija (ancho / alto). Sin ella se usa la de la primera imagen (limitada, ver arriba).
// - onIndexChange(index): avisa cuándo cambia la imagen visible (p. ej. para resaltar una miniatura)
// - ref: expone goTo(index) para cambiar de imagen desde fuera (miniaturas)
// - children: contenido encima del carrusel (p. ej. la etiqueta "Vendido"), posicionado con absolute
function ImageCarousel({ images, alt = 'Imagen', fit = 'cover', ratio, onIndexChange, ref, children }) {
  const trackRef = useRef(null)
  const [current, setCurrent] = useState(0)
  const [measuredRatio, setMeasuredRatio] = useState(null)
  const [viewerIndex, setViewerIndex] = useState(null)
  const total = images.length
  const hasMany = total > 1

  const goTo = (index) => {
    const track = trackRef.current
    if (!track) return
    const target = Math.min(total - 1, Math.max(0, index))
    track.scrollTo({ left: target * track.clientWidth, behavior: 'smooth' })
  }
  useImperativeHandle(ref, () => ({ goTo }))

  // La imagen visible se calcula con la posición del scroll (sirve igual para el dedo, las flechas y el teclado)
  const handleScroll = () => {
    const track = trackRef.current
    if (!track || track.clientWidth === 0) return
    const index = Math.round(track.scrollLeft / track.clientWidth)
    if (index !== current) setCurrent(index)
  }

  useEffect(() => {
    onIndexChange?.(current)
  }, [current, onIndexChange])

  const handleKeyDown = (event) => {
    if (!hasMany) return
    if (event.key === 'ArrowLeft') {
      event.preventDefault() // si no, el navegador también mueve el scroll unos píxeles
      goTo(current - 1)
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      goTo(current + 1)
    }
  }

  const handleFirstLoad = (event) => {
    const { naturalWidth, naturalHeight } = event.currentTarget
    if (naturalWidth && naturalHeight) setMeasuredRatio(clampRatio(naturalWidth / naturalHeight))
  }

  if (total === 0) return null
  const aspectRatio = ratio ?? measuredRatio ?? DEFAULT_RATIO

  return (
    <>
      <div
        role="region"
        aria-roledescription="carrusel"
        aria-label={hasMany ? `${alt}: ${total} imágenes` : alt}
        tabIndex={hasMany ? 0 : undefined}
        onKeyDown={handleKeyDown}
        className="group relative overflow-hidden rounded-[var(--radius-card)] bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        style={{ aspectRatio }}
      >
        <div
          ref={trackRef}
          onScroll={handleScroll}
          className="flex size-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {images.map((image, index) => (
            <button
              key={image.id}
              type="button"
              tabIndex={-1} // el foco va al carrusel (las flechas del teclado); el clic sigue funcionando
              onClick={() => setViewerIndex(index)}
              aria-label={`Ver ${alt.toLowerCase()} ${index + 1} de ${total} en grande`}
              className="block size-full shrink-0 snap-center snap-always cursor-zoom-in"
            >
              <img
                src={image.url}
                alt={hasMany ? `${alt}, imagen ${index + 1} de ${total}` : alt}
                loading={index === 0 ? undefined : 'lazy'}
                draggable={false}
                onLoad={index === 0 ? handleFirstLoad : undefined}
                className={`size-full ${fit === 'contain' ? 'object-contain' : 'object-cover'}`}
              />
            </button>
          ))}
        </div>

        {hasMany && (
          <>
            {current > 0 && (
              <button type="button" onClick={() => goTo(current - 1)} aria-label="Imagen anterior" className={`${ARROW_CLASS} left-2`}>
                <ChevronLeft className="size-5" aria-hidden="true" />
              </button>
            )}
            {current < total - 1 && (
              <button type="button" onClick={() => goTo(current + 1)} aria-label="Imagen siguiente" className={`${ARROW_CLASS} right-2`}>
                <ChevronRight className="size-5" aria-hidden="true" />
              </button>
            )}

            <span
              aria-live="polite"
              className="pointer-events-none absolute top-2.5 right-2.5 rounded-full bg-black/70 px-2 py-0.5 text-xs font-semibold text-white"
            >
              {current + 1}/{total}
            </span>

            {/* Fondo oscuro translúcido: los puntos se ven igual sobre imágenes claras o el fondo gris */}
            <div
              className="pointer-events-none absolute bottom-2.5 left-1/2 flex -translate-x-1/2 gap-1.5 rounded-full bg-black/40 px-2 py-1"
              aria-hidden="true"
            >
              {images.map((image, index) => (
                <span
                  key={image.id}
                  className={`size-1.5 rounded-full transition-colors ${index === current ? 'bg-white' : 'bg-white/45'}`}
                />
              ))}
            </div>
          </>
        )}

        {children}
      </div>

      {/* Fuera del carrusel: así las teclas del visor no llegan al onKeyDown del carrusel */}
      {viewerIndex !== null && (
        <ImageViewer images={images} startIndex={viewerIndex} onClose={() => setViewerIndex(null)} />
      )}
    </>
  )
}

export default ImageCarousel
