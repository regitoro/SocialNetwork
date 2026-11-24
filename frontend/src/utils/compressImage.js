// Comprime una imagen en el navegador ANTES de subirla: así una foto de celular de 8-12 MB llega al servidor
// pesando unos cientos de KB. El backend la vuelve a procesar con sharp (WEBP, 1600 px, sin EXIF).
// - Lado más largo de máximo COMPRESS_MAX_SIDE px (igual que el backend: subir más píxeles no serviría de nada).
// - WEBP con calidad COMPRESS_QUALITY (conserva la transparencia de los PNG). Si el navegador no sabe crear WEBP
//   (Safari viejo), JPEG con fondo blanco.
// - La orientación se corrige con imageOrientation: 'from-image' (las fotos de celular guardan el giro en el EXIF).
// - Si algo falla (un formato que el navegador no puede leer, poca memoria...) devuelve el archivo ORIGINAL:
//   el backend lo acepta hasta 15 MB y lo procesa igual.

export const COMPRESS_MAX_SIDE = 1600
export const COMPRESS_QUALITY = 0.85

function canvasToBlob(canvas, type) {
  return new Promise((resolve) => canvas.toBlob(resolve, type, COMPRESS_QUALITY))
}

// "foto.HEIC.png" → "foto.HEIC.webp"
function renameWithExtension(name, type) {
  const extension = type === 'image/webp' ? 'webp' : 'jpg'
  const base = name.includes('.') ? name.slice(0, name.lastIndexOf('.')) : name
  return `${base || 'imagen'}.${extension}`
}

// file: File de un <input type="file">. → Promise<File> (comprimido, o el original si no se pudo o no convenía)
export async function compressImage(file) {
  let bitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const scale = Math.min(1, COMPRESS_MAX_SIDE / Math.max(bitmap.width, bitmap.height))
    const width = Math.round(bitmap.width * scale)
    const height = Math.round(bitmap.height * scale)

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    context.drawImage(bitmap, 0, 0, width, height)

    let blob = await canvasToBlob(canvas, 'image/webp')
    // Un navegador que no soporta WEBP devuelve PNG (o nada): se usa JPEG, que no tiene transparencia → fondo blanco
    if (!blob || blob.type !== 'image/webp') {
      context.globalCompositeOperation = 'destination-over'
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, width, height)
      blob = await canvasToBlob(canvas, 'image/jpeg')
    }
    if (!blob) return file

    // Una imagen chica que ya venía optimizada puede crecer al recomprimirla: entonces se sube la original
    if (scale === 1 && blob.size >= file.size) return file

    return new File([blob], renameWithExtension(file.name, blob.type), { type: blob.type, lastModified: file.lastModified })
  } catch {
    return file
  } finally {
    bitmap?.close()
  }
}

// Comprime varias, UNA POR UNA (en paralelo, 4 fotos de 12 MP ocuparían cientos de MB de memoria en un
// celular). → Promise<File[]> en el mismo orden
export async function compressImages(files) {
  const result = []
  for (const file of files) result.push(await compressImage(file))
  return result
}
