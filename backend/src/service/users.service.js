const { Op } = require('sequelize');
const sequelize = require('../libs/sequelize');
const { User, Role, Profile } = require('../models');
const { HttpError } = require('../libs/errors');
const authService = require('./auth.service');
const mediaService = require('./media.service');
const postsService = require('./posts.service');

// Límites que también usa el controller para validar
const MIN_SEARCH_LENGTH = 2;
const MAX_SEARCH_LENGTH = 100;
const MAX_SEARCH_RESULTS = 10;
const MAX_BIO = 300;

// Rol y perfil (con avatar) en la misma consulta
const userIncludes = () => [
  { model: Role, as: 'role', attributes: ['name'] },
  {
    model: Profile,
    as: 'profile',
    attributes: ['bio', 'birthdate', 'is_private'],
    include: [mediaService.avatarInclude()],
  },
];

// Formato corto de un usuario (resultados de búsqueda, más adelante listas de amigos...)
function formatUserSummary(user) {
  return {
    id: user.id,
    username: user.username,
    role: user.role ? user.role.name : null,
    avatar_url: mediaService.getAvatarUrl(user.profile),
  };
}

// Usuario ACTIVO por username o 404. Un usuario suspendido se trata como inexistente.
async function findActiveByUsername(username) {
  const user = await User.findOne({ where: { username, is_active: true }, include: userIncludes() });
  if (!user) {
    throw new HttpError(404, 'Usuario no encontrado');
  }
  return user;
}

// En ILIKE, % y _ son comodines: se escapan para buscar el texto tal cual
function escapeLike(text) {
  return text.replace(/[\\%_]/g, (char) => `\\${char}`);
}

// --- Búsqueda y perfil público ---

// Usuarios activos cuyo username contiene q (sin distinguir mayúsculas).
// Primero los que EMPIEZAN con q, después el resto; dentro de cada grupo, en orden alfabético.
async function searchUsers(q) {
  const pattern = escapeLike(q);
  const startsWith = sequelize.escape(`${pattern}%`);
  const users = await User.findAll({
    where: { is_active: true, username: { [Op.iLike]: `%${pattern}%` } },
    include: userIncludes(),
    order: [
      [sequelize.literal(`CASE WHEN "User"."username" ILIKE ${startsWith} THEN 0 ELSE 1 END`), 'ASC'],
      ['username', 'ASC'],
    ],
    limit: MAX_SEARCH_RESULTS,
  });
  return users.map(formatUserSummary);
}

// Perfil público. posts_count cuenta solo lo que viewer puede ver; birthdate solo en tu propio perfil.
async function getProfile(viewer, username) {
  const user = await findActiveByUsername(username);
  const isMe = user.id === viewer.id;

  return {
    ...formatUserSummary(user),
    bio: user.profile ? user.profile.bio : null,
    is_private: user.profile ? user.profile.is_private : true,
    created_at: user.createdAt,
    posts_count: await postsService.countVisiblePosts(viewer, user.id),
    is_me: isMe,
    ...(isMe && { birthdate: user.profile ? user.profile.birthdate : null }),
  };
}

// Posts de un usuario: misma función (y mismas reglas de visibilidad) que el feed general
async function getUserPosts(viewer, username, { cursor, limit } = {}) {
  const user = await findActiveByUsername(username);
  return postsService.getPosts(viewer, { authorId: user.id, cursor, limit });
}

// --- Mi cuenta (todas devuelven el usuario actualizado, mismo formato que /auth/me) ---

async function findOrCreateProfile(userId, transaction) {
  const [profile] = await Profile.findOrCreate({ where: { user_id: userId }, transaction });
  return profile;
}

// changes: { bio?, birthdate? } ya validados (null = borrar el dato)
async function updateMe(userId, changes) {
  const profile = await findOrCreateProfile(userId);
  await profile.update(changes);
  return authService.getMe(userId);
}

// Cambia la privacidad de la cuenta.
// Afecta al momento a TODOS sus posts de nivel Amigos (la visibilidad no se guarda en el post).
async function updatePrivacy(userId, isPrivate) {
  const profile = await findOrCreateProfile(userId);
  await profile.update({ is_private: isPrivate });
  return authService.getMe(userId);
}

// file: la imagen que recibió multer. Crea la imagen nueva, la pone como avatar y borra la anterior,
// todo en una transacción (el archivo viejo se borra solo cuando la transacción se confirma).
async function setAvatar(userId, file) {
  let images = [];
  try {
    await sequelize.transaction(async (transaction) => {
      const profile = await findOrCreateProfile(userId, transaction);
      const previousId = profile.avatar_id;
      images = await mediaService.createImages(userId, [file], transaction);
      await profile.update({ avatar_id: images[0].id }, { transaction });
      await mediaService.deleteImagesIfUnused([previousId], transaction);
    });
  } catch (error) {
    // La transacción deshizo las filas, pero el archivo nuevo ya estaba en disco: se borra
    await mediaService.discardImageFiles(images);
    throw error;
  }
  return authService.getMe(userId);
}

async function removeAvatar(userId) {
  await sequelize.transaction(async (transaction) => {
    const profile = await findOrCreateProfile(userId, transaction);
    const previousId = profile.avatar_id;
    if (!previousId) return;
    await profile.update({ avatar_id: null }, { transaction });
    await mediaService.deleteImagesIfUnused([previousId], transaction);
  });
  return authService.getMe(userId);
}

module.exports = {
  MIN_SEARCH_LENGTH,
  MAX_SEARCH_LENGTH,
  MAX_BIO,
  searchUsers,
  getProfile,
  getUserPosts,
  updateMe,
  updatePrivacy,
  setAvatar,
  removeAvatar,
};
