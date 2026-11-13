const { Image, PostImage, Profile } = require('../models');
const storage = require('../libs/storage');

// Dominio media: imágenes reutilizables (posts, avatar y, más adelante, álbumes y Marketplace).
// Este service maneja las FILAS de images; los ARCHIVOS los maneja libs/storage.js.

// Guarda los archivos recibidos por multer (req.files) y crea sus filas en images.
// Devuelve las imágenes creadas en el mismo orden que files.
// transaction: la de quien la llama (ej. crear un post). Si algo falla aquí, se borran los archivos ya
// guardados; si falla DESPUÉS (la transacción de quien llama), este debe usar discardImageFiles.
async function createImages(userId, files, transaction) {
  const saved = [];
  try {
    // Uno por uno: sharp usa bastante memoria y CPU por imagen
    for (const file of files) {
      saved.push(await storage.saveImage(file.buffer));
    }
    return await Image.bulkCreate(
      saved.map((file) => ({
        user_id: userId,
        image_path: file.path,
        mime_type: file.mime_type,
        size: file.size,
      })),
      { transaction, returning: true }
    );
  } catch (error) {
    await deleteFilesQuietly(saved.map((file) => file.path));
    throw error;
  }
}

// Borra los archivos de imágenes cuyas filas ya no existen (ej. la transacción se deshizo)
async function discardImageFiles(images) {
  await deleteFilesQuietly(images.map((image) => image.image_path));
}

// Borra filas y archivos de las imágenes que ya nadie usa.
// Se llama después de borrar algo que tenía imágenes (un post, un avatar...).
async function deleteImagesIfUnused(imageIds) {
  if (!imageIds || imageIds.length === 0) return;

  const [inPosts, asAvatar] = await Promise.all([
    PostImage.findAll({ where: { image_id: imageIds }, attributes: ['image_id'] }),
    Profile.findAll({ where: { avatar_id: imageIds }, attributes: ['avatar_id'] }),
    // TODO: revisar también marketplace_images cuando exista el Marketplace
  ]);
  const used = new Set([
    ...inPosts.map((row) => row.image_id),
    ...asAvatar.map((row) => row.avatar_id),
  ]);

  const unusedIds = imageIds.filter((id) => !used.has(id));
  if (unusedIds.length === 0) return;

  const unused = await Image.findAll({ where: { id: unusedIds }, attributes: ['id', 'image_path'] });
  await Image.destroy({ where: { id: unusedIds } });
  // Primero las filas y después los archivos: si un archivo no se pudiera borrar, solo queda basura en disco,
  // nunca una fila que apunte a un archivo inexistente.
  await deleteFilesQuietly(unused.map((image) => image.image_path));
}

// Borra archivos sin interrumpir el flujo: un error aquí se registra pero no hace fallar la petición
async function deleteFilesQuietly(paths) {
  const results = await Promise.allSettled(paths.map((filePath) => storage.deleteImage(filePath)));
  results
    .filter((result) => result.status === 'rejected')
    .forEach((result) => console.error('No se pudo borrar un archivo de imagen:', result.reason));
}

module.exports = { createImages, discardImageFiles, deleteImagesIfUnused };
