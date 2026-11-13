import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_SIZE, MAX_IMAGE_SIZE_MB } from '../constants/posts.js'

// Mismas reglas que el backend (libs/upload.js). Solo para avisar ANTES de subir: el backend vuelve a validar.
// → mensaje de error, o null si el archivo es válido
export function validateImageFile(file) {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return `"${file.name}" no es una imagen JPEG, PNG o WEBP.`
  }
  if (file.size > MAX_IMAGE_SIZE) {
    return `"${file.name}" pesa más de ${MAX_IMAGE_SIZE_MB} MB.`
  }
  return null
}

// Para el atributo accept de <input type="file">
export const IMAGE_ACCEPT = ALLOWED_IMAGE_TYPES.join(',')
