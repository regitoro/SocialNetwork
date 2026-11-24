import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_SIZE, MAX_IMAGE_SIZE_MB } from '../constants/posts.js'

// Reglas al elegir una imagen (tipo y tamaño máximo de selección). El backend vuelve a validar (libs/upload.js).
// El tamaño aquí es mayor que el del backend porque la imagen se comprime antes de subirla (compressImage).
// → mensaje de error, o null si el archivo es válido
export function validateImageFile(file) {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return `"${file.name}" no es una imagen JPEG, PNG o WEBP.`
  }
  if (file.size > MAX_IMAGE_SIZE) {
    const sizeMb = (file.size / 1024 / 1024).toFixed(1)
    return `"${file.name}" pesa ${sizeMb} MB y el máximo es ${MAX_IMAGE_SIZE_MB} MB por imagen.`
  }
  return null
}

// Para el atributo accept de <input type="file">
export const IMAGE_ACCEPT = ALLOWED_IMAGE_TYPES.join(',')
