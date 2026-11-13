const { Op, UniqueConstraintError } = require('sequelize');
const sequelize = require('../libs/sequelize');
const { Level, Post, Like, Comment, User, Role } = require('../models');
const { LEVELS } = require('../libs/levels');
const { ROLES } = require('../libs/roles');
const { HttpError } = require('../libs/errors');

// Límites que también usa el controller para validar
const MAX_POST_CONTENT = 5000;
const MAX_COMMENT_CONTENT = 500;
const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 30;

// Niveles que ve cualquier usuario con sesión. Amigos y Privado solo los ve el autor.
const OPEN_LEVELS = [LEVELS.INSTITUCIONAL];

// Nivel que se usa si POST /posts no manda level_id
const DEFAULT_LEVEL = LEVELS.INSTITUCIONAL;

// --- Visibilidad (las reglas viven solo aquí) ---

// Filtro "where" para consultas de posts: lo que userId tiene permitido ver.
// Requiere incluir el nivel con as: 'level' (ver levelInclude).
function buildVisibilityFilter(userId) {
  return {
    [Op.or]: [
      { '$level.name$': { [Op.in]: OPEN_LEVELS } },
      // TODO: en el nivel Amigos, incluir también a los amigos cuando exista el módulo friends
      { user_id: userId },
    ],
  };
}

// La misma regla que buildVisibilityFilter, pero para un post ya cargado (con su nivel).
function canView(userId, post) {
  // TODO: Amigos → permitir a los amigos del autor cuando exista el módulo friends
  // TODO: posts de grupo (group_id) → permitir solo a los miembros cuando exista el módulo groups
  return post.user_id === userId || OPEN_LEVELS.includes(post.level.name);
}

// 404 (y no 403) para no revelar que el post existe
function assertCanView(userId, post) {
  if (!post || !canView(userId, post)) {
    throw new HttpError(404, 'Publicación no encontrada');
  }
}

function isAdmin(user) {
  return user.role === ROLES.ADMINISTRADOR;
}

// --- Consultas reutilizables ---

// Se crean con funciones (y no como constantes) porque Sequelize puede modificar los objetos de include
const levelInclude = () => ({ model: Level, as: 'level', attributes: ['name'] });
const authorInclude = () => ({
  model: User,
  as: 'author',
  attributes: ['id', 'username'],
  include: [{ model: Role, as: 'role', attributes: ['name'] }],
});

// Contadores calculados en la MISMA consulta del post (subconsultas), sin una consulta extra por post (N+1).
// "Post" es el alias que Sequelize le da a la tabla posts en el SQL generado.
function postAttributes(userId) {
  const me = sequelize.escape(userId);
  return {
    include: [
      [
        sequelize.literal('(SELECT COUNT(*)::int FROM likes WHERE likes.post_id = "Post"."id")'),
        'likes_count',
      ],
      [
        sequelize.literal('(SELECT COUNT(*)::int FROM comments WHERE comments.post_id = "Post"."id")'),
        'comments_count',
      ],
      [
        sequelize.literal(
          `EXISTS (SELECT 1 FROM likes WHERE likes.post_id = "Post"."id" AND likes.user_id = ${me})`
        ),
        'liked_by_me',
      ],
    ],
  };
}

function pageSize(limit) {
  return Math.min(limit || DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
}

// Se pide un registro de más para saber si hay otra página sin hacer un COUNT
function paginate(rows, limit, format) {
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  return {
    items: page.map(format),
    nextCursor: hasMore ? page[page.length - 1].id : null,
  };
}

// --- Formatos de respuesta (únicos) ---

function formatAuthor(user) {
  return {
    id: user.id,
    username: user.username,
    role: user.role ? user.role.name : null,
  };
}

function formatPost(post) {
  return {
    id: post.id,
    content: post.content,
    level: post.level.name,
    author: formatAuthor(post.author),
    likes_count: post.get('likes_count'),
    comments_count: post.get('comments_count'),
    liked_by_me: post.get('liked_by_me'),
    // Al crear, created_at y updated_at son iguales; solo cambian si se edita el post
    is_edited: post.updatedAt.getTime() !== post.createdAt.getTime(),
    created_at: post.createdAt,
  };
}

function formatComment(comment) {
  return {
    id: comment.id,
    post_id: comment.post_id,
    content: comment.content,
    author: formatAuthor(comment.author),
    created_at: comment.createdAt,
  };
}

// Post completo (autor, nivel y contadores) visto por userId, ya formateado
async function findFormattedPost(userId, postId) {
  const post = await Post.findByPk(postId, {
    attributes: postAttributes(userId),
    include: [authorInclude(), levelInclude()],
  });
  return formatPost(post);
}

// Post "ligero" (solo con su nivel) para revisar permisos. Lanza 404 si no lo puede ver.
async function getViewablePost(userId, postId) {
  const post = await Post.findByPk(postId, { include: [levelInclude()] });
  assertCanView(userId, post);
  return post;
}

async function assertLevelExists(levelId) {
  const level = await Level.findByPk(levelId);
  if (!level) {
    throw new HttpError(400, 'El nivel de visibilidad no existe');
  }
  return level;
}

// --- Niveles ---

async function getLevels() {
  const levels = await Level.findAll({ attributes: ['id', 'name'], order: [['id', 'ASC']] });
  return levels.map((level) => ({ id: level.id, name: level.name }));
}

// --- Posts ---

// Paginación por cursor: posts con id < cursor, del más nuevo al más viejo
async function getFeed(userId, { cursor, limit } = {}) {
  const size = pageSize(limit);
  const where = {
    group_id: null, // el feed general no muestra posts de grupos
    ...buildVisibilityFilter(userId),
  };
  if (cursor) where.id = { [Op.lt]: cursor };

  const rows = await Post.findAll({
    where,
    attributes: postAttributes(userId),
    include: [authorInclude(), levelInclude()],
    order: [['id', 'DESC']],
    limit: size + 1,
    subQuery: false,
  });

  const { items, nextCursor } = paginate(rows, size, formatPost);
  return { posts: items, nextCursor };
}

// content ya viene validado por el controller (obligatorio por ahora, máximo MAX_POST_CONTENT).
// Cuando existan imágenes, content podrá ser null si el post trae al menos una.
async function createPost(userId, { content, level_id }) {
  const level = level_id
    ? await assertLevelExists(level_id)
    : await Level.findOne({ where: { name: DEFAULT_LEVEL } });
  if (!level) {
    throw new HttpError(500, `No existe el nivel ${DEFAULT_LEVEL}. Ejecuta "npm run seed"`);
  }

  const post = await Post.create({ user_id: userId, content, level_id: level.id });
  return findFormattedPost(userId, post.id);
}

async function updatePost(userId, postId, { content, level_id }) {
  const post = await getViewablePost(userId, postId);
  if (post.user_id !== userId) {
    throw new HttpError(403, 'Solo el autor puede editar esta publicación');
  }

  const changes = {};
  if (content !== undefined) changes.content = content;
  if (level_id !== undefined) {
    await assertLevelExists(level_id);
    changes.level_id = level_id;
  }

  // Sequelize solo guarda (y cambia updated_at) si algo cambió de verdad
  await post.update(changes);
  return findFormattedPost(userId, postId);
}

async function deletePost(user, postId) {
  const post = await getViewablePost(user.id, postId);
  if (post.user_id !== user.id && !isAdmin(user)) {
    throw new HttpError(403, 'No tienes permiso para eliminar esta publicación');
  }
  await post.destroy(); // los likes y comentarios se borran en cascada
}

// --- Likes ---

async function toggleLike(userId, postId) {
  await getViewablePost(userId, postId);

  const where = { user_id: userId, post_id: postId };
  const removed = await Like.destroy({ where });
  let liked = false;

  if (!removed) {
    try {
      await Like.create(where);
    } catch (error) {
      // Doble clic muy rápido: otra petición ya creó el like, así que el resultado es el mismo
      if (!(error instanceof UniqueConstraintError)) throw error;
    }
    liked = true;
    // TODO: notificar al autor (si quien da like no es el autor)
  }

  const likes_count = await Like.count({ where: { post_id: postId } });
  return { liked, likes_count };
}

// --- Comentarios ---

// Del más antiguo al más nuevo: comentarios con id > cursor
async function getComments(userId, postId, { cursor, limit } = {}) {
  await getViewablePost(userId, postId);

  const size = pageSize(limit);
  const where = { post_id: postId };
  if (cursor) where.id = { [Op.gt]: cursor };

  const rows = await Comment.findAll({
    where,
    include: [authorInclude()],
    order: [['id', 'ASC']],
    limit: size + 1,
  });

  const { items, nextCursor } = paginate(rows, size, formatComment);
  return { comments: items, nextCursor };
}

// Total real de comentarios del post, para que el frontend actualice su contador
function countComments(postId) {
  return Comment.count({ where: { post_id: postId } });
}

// content ya viene validado por el controller (máximo MAX_COMMENT_CONTENT)
// Devuelve { comment, comments_count }
async function addComment(userId, postId, content) {
  await getViewablePost(userId, postId);

  const { id } = await Comment.create({ user_id: userId, post_id: postId, content });
  // TODO: notificar al autor (si quien comenta no es el autor)

  const comment = await Comment.findByPk(id, { include: [authorInclude()] });
  return { comment: formatComment(comment), comments_count: await countComments(postId) };
}

// Puede borrar: el autor del comentario, el autor del post o un Administrador
// Devuelve { comments_count } del post después de borrar
async function deleteComment(user, commentId) {
  const comment = await Comment.findByPk(commentId, {
    include: [{ model: Post, as: 'post', include: [levelInclude()] }],
  });
  if (!comment) {
    throw new HttpError(404, 'Comentario no encontrado');
  }
  assertCanView(user.id, comment.post);

  const allowed =
    comment.user_id === user.id || comment.post.user_id === user.id || isAdmin(user);
  if (!allowed) {
    throw new HttpError(403, 'No tienes permiso para eliminar este comentario');
  }
  await comment.destroy();
  return { comments_count: await countComments(comment.post_id) };
}

module.exports = {
  MAX_POST_CONTENT,
  MAX_COMMENT_CONTENT,
  getLevels,
  getFeed,
  createPost,
  updatePost,
  deletePost,
  toggleLike,
  getComments,
  addComment,
  deleteComment,
};
