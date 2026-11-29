const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const sharp = require('sharp');
const { HttpError } = require('./errors');

// ÚNICA capa que sabe DÓNDE y CÓMO se guardan los archivos.
// El resto del código solo conoce el "path" que devuelve saveImage (se guarda en images.image_path)
// y pide la URL con getImageUrl.
//
// Implementación actual: disco local, carpeta backend/uploads/ servida en /uploads.
// Es también el driver de producción (regi-server guarda las imágenes en su disco). Si algún día se usa un servicio
// externo (Cloudinary, S3...), se cambia SOLO este archivo:
// saveImage subiría el buffer, deleteImage lo borraría allá y getImageUrl devolvería su URL.

const UPLOADS_DIR = path.join(__dirname, '..', '..', 'uploads');
const PUBLIC_PATH = '/uploads'; // ruta donde server.js sirve los archivos

const MAX_SIDE = 1600; // px del lado más largo
const WEBP_QUALITY = 80;

// Procesa y guarda una imagen → { path, mime_type, size }
// - Corrige la orientación según el EXIF (fotos de celular) y después ELIMINA todos los metadatos
//   (EXIF, GPS...) por privacidad: sharp no los copia a menos que se le pida.
// - Lado más largo de máximo 1600 px (no agranda imágenes pequeñas).
// - Siempre se guarda como WEBP (más ligero) con un nombre único.
async function saveImage(buffer) {
  let output;
  try {
    output = await sharp(buffer)
      .rotate() // sin argumentos: gira según la orientación EXIF
      .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: WEBP_QUALITY })
      .toBuffer();
  } catch {
    // El archivo dijo ser imagen pero su contenido no lo es (o está dañado)
    throw new HttpError(400, 'Uno de los archivos no es una imagen válida o está dañado');
  }

  await fs.mkdir(UPLOADS_DIR, { recursive: true });
  const fileName = `${crypto.randomUUID()}.webp`;
  await fs.writeFile(path.join(UPLOADS_DIR, fileName), output);

  return { path: fileName, mime_type: 'image/webp', size: output.length };
}

// Borra un archivo guardado. Si ya no existe, no hace nada.
async function deleteImage(imagePath) {
  // basename: nunca se borra nada fuera de uploads/ aunque llegue un path manipulado
  const filePath = path.join(UPLOADS_DIR, path.basename(imagePath));
  try {
    await fs.unlink(filePath);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

// SOLO DESARROLLO (lo usa libs/reset.js): borra todas las imágenes guardadas. Devuelve cuántas borró.
// Con un servicio externo, esto borraría la carpeta del proyecto en desarrollo.
async function deleteAllImages() {
  if ((process.env.NODE_ENV || '').trim() !== 'development') {
    throw new Error('deleteAllImages solo se permite con NODE_ENV=development');
  }
  let files;
  try {
    files = await fs.readdir(UPLOADS_DIR);
  } catch (error) {
    if (error.code === 'ENOENT') return 0; // la carpeta todavía no existe
    throw error;
  }
  await Promise.all(files.map((file) => deleteImage(file)));
  return files.length;
}

// URL pública de una imagen guardada
function getImageUrl(imagePath) {
  const baseUrl = (process.env.PUBLIC_URL || '').trim().replace(/\/+$/, '');
  return `${baseUrl}${PUBLIC_PATH}/${imagePath}`;
}

// Middleware para server.js: sirve los archivos de uploads/.
// Los nombres son únicos y nunca cambian, así que el navegador puede guardarlos en caché mucho tiempo.
function serveUploads() {
  return express.static(UPLOADS_DIR, { maxAge: '30d', immutable: true, index: false });
}

module.exports = {
  saveImage,
  deleteImage,
  deleteAllImages,
  getImageUrl,
  serveUploads,
  PUBLIC_PATH,
  UPLOADS_DIR,
};
