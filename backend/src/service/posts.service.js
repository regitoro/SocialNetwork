const { Op, QueryTypes } = require('sequelize');
const sequelize = require('../libs/sequelize');
const { Level, Post, Like, Comment, User, Role, Profile, PostImage, Image, UserGroup } = require('../models');
const { LEVELS, getAllowedLevels, getDefaultLevel, canUseLevel } = require('../libs/levels');
const { ROLES } = require('../libs/roles');
const { areFriendsSql } = require('../libs/friendship');
const { activeMemberSql } = require('../libs/groups');
const { NOTIFICATION_TYPES } = require('../libs/notificationTypes');
const { HttpError } = require('../libs/errors');
const { getImageUrl } = require('../libs/storage');
const mediaService = require('./media.service');
const notificationsService = require('./notifications.service');
const groupsService = require('./groups.service');

// Límites que también usa el controller para validar
const MAX_POST_CONTENT = 5000;
const MAX_COMMENT_CONTENT = 500;
const MAX_POST_IMAGES = 4;
const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 30;

// Conteo de comentarios visibles (autor activo). Se completa con "AND c.post_id = ...".
const ACTIVE_COMMENTS_COUNT_SQL =
  'SELECT COUNT(*)::int FROM comments AS c JOIN users AS cu ON cu.id = c.user_id WHERE cu.is_active = true';

// --- Visibilidad (las reglas viven solo aquí) ---
// - Institucional: cualquier usuario con sesión.
// - Amigos: si la cuenta del autor es pública, cualquier usuario con sesión;
//           si es privada, solo el autor y sus amigos (solicitud aceptada).
// - Privado: solo el autor.
// Se calcula al momento con la privacidad ACTUAL del autor (no se guarda en el post).
// Publicaciones de GRUPO (group_id con valor): el nivel no importa; las ven los miembros activos del grupo y el
// Administrador de la plataforma (como moderador). Es la misma regla que can_view_content de getGroupPermissions.
// En TODOS los casos el autor debe estar activo: lo de una cuenta suspendida no lo ve nadie (ni un Administrador);
// se conserva en la BD y vuelve a verse si se reactiva la cuenta.

// Filtro "where" para consultas de posts: lo que viewer ({ id, role }) tiene permitido ver.
// Requiere incluir el nivel (levelInclude) y el autor con su perfil (authorInclude).
// "Post" es el alias de la tabla posts en el SQL que genera Sequelize.
function buildVisibilityFilter(viewer) {
  const userId = viewer.id;
  return {
    '$author.is_active$': true,
    [Op.or]: [
      // Muro general: según el nivel
      {
        group_id: null,
        [Op.or]: [
          { '$level.name$': LEVELS.INSTITUCIONAL },
          { '$level.name$': LEVELS.AMIGOS, '$author.profile.is_private$': false },
          // Amigos de una cuenta privada: subconsulta EXISTS en la misma consulta (sin una consulta por post)
          {
            [Op.and]: [
              { '$level.name$': LEVELS.AMIGOS },
              sequelize.literal(areFriendsSql('"Post"."user_id"', userId)),
            ],
          },
          { user_id: userId }, // el autor siempre ve lo suyo
        ],
      },
      // Grupos: el Administrador de la plataforma ve todos; los demás, solo los de sus grupos activos
      isAdmin(viewer)
        ? { group_id: { [Op.ne]: null } }
        : {
            [Op.and]: [
              { group_id: { [Op.ne]: null } },
              sequelize.literal(activeMemberSql('"Post"."group_id"', userId)),
            ],
          },
    ],
  };
}

// Atributos calculados para cargar UN post y revisar su visibilidad con canView, en la misma consulta:
// - author_is_friend: ¿el autor es amigo de userId? (nivel Amigos de cuentas privadas)
// - is_group_member: ¿userId es miembro activo del grupo del post? (false si no es de grupo)
// tableAlias: alias del post en el SQL ("Post" si es la consulta principal, "post" si va incluido).
function viewAttributes(userId, tableAlias = 'Post') {
  return [
    [sequelize.literal(areFriendsSql(`"${tableAlias}"."user_id"`, userId)), 'author_is_friend'],
    [sequelize.literal(activeMemberSql(`"${tableAlias}"."group_id"`, userId)), 'is_group_member'],
  ];
}

// La misma regla que buildVisibilityFilter, pero para un post ya cargado con viewAttributes
// (con nivel y autor con perfil).
function canView(viewer, post) {
  const userId = viewer.id;
  if (!post.author?.is_active) return false;
  if (post.group_id) return isAdmin(viewer) || post.get('is_group_member') === true;
  if (post.user_id === userId) return true;
  if (post.level.name === LEVELS.INSTITUCIONAL) return true;
  if (post.level.name === LEVELS.AMIGOS) {
    return post.author?.profile?.is_private === false || post.get('author_is_friend') === true;
  }
  return false;
}

// 403 si el rol no puede publicar con ese nivel (la regla vive en libs/levels.js)
function assertCanUseLevel(user, level) {
  if (!canUseLevel(user.role, level.name)) {
    const allowed = getAllowedLevels(user.role).join(', ');
    throw new HttpError(
      403,
      `Tu rol (${user.role}) no puede publicar con el nivel ${level.name}. Niveles permitidos: ${allowed}`
    );
  }
}

// 404 (y no 403) para no revelar que el post existe
function assertCanView(viewer, post) {
  if (!post || !canView(viewer, post)) {
    throw new HttpError(404, 'Publicación no encontrada');
  }
}

// Dar like y comentar en un post de grupo: solo sus miembros activos (can_post). El Administrador de la plataforma
// lo ve como moderador, pero no participa. post: cargado con viewAttributes (getViewablePost).
function assertCanInteract(post) {
  if (post.group_id && post.get('is_group_member') !== true) {
    throw new HttpError(403, 'Solo los miembros del grupo pueden reaccionar y comentar');
  }
}

function isAdmin(user) {
  return user.role === ROLES.ADMINISTRADOR;
}

// --- Consultas reutilizables ---

// Se crean con funciones (y no como constantes) porque Sequelize puede modificar los objetos de include
const levelInclude = () => ({ model: Level, as: 'level', attributes: ['name'] });
// Grupo del post (null en el muro general), para formatPost
const groupInclude = () => ({ model: UserGroup, as: 'group', attributes: ['id', 'name'] });
const authorInclude = () => ({
  model: User,
  as: 'author',
  attributes: ['id', 'username', 'is_active'], // is_active: visibilidad (no se devuelve en author)
  include: [
    { model: Role, as: 'role', attributes: ['name'] },
    // is_private se usa para la visibilidad del nivel Amigos (y se devuelve en author)
    // avatar: para author.avatar_url, en la misma consulta (sin una consulta extra por post)
    { model: Profile, as: 'profile', attributes: ['is_private'], include: [mediaService.avatarInclude()] },
  ],
});

// Contadores calculados en la MISMA consulta del post (subconsultas), sin una consulta extra por post (N+1).
// "Post" es el alias que Sequelize le da a la tabla posts en el SQL generado.
// comments_count solo cuenta comentarios de autores activos (los de cuentas suspendidas no se ven).
// can_interact: ¿userId puede dar like y comentar? Muro general → sí (si lo ve); grupo → solo sus miembros activos
// (misma regla que assertCanInteract y can_post de getGroupPermissions; el Administrador no miembro solo lo ve).
function postAttributes(userId) {
  const me = sequelize.escape(userId);
  return {
    include: [
      [
        sequelize.literal('(SELECT COUNT(*)::int FROM likes WHERE likes.post_id = "Post"."id")'),
        'likes_count',
      ],
      [
        sequelize.literal(`(${ACTIVE_COMMENTS_COUNT_SQL} AND c.post_id = "Post"."id")`),
        'comments_count',
      ],
      [
        sequelize.literal(
          `EXISTS (SELECT 1 FROM likes WHERE likes.post_id = "Post"."id" AND likes.user_id = ${me})`
        ),
        'liked_by_me',
      ],
      [
        sequelize.literal(`("Post"."group_id" IS NULL OR ${activeMemberSql('"Post"."group_id"', userId)})`),
        'can_interact',
      ],
    ],
  };
}

function pageSize(limit) {
  return Math.min(limit || DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
}

// Se pide un registro de más para saber si hay otra página sin hacer un COUNT
function paginate(rows, limit) {
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  return { page, nextCursor: hasMore ? page[page.length - 1].id : null };
}

// Imágenes de VARIOS posts con UNA sola consulta → Map(postId → [{ id, url }]) en orden de subida.
// (Incluirlas en la consulta del feed duplicaría filas y rompería el LIMIT de la paginación.)
async function loadImagesByPost(postIds) {
  const byPost = new Map(postIds.map((id) => [id, []]));
  if (postIds.length === 0) return byPost;

  const rows = await PostImage.findAll({
    where: { post_id: postIds },
    attributes: ['post_id'],
    include: [{ model: Image, as: 'image', attributes: ['id', 'image_path'] }],
    order: [['id', 'ASC']], // id de post_images = orden en que se subieron
  });
  rows.forEach((row) => {
    byPost.get(row.post_id).push({ id: row.image.id, url: getImageUrl(row.image.image_path) });
  });
  return byPost;
}

// --- Formatos de respuesta (únicos) ---

function formatAuthor(user) {
  return {
    id: user.id,
    username: user.username,
    role: user.role ? user.role.name : null,
    is_private: user.profile ? user.profile.is_private : null,
    avatar_url: mediaService.getAvatarUrl(user.profile),
  };
}

// images: [{ id, url }] ya cargadas con loadImagesByPost
function formatPost(post, images = []) {
  return {
    id: post.id,
    content: post.content, // null si el post solo tiene imágenes
    images,
    level: post.level.name,
    // Los posts de grupo nunca son "Oficiales" (su nivel se ignora). El frontend lo muestra como "Oficial"
    is_official: !post.group_id && post.level.name === LEVELS.INSTITUCIONAL,
    group: post.group ? { id: post.group.id, name: post.group.name } : null, // requiere groupInclude
    author: formatAuthor(post.author),
    likes_count: post.get('likes_count'),
    comments_count: post.get('comments_count'),
    liked_by_me: post.get('liked_by_me'),
    can_interact: post.get('can_interact'), // false: el frontend deshabilita el like y los comentarios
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

// Post completo (autor, nivel, contadores e imágenes) visto por userId, ya formateado
async function findFormattedPost(userId, postId) {
  const post = await Post.findByPk(postId, {
    attributes: postAttributes(userId),
    include: [authorInclude(), levelInclude(), groupInclude()],
  });
  const imagesByPost = await loadImagesByPost([post.id]);
  return formatPost(post, imagesByPost.get(post.id));
}

// Post "ligero" (nivel y autor, sin contadores) para revisar permisos. Lanza 404 si viewer no lo puede ver.
async function getViewablePost(viewer, postId) {
  const post = await Post.findByPk(postId, {
    attributes: { include: viewAttributes(viewer.id) },
    include: [levelInclude(), authorInclude()],
  });
  assertCanView(viewer, post);
  return post;
}

// Comentario con su post (nivel y autor) y su autor, si userId lo puede ver: el post debe ser visible y el
// autor del comentario debe estar activo (los de cuentas suspendidas no se muestran). Si no, 404.
async function getViewableComment(viewer, commentId) {
  const comment = await Comment.findByPk(commentId, {
    include: [
      {
        model: Post,
        as: 'post',
        attributes: { include: viewAttributes(viewer.id, 'post') },
        include: [levelInclude(), authorInclude()],
      },
      { model: User, as: 'author', attributes: ['id', 'username', 'is_active'] },
    ],
  });
  if (!comment || !comment.author.is_active) {
    throw new HttpError(404, 'Comentario no encontrado');
  }
  assertCanView(viewer, comment.post);
  return comment;
}

// Un Administrador puede borrar CUALQUIER post o comentario, aunque ya no lo vea (p. ej. un post reportado que
// después se cambió a Privado o cuyo autor fue suspendido). Los demás solo lo que pueden ver.
async function findPostToDelete(user, postId) {
  if (!isAdmin(user)) return getViewablePost(user, postId);
  const post = await Post.findByPk(postId);
  if (!post) throw new HttpError(404, 'Publicación no encontrada');
  return post;
}

async function findCommentToDelete(user, commentId) {
  if (!isAdmin(user)) return getViewableComment(user, commentId);
  const comment = await Comment.findByPk(commentId, { include: [{ model: Post, as: 'post', attributes: ['id', 'user_id'] }] });
  if (!comment) throw new HttpError(404, 'Comentario no encontrado');
  return comment;
}

async function canDeletePost(user, post) {
  if (post.user_id === user.id || isAdmin(user)) return true;
  if (!post.group_id) return false;
  // Borrar publicaciones del grupo es parte de gestionarlo (admins del grupo)
  const { permissions } = await groupsService.loadGroupContext(user, post.group_id);
  return permissions.can_manage_members;
}

async function assertLevelExists(levelId) {
  const level = await Level.findByPk(levelId);
  if (!level) {
    throw new HttpError(400, 'El nivel de visibilidad no existe');
  }
  return level;
}

// --- Niveles ---

// Solo los niveles que puede usar el rol del usuario, y cuál es su nivel por defecto
async function getLevels(user) {
  const levels = await Level.findAll({
    where: { name: getAllowedLevels(user.role) },
    attributes: ['id', 'name'],
    order: [['id', 'ASC']],
  });
  return {
    levels: levels.map((level) => ({ id: level.id, name: level.name })),
    default_level: getDefaultLevel(user.role),
  };
}

// --- Posts ---

// Filtro de las listas de posts: visibilidad de viewer + un grupo o el muro general + autor (opcional)
function buildPostsWhere(viewer, { authorId, groupId, cursor } = {}) {
  const where = {
    ...buildVisibilityFilter(viewer),
    group_id: groupId || null, // ni el feed ni el perfil muestran posts de grupos
  };
  if (authorId) where.user_id = authorId; // se combina (AND) con la visibilidad
  if (cursor) where.id = { [Op.lt]: cursor };
  return where;
}

// Lista de posts que viewer puede ver. La usan el feed general, el perfil de un usuario y los grupos.
// - Sin authorId ni groupId: feed general.  - Con authorId: solo los posts de ese autor, con las MISMAS reglas.
// - Con groupId: los posts de ese grupo, si viewer puede ver su contenido (can_view_content); si no, 404.
// Paginación por cursor: posts con id < cursor, del más nuevo al más viejo.
async function getPosts(viewer, { authorId, groupId, cursor, limit } = {}) {
  if (groupId) {
    const { permissions } = await groupsService.loadGroupContext(viewer, groupId);
    if (!permissions.can_view_content) {
      throw new HttpError(404, 'Grupo no encontrado');
    }
  }
  const size = pageSize(limit);
  const rows = await Post.findAll({
    where: buildPostsWhere(viewer, { authorId, groupId, cursor }),
    attributes: postAttributes(viewer.id),
    include: [authorInclude(), levelInclude(), groupInclude()],
    order: [['id', 'DESC']],
    limit: size + 1,
    subQuery: false,
  });

  const { page, nextCursor } = paginate(rows, size);
  // Las imágenes de toda la página en una sola consulta extra (no una por post)
  const imagesByPost = await loadImagesByPost(page.map((post) => post.id));
  return { posts: page.map((post) => formatPost(post, imagesByPost.get(post.id))), nextCursor };
}

// Una publicación con contadores e imágenes, si viewer la puede ver (si no, 404 para no revelar que existe).
// Una sola consulta para el post: contadores + viewAttributes (para assertCanView).
async function getPost(viewer, postId) {
  const post = await Post.findByPk(postId, {
    attributes: { include: [...postAttributes(viewer.id).include, ...viewAttributes(viewer.id)] },
    include: [authorInclude(), levelInclude(), groupInclude()],
  });
  assertCanView(viewer, post);
  const imagesByPost = await loadImagesByPost([post.id]);
  return formatPost(post, imagesByPost.get(post.id));
}

// Cuántos posts de authorId puede ver viewer (para posts_count del perfil)
function countVisiblePosts(viewer, authorId) {
  return Post.count({
    where: buildPostsWhere(viewer, { authorId }),
    include: [
      { model: Level, as: 'level', attributes: [] },
      {
        model: User,
        as: 'author',
        attributes: [],
        include: [{ model: Profile, as: 'profile', attributes: [] }],
      },
    ],
  });
}

// content ya viene validado por el controller (null o texto de máximo MAX_POST_CONTENT).
// files: imágenes recibidas por multer (máximo MAX_POST_IMAGES). Debe haber texto o al menos una imagen.
// Sin level_id se usa el nivel por defecto del rol.
// Con groupId: publicación del grupo; requiere can_post (miembro activo) y el nivel se IGNORA (se guarda Amigos
// internamente; la visibilidad la decide el grupo).
async function createPost(user, { content, level_id, groupId, files = [] }) {
  if (!content && files.length === 0) {
    throw new HttpError(400, 'La publicación debe tener texto o al menos una imagen');
  }

  let level;
  if (groupId) {
    const { permissions } = await groupsService.loadGroupContext(user, groupId);
    if (!permissions.can_post) {
      throw new HttpError(403, 'Solo los miembros del grupo pueden publicar en él');
    }
    level = await Level.findOne({ where: { name: LEVELS.AMIGOS } });
    if (!level) {
      throw new HttpError(500, `No existe el nivel ${LEVELS.AMIGOS}. Ejecuta "npm run seed"`);
    }
  } else if (level_id) {
    level = await assertLevelExists(level_id);
  } else {
    const defaultLevel = getDefaultLevel(user.role);
    level = await Level.findOne({ where: { name: defaultLevel } });
    if (!level) {
      throw new HttpError(500, `No existe el nivel ${defaultLevel}. Ejecuta "npm run seed"`);
    }
  }
  if (!groupId) assertCanUseLevel(user, level);

  // Post + imágenes + post_images en UNA transacción: o se crea todo o nada
  let images = [];
  let postId;
  try {
    postId = await sequelize.transaction(async (transaction) => {
      const post = await Post.create(
        { user_id: user.id, group_id: groupId || null, content, level_id: level.id },
        { transaction }
      );
      images = await mediaService.createImages(user.id, files, transaction);
      await PostImage.bulkCreate(
        images.map((image) => ({ post_id: post.id, image_id: image.id })),
        { transaction }
      );
      return post.id;
    });
  } catch (error) {
    // La transacción deshizo las filas, pero los archivos ya estaban en disco: se borran
    await mediaService.discardImageFiles(images);
    throw error;
  }

  return findFormattedPost(user.id, postId);
}

// En un post de grupo el nivel no se usa: level_id se ignora.
async function updatePost(user, postId, { content, level_id }) {
  const post = await getViewablePost(user, postId);
  if (post.user_id !== user.id) {
    throw new HttpError(403, 'Solo el autor puede editar esta publicación');
  }

  const changes = {};
  if (content !== undefined) {
    // content null = quitar el texto: solo se permite si el post tiene imágenes
    if (!content && (await PostImage.count({ where: { post_id: post.id } })) === 0) {
      throw new HttpError(400, 'La publicación debe tener texto o al menos una imagen');
    }
    changes.content = content;
  }
  // El permiso del nivel solo se revisa si el nivel CAMBIA (editar solo el texto no lo exige)
  if (!post.group_id && level_id !== undefined && level_id !== post.level_id) {
    const level = await assertLevelExists(level_id);
    assertCanUseLevel(user, level);
    changes.level_id = level_id;
  }

  // Sequelize solo guarda (y cambia updated_at) si algo cambió de verdad
  await post.update(changes);
  return findFormattedPost(user.id, postId);
}

// Pueden borrar: el autor, un Administrador y, en un post de grupo, los admins del grupo
async function deletePost(user, postId) {
  const post = await findPostToDelete(user, postId);
  if (!(await canDeletePost(user, post))) {
    throw new HttpError(403, 'No tienes permiso para eliminar esta publicación');
  }
  const imageIds = (await PostImage.findAll({ where: { post_id: post.id }, attributes: ['image_id'] })).map(
    (row) => row.image_id
  );
  await sequelize.transaction(async (transaction) => {
    await post.destroy({ transaction }); // likes, comentarios y post_images se borran en cascada
    // reference_id no es FK (no hay cascada): se quitan a mano los avisos que apuntaban a este post
    await notificationsService.removeNotificationsByReference(
      { types: [NOTIFICATION_TYPES.LIKE, NOTIFICATION_TYPES.COMMENT], referenceId: post.id },
      { transaction }
    );
  });

  // Ya se borró el post: si limpiar las imágenes falla, se registra pero la respuesta sigue siendo éxito
  try {
    await mediaService.deleteImagesIfUnused(imageIds);
  } catch (error) {
    console.error(`No se pudieron limpiar las imágenes del post ${postId}:`, error);
  }
}

// --- Likes ---

// El like y su notificación se guardan (o se quitan) juntos en una transacción.
// Dar y quitar like varias veces no acumula avisos: quitarlo borra el aviso que generó.
async function toggleLike(viewer, postId) {
  const userId = viewer.id;
  const post = await getViewablePost(viewer, postId);
  assertCanInteract(post);

  const where = { user_id: userId, post_id: postId };
  // Aviso para el autor (notify ignora el caso en que el autor se da like a sí mismo)
  const notification = { userId: post.user_id, actorId: userId, type: NOTIFICATION_TYPES.LIKE, referenceId: postId };

  const liked = await sequelize.transaction(async (transaction) => {
    const removed = await Like.destroy({ where, transaction });
    if (removed) {
      await notificationsService.removeNotification(notification, { transaction });
      return false;
    }
    // findOrCreate (y no create): con un doble clic muy rápido, la segunda petición encuentra el like de la
    // primera en vez de fallar por el índice único, y solo la que lo creó notifica
    const [, created] = await Like.findOrCreate({ where, transaction });
    if (created) await notificationsService.notify(notification, { transaction });
    return true;
  });

  const likes_count = await Like.count({ where: { post_id: postId } });
  return { liked, likes_count };
}

// --- Comentarios ---

// Del más antiguo al más nuevo: comentarios con id > cursor
async function getComments(viewer, postId, { cursor, limit } = {}) {
  await getViewablePost(viewer, postId);

  const size = pageSize(limit);
  const where = { post_id: postId, '$author.is_active$': true }; // sin comentarios de cuentas suspendidas
  if (cursor) where.id = { [Op.gt]: cursor };

  const rows = await Comment.findAll({
    where,
    include: [authorInclude()],
    order: [['id', 'ASC']],
    limit: size + 1,
  });

  const { page, nextCursor } = paginate(rows, size);
  return { comments: page.map(formatComment), nextCursor };
}

// Total de comentarios visibles del post (mismo criterio que comments_count), para que el frontend
// actualice su contador
async function countComments(postId) {
  const [row] = await sequelize.query(`${ACTIVE_COMMENTS_COUNT_SQL} AND c.post_id = :postId`, {
    replacements: { postId },
    type: QueryTypes.SELECT,
  });
  return row.count;
}

// content ya viene validado por el controller (máximo MAX_COMMENT_CONTENT)
// Devuelve { comment, comments_count }
async function addComment(viewer, postId, content) {
  const userId = viewer.id;
  const post = await getViewablePost(viewer, postId);
  assertCanInteract(post);

  // Comentario y aviso al autor del post, juntos (notify ignora si el autor comenta su propio post)
  const id = await sequelize.transaction(async (transaction) => {
    const created = await Comment.create({ user_id: userId, post_id: postId, content }, { transaction });
    await notificationsService.notify(
      { userId: post.user_id, actorId: userId, type: NOTIFICATION_TYPES.COMMENT, referenceId: postId },
      { transaction }
    );
    return created.id;
  });

  const comment = await Comment.findByPk(id, { include: [authorInclude()] });
  return { comment: formatComment(comment), comments_count: await countComments(postId) };
}

// Puede borrar: el autor del comentario, el autor del post o un Administrador
// Devuelve { comments_count } del post después de borrar
async function deleteComment(user, commentId) {
  const comment = await findCommentToDelete(user, commentId);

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
  MAX_POST_IMAGES,
  MAX_COMMENT_CONTENT,
  getLevels,
  getPosts,
  getPost,
  getViewablePost,
  getViewableComment,
  countVisiblePosts,
  createPost,
  updatePost,
  deletePost,
  toggleLike,
  getComments,
  addComment,
  deleteComment,
};
