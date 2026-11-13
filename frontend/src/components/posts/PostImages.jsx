import { useState } from 'react'
import ImageViewer from '../ui/ImageViewer.jsx'

// Distribución según la cantidad de imágenes:
// 1 → completa | 2 → dos columnas | 3 → una grande a la izquierda y dos chicas | 4 → cuadrícula 2×2
const GRID_BY_COUNT = {
  2: 'grid-cols-2 aspect-[2/1]',
  3: 'grid-cols-2 grid-rows-2 aspect-[4/3]',
  4: 'grid-cols-2 grid-rows-2 aspect-square',
}

// Cuadrícula de imágenes de un post. Al hacer clic se abre el visor en esa imagen.
function PostImages({ images }) {
  const [viewerIndex, setViewerIndex] = useState(null)
  if (!images || images.length === 0) return null

  const count = images.length
  const single = count === 1

  return (
    <>
      <div
        className={`overflow-hidden rounded-xl border border-gray-100 bg-gray-100 ${
          single ? '' : `grid gap-1 ${GRID_BY_COUNT[count] ?? GRID_BY_COUNT[4]}`
        }`}
      >
        {images.map((image, index) => (
          <button
            key={image.id}
            type="button"
            onClick={() => setViewerIndex(index)}
            aria-label={`Ver imagen ${index + 1} de ${count}`}
            // w-full: un <button> no se estira solo aunque sea "block"; sin esto las fotos verticales quedan angostas
            className={`block w-full cursor-zoom-in overflow-hidden focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset focus-visible:outline-none ${
              count === 3 && index === 0 ? 'row-span-2' : ''
            }`}
          >
            <img
              src={image.url}
              alt=""
              loading="lazy"
              className={`w-full object-cover transition-opacity hover:opacity-95 ${
                single ? 'h-auto max-h-[32rem]' : 'h-full'
              }`}
            />
          </button>
        ))}
      </div>

      {viewerIndex !== null && (
        <ImageViewer images={images} startIndex={viewerIndex} onClose={() => setViewerIndex(null)} />
      )}
    </>
  )
}

export default PostImages
