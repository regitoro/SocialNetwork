const { Image, PostImage, Profile, MarketplaceImage, ModerationActionImage } = require('../models');
const storage = require('../libs/storage');

// Dominio media: imágenes reutilizables (posts, avatar, Marketplace y, más adelante, álbumes).
// Este service maneja las FILAS de images; los ARCHIVOS los maneja libs/storage.js.

// --- Avatar (lo usan auth, users y posts para armar sus respuestas) ---

// Include para cargar la imagen del avatar junto con el perfil, sin consultas extra:
// { model: Profile, as: 'profile', include: [avatarInclude()] }
function avatarInclude() {
  return { model: Image, as: 'avatar', attributes: ['image_path'] };
}

// URL del avatar de un perfil cargado con avatarInclude(), o null si no tiene
function getAvatarUrl(profile) {
  return profile?.avatar ? storage.getImageUrl(profile.avatar.image_path) : null;
}

// --- Crear y borrar ---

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

// Borra filas y archivos de las imágenes que ya nadie usa: ni un post, ni un avatar, ni un producto, ni un aviso de
// moderación (moderation_action_images conserva las imágenes del contenido borrado para que el autor las vea).
// Se llama después de quitar algo que tenía imágenes (un post, un avatar, un aviso...).
// transaction (opcional): las filas se borran dentro de ella y los archivos SOLO cuando se confirma
// (afterCommit). Así, si la transacción se deshace, las filas vuelven y sus archivos siguen ahí.
async function deleteImagesIfUnused(imageIds, transaction) {
  const ids = (imageIds || []).filter(Boolean);
  if (ids.length === 0) return;

  // Una tras otra (no Promise.all): dentro de una transacción todas usan la MISMA conexión, y pg no permite
  // mandar una consulta mientras otra sigue en curso (hoy es una advertencia; en pg@9 será un error).
  const inPosts = await PostImage.findAll({ where: { image_id: ids }, attributes: ['image_id'], transaction });
  const asAvatar = await Profile.findAll({ where: { avatar_id: ids }, attributes: ['avatar_id'], transaction });
  const inProducts = await MarketplaceImage.findAll({ where: { image_id: ids }, attributes: ['image_id'], transaction });
  const inNotices = await ModerationActionImage.findAll({ where: { image_id: ids }, attributes: ['image_id'], transaction });
  const used = new Set([
    ...inPosts.map((row) => row.image_id),
    ...asAvatar.map((row) => row.avatar_id),
    ...inProducts.map((row) => row.image_id),
    ...inNotices.map((row) => row.image_id),
  ]);

  const unusedIds = ids.filter((id) => !used.has(id));
  if (unusedIds.length === 0) return;

  const unused = await Image.findAll({ where: { id: unusedIds }, attributes: ['id', 'image_path'], transaction });
  await Image.destroy({ where: { id: unusedIds }, transaction });

  // Primero las filas y después los archivos: si un archivo no se pudiera borrar, solo queda basura en disco,
  // nunca una fila que apunte a un archivo inexistente.
  const deleteFiles = () => deleteFilesQuietly(unused.map((image) => image.image_path));
  if (transaction) transaction.afterCommit(deleteFiles);
  else await deleteFiles();
}

// Borra archivos sin interrumpir el flujo: un error aquí se registra pero no hace fallar la petición
async function deleteFilesQuietly(paths) {
  const results = await Promise.allSettled(paths.map((filePath) => storage.deleteImage(filePath)));
  results
    .filter((result) => result.status === 'rejected')
    .forEach((result) => console.error('No se pudo borrar un archivo de imagen:', result.reason));
}

module.exports = {
  avatarInclude,
  getAvatarUrl,
  createImages,
  discardImageFiles,
  deleteImagesIfUnused,
};
