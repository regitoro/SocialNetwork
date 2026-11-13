import { useRef } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { ALLOWED_IMAGE_TYPES } from '../../constants/posts.js'

// Selección de imágenes del composer. Trabaja con useImageSelection (ver PostComposer):
// - <ImagePicker>: el botón con icono que abre el selector de archivos del sistema.
// - <ImagePreviews>: las miniaturas con su botón ✕ y los mensajes de validación.

export function ImagePicker({ selection, max, disabled = false }) {
  const inputRef = useRef(null)
  const full = selection.images.length >= max

  const handleChange = (event) => {
    selection.add(event.target.files)
    event.target.value = '' // permite volver a elegir el mismo archivo después de quitarlo
  }

  return (
    <>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={disabled || full}
        aria-label={full ? `Ya agregaste ${max} imágenes` : 'Agregar imágenes'}
        title={full ? `Máximo ${max} imágenes` : 'Agregar imágenes'}
        className="rounded-full p-2 text-primary hover:bg-primary-light disabled:cursor-not-allowed disabled:opacity-40"
      >
        <ImagePlus className="size-5" aria-hidden="true" />
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={ALLOWED_IMAGE_TYPES.join(',')}
        multiple
        hidden
        onChange={handleChange}
      />
    </>
  )
}

export function ImagePreviews({ selection, disabled = false }) {
  if (selection.images.length === 0 && !selection.error) return null

  return (
    <div className="mt-2">
      {selection.images.length > 0 && (
        <ul className="grid grid-cols-4 gap-2">
          {selection.images.map((image, index) => (
            <li key={image.id} className="relative aspect-square overflow-hidden rounded-lg bg-gray-100">
              <img src={image.url} alt={`Imagen ${index + 1}`} className="size-full object-cover" />
              <button
                type="button"
                onClick={() => selection.remove(image.id)}
                disabled={disabled}
                aria-label={`Quitar imagen ${index + 1}`}
                className="absolute top-1 right-1 rounded-full bg-gray-900/70 p-1 text-white hover:bg-gray-900 disabled:opacity-50"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {selection.error && (
        <p role="alert" className="mt-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-800">
          {selection.error}
        </p>
      )}
    </div>
  )
}
