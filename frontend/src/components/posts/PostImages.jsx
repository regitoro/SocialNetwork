import { useState } from 'react'
import ImageCarousel from '../ui/ImageCarousel.jsx'
import ImageViewer from '../ui/ImageViewer.jsx'

// Imágenes de un post. Con una sola imagen se muestra completa; con 2 o más, en un carrusel como Instagram
// (ImageCarousel). Al hacer clic se abre el visor en esa imagen.
function PostImages({ images }) {
  const [viewerOpen, setViewerOpen] = useState(false)
  if (!images || images.length === 0) return null

  if (images.length > 1) return <ImageCarousel images={images} alt="Imagen de la publicación" />

  return (
    <>
      <div className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-gray-100">
        <button
          type="button"
          onClick={() => setViewerOpen(true)}
          aria-label="Ver imagen en grande"
          // w-full: un <button> no se estira solo aunque sea "block"; sin esto las fotos verticales quedan angostas
          className="block w-full cursor-zoom-in overflow-hidden focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset focus-visible:outline-none"
        >
          <img
            src={images[0].url}
            alt=""
            loading="lazy"
            className="h-auto max-h-[32rem] w-full object-cover transition-opacity hover:opacity-95"
          />
        </button>
      </div>

      {viewerOpen && <ImageViewer images={images} startIndex={0} onClose={() => setViewerOpen(false)} />}
    </>
  )
}

export default PostImages
