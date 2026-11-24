import { useCallback, useEffect, useRef, useState } from 'react'
import { compressImages } from '../utils/compressImage.js'
import { validateImageFile } from '../utils/imageValidation.js'

// Imágenes elegidas antes de subirlas: valida tipo, tamaño y cantidad, y crea las miniaturas.
// Cada imagen: { id, file, url } — url es una URL temporal (URL.createObjectURL) que apunta al archivo
// en la memoria del navegador. Hay que liberarla (revokeObjectURL) cuando ya no se usa.
// prepareFiles(): comprime las elegidas (compressImage) justo antes de subirlas → Promise<File[]>.
// → { images, error, add, remove, clear, prepareFiles }
export function useImageSelection(max) {
  const [images, setImages] = useState([])
  const [error, setError] = useState('')

  // Para liberar las URLs que queden al desmontar el componente
  const imagesRef = useRef(images)
  useEffect(() => {
    imagesRef.current = images
  }, [images])
  useEffect(() => () => imagesRef.current.forEach((image) => URL.revokeObjectURL(image.url)), [])

  // fileList: lo que da <input type="file" multiple>. Agrega las válidas y explica las que no.
  const add = useCallback(
    (fileList) => {
      const problems = []
      let accepted = []

      for (const file of Array.from(fileList)) {
        const problem = validateImageFile(file)
        if (problem) problems.push(problem)
        else accepted.push(file)
      }

      const room = max - images.length
      if (accepted.length > room) {
        problems.push(`Puedes agregar máximo ${max} imágenes por publicación.`)
        accepted = accepted.slice(0, Math.max(room, 0))
      }

      // Las URLs se crean aquí (no dentro de setImages) para no crearlas dos veces en modo estricto
      const added = accepted.map((file) => ({ id: crypto.randomUUID(), file, url: URL.createObjectURL(file) }))
      if (added.length > 0) setImages((prev) => [...prev, ...added])
      setError(problems.join(' '))
    },
    [images.length, max],
  )

  const remove = useCallback((id) => {
    setImages((prev) => {
      const removed = prev.find((image) => image.id === id)
      if (removed) URL.revokeObjectURL(removed.url)
      return prev.filter((image) => image.id !== id)
    })
    setError('')
  }, [])

  // Después de publicar: se liberan todas las URLs
  const clear = useCallback(() => {
    setImages((prev) => {
      prev.forEach((image) => URL.revokeObjectURL(image.url))
      return []
    })
    setError('')
  }, [])

  const prepareFiles = useCallback(() => compressImages(images.map((image) => image.file)), [images])

  return { images, error, add, remove, clear, prepareFiles }
}
