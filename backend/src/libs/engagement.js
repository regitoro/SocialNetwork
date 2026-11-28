const { Op, QueryTypes } = require('sequelize');
const sequelize = require('./sequelize');
const { HttpError } = require('./errors');
const { ROLES } = require('./roles');

// --- Menciones (@usuario) ---
// Un @ que no va pegado a una letra o número (así "ana@correo.com" no cuenta) seguido de letras, números, "_", "." o
// "-". Los puntos y guiones del final se quitan ("gracias @ana." → "ana"). Es la MISMA regla que usa el frontend
// (frontend/src/constants/mentions.js) para convertir las menciones en enlaces.
const MENTION_REGEX = /(?<![\p{L}\p{N}_@])@([\p{L}\p{N}_.-]+)/gu;
// Máximo de personas que se notifican por comentario (los demás @ se siguen mostrando como enlace)
const MAX_MENTIONS = 10;
// Respuestas que trae cada comentario raíz en la lista (el resto se pide con getReplies)
const PREVIEW_REPLIES = 2;

// Usernames mencionados en text, sin repetir y en orden de aparición (no revisa que existan) → ['ana', 'luis']
function extractMentions(text) {
  const names = new Set();
  for (const match of String(text ?? '').matchAll(MENTION_REGEX)) {
    // Sin la puntuación final ("gracias @regi123." → regi123) y en minúsculas (los usernames siempre lo son)
    const name = match[1].replace(/[.-]+$/, '').toLowerCase();
    if (name) names.add(name);
  }
  return [...names];
}

// Likes y comentarios REUTILIZABLES: los usan los posts (posts.service) y los productos del Marketplace
// (marketplace.service) con las mismas funciones, sin copiar código. Cada dominio llama a createEngagement una vez
// con SUS modelos, su llave foránea y SUS reglas de permisos, y recibe las funciones ya configuradas.
//
// Reglas comunes (viven solo aquí):
// - Los likes y comentarios de usuarios suspendidos no se ven ni se cuentan.
// - Dar y quitar like no acumula avisos: quitarlo borra la notificación que generó.
// - Un comentario lo borran su autor, el dueño del contenido (autor del post o vendedor) o un Administrador.
// - Respuestas de UN solo nivel (como Instagram): parent_id es siempre el comentario RAÍZ; responder a una respuesta
//   la deja en el mismo hilo. Borrar el raíz borra sus respuestas (cascade). comments_count cuenta las dos cosas.
// - Menciones: al comentar se notifica a lo más UNA vez por persona y solo a quien puede ver el contenido (getTarget):
//   reply al autor del comentario respondido, mention a los demás @usuario y comment al dueño si no recibió otra.
// - Los conteos (likes_count, comments_count, liked_by_me) se calculan con subconsultas en la MISMA consulta de la
//   lista o el detalle (countAttributes), sin una consulta extra por fila.
//
// config:
// - Like, Comment: modelos; foreignKey: columna que apunta al contenido ('post_id', 'marketplace_post_id').
// - likesTable, commentsTable: nombres de las tablas; modelAlias: alias de la tabla principal en el SQL de Sequelize
//   ('Post', 'MarketplacePost').
// - types: { like, comment, reply, mention } → tipos de notificación.
// - notifications: notifications.service ({ notify, removeNotification }).
// - authorInclude(): include del autor del comentario; formatComment(comment): formato de respuesta.
// - getTarget(viewer, id): el contenido si viewer ({ id, role }) lo puede ver (si no, lanza 404). ownerIdOf(target): su dueño.
// - assertCanLike(viewer, target) y assertCanComment(viewer, target): lanzan si no se permite.
// - findCommentToDelete(user, commentId): el comentario (lanza 404); commentOwnerIdOf(comment): dueño del contenido.
// - pageSize(limit): tamaño de página de los comentarios (con su máximo).
function createEngagement(config) {
  const { Like, Comment, foreignKey, likesTable, commentsTable, modelAlias, types, notifications } = config;

  // Conteos "solo de usuarios activos", completados con el id del contenido (SQL escrito en el código)
  const likesCountSql = (targetSql) =>
    `SELECT COUNT(*)::int FROM ${likesTable} AS l JOIN users AS lu ON lu.id = l.user_id
     WHERE lu.is_active = true AND l.${foreignKey} = ${targetSql}`;
  // Comentarios y respuestas de autores activos (una respuesta cuyo raíz es de una cuenta suspendida tampoco se ve)
  const commentsCountSql = (targetSql) =>
    `SELECT COUNT(*)::int FROM ${commentsTable} AS c JOIN users AS cu ON cu.id = c.user_id
     WHERE cu.is_active = true AND c.${foreignKey} = ${targetSql}
       AND (c.parent_id IS NULL OR EXISTS (
         SELECT 1 FROM ${commentsTable} AS pc JOIN users AS pu ON pu.id = pc.user_id
         WHERE pc.id = c.parent_id AND pu.is_active = true))`;
  // Respuestas (de autores activos) de un comentario raíz
  const repliesCountSql = (rootSql) =>
    `SELECT COUNT(*)::int FROM ${commentsTable} AS r JOIN users AS ru ON ru.id = r.user_id
     WHERE ru.is_active = true AND r.parent_id = ${rootSql}`;

  // Atributos para la consulta principal (attributes: { include: [...countAttributes(userId)] })
  function countAttributes(userId) {
    const target = `"${modelAlias}"."id"`;
    return [
      [sequelize.literal(`(${likesCountSql(target)})`), 'likes_count'],
      [sequelize.literal(`(${commentsCountSql(target)})`), 'comments_count'],
      [
        sequelize.literal(
          `EXISTS (SELECT 1 FROM ${likesTable} AS ml WHERE ml.${foreignKey} = ${target} AND ml.user_id = ${sequelize.escape(userId)})`
        ),
        'liked_by_me',
      ],
    ];
  }

  async function count(sql, targetId) {
    const [row] = await sequelize.query(sql(':targetId'), { replacements: { targetId }, type: QueryTypes.SELECT });
    return row.count;
  }
  const countLikes = (targetId) => count(likesCountSql, targetId);
  const countComments = (targetId) => count(commentsCountSql, targetId);

  // --- Likes ---

  // El like y su notificación se guardan (o se quitan) juntos en una transacción → { liked, likes_count }
  async function toggleLike(viewer, targetId) {
    const target = await config.getTarget(viewer, targetId);
    await config.assertCanLike(viewer, target);

    const where = { user_id: viewer.id, [foreignKey]: targetId };
    // Aviso para el dueño (notify ignora el caso en que el dueño se da like a sí mismo)
    const notification = { userId: config.ownerIdOf(target), actorId: viewer.id, type: types.like, referenceId: targetId };

    const liked = await sequelize.transaction(async (transaction) => {
      const removed = await Like.destroy({ where, transaction });
      if (removed) {
        await notifications.removeNotification(notification, { transaction });
        return false;
      }
      // findOrCreate (y no create): con un doble clic muy rápido, la segunda petición encuentra el like de la
      // primera en vez de fallar por el índice único, y solo la que lo creó notifica
      const [, created] = await Like.findOrCreate({ where, transaction });
      if (created) await notifications.notify(notification, { transaction });
      return true;
    });

    return { liked, likes_count: await countLikes(targetId) };
  }

  // --- Comentarios ---

  // mentions de VARIOS comentarios con UNA consulta: los @usuario de cada texto que existen y están activos.
  // → Map(commentId → [{ id, username }]) en el orden en que aparecen
  async function loadMentions(comments) {
    const namesById = new Map(comments.map((c) => [c.id, extractMentions(c.content)]));
    const allNames = [...new Set([...namesById.values()].flat())];
    const users = allNames.length
      ? await sequelize.query('SELECT id, username, full_name FROM users WHERE is_active = true AND is_approved = true AND username IN (:names)', {
          replacements: { names: allNames },
          type: QueryTypes.SELECT,
        })
      : [];
    const byName = new Map(users.map((u) => [u.username, { id: u.id, username: u.username, full_name: u.full_name }]));
    return new Map(
      [...namesById].map(([id, names]) => [id, names.filter((n) => byName.has(n)).map((n) => byName.get(n))])
    );
  }

  // Formato de un comentario: el del dominio + parent_id y mentions
  const format = (comment, mentionsById) => ({
    ...config.formatComment(comment),
    parent_id: comment.parent_id ?? null,
    mentions: mentionsById.get(comment.id) ?? [],
  });

  // Formatea una lista con UNA consulta de menciones para toda la lista
  async function formatMany(comments) {
    const mentionsById = await loadMentions(comments);
    return comments.map((c) => format(c, mentionsById));
  }

  // Comentarios RAÍZ del más antiguo al más nuevo (id > cursor), sin los de cuentas suspendidas. Cada uno trae
  // replies_count y sus PREVIEW_REPLIES primeras respuestas. Consultas fijas por página (no por comentario): raíces
  // con replies_count, ids de las primeras respuestas (ROW_NUMBER), esas respuestas y las menciones de todo.
  // → { comments, nextCursor }
  async function getComments(viewer, targetId, { cursor, limit } = {}) {
    await config.getTarget(viewer, targetId);

    const size = config.pageSize(limit);
    const where = { [foreignKey]: targetId, parent_id: null, '$author.is_active$': true };
    if (cursor) where.id = { [Op.gt]: cursor };

    const rows = await Comment.findAll({
      where,
      attributes: { include: [[sequelize.literal(`(${repliesCountSql(`"${Comment.name}"."id"`)})`), 'replies_count']] },
      include: [config.authorInclude()],
      order: [['id', 'ASC']],
      limit: size + 1,
    });
    const hasMore = rows.length > size;
    const roots = hasMore ? rows.slice(0, size) : rows;

    // Las primeras respuestas de TODAS las raíces de la página en una consulta
    let replies = [];
    const rootIds = roots.filter((r) => Number(r.get('replies_count')) > 0).map((r) => r.id);
    if (rootIds.length) {
      const firstIds = await sequelize.query(
        `SELECT id FROM (
           SELECT r.id, ROW_NUMBER() OVER (PARTITION BY r.parent_id ORDER BY r.id) AS position
           FROM ${commentsTable} AS r JOIN users AS ru ON ru.id = r.user_id
           WHERE ru.is_active = true AND r.parent_id IN (:rootIds)
         ) AS ranked WHERE position <= :count`,
        { replacements: { rootIds, count: PREVIEW_REPLIES }, type: QueryTypes.SELECT }
      );
      replies = await Comment.findAll({
        where: { id: firstIds.map((row) => row.id) },
        include: [config.authorInclude()],
        order: [['id', 'ASC']],
      });
    }

    const mentionsById = await loadMentions([...roots, ...replies]);
    const comments = roots.map((root) => ({
      ...format(root, mentionsById),
      replies_count: Number(root.get('replies_count')),
      replies: replies.filter((r) => r.parent_id === root.id).map((r) => format(r, mentionsById)),
    }));
    return { comments, nextCursor: hasMore ? roots[roots.length - 1].id : null };
  }

  // Más respuestas de un comentario raíz (id > cursor; el frontend manda el id de la última que ya tiene), de la
  // más antigua a la más nueva. 404 si el comentario no existe, no es raíz, su autor está suspendido o viewer no ve
  // el contenido. → { replies, nextCursor }
  async function getReplies(viewer, commentId, { cursor, limit } = {}) {
    const root = await Comment.findByPk(commentId, { include: [config.authorInclude()] });
    if (!root || root.parent_id !== null || !root.author.is_active) {
      throw new HttpError(404, 'Comentario no encontrado');
    }
    await config.getTarget(viewer, root[foreignKey]);

    const size = config.pageSize(limit);
    const where = { parent_id: root.id, '$author.is_active$': true };
    if (cursor) where.id = { [Op.gt]: cursor };
    const rows = await Comment.findAll({
      where,
      include: [config.authorInclude()],
      order: [['id', 'ASC']],
      limit: size + 1,
    });
    const hasMore = rows.length > size;
    const page = hasMore ? rows.slice(0, size) : rows;
    return { replies: await formatMany(page), nextCursor: hasMore ? page[page.length - 1].id : null };
  }

  // ¿user ({ id, role }) puede ver el contenido? Usa la MISMA regla que todo lo demás (getTarget → 404 si no)
  async function canSee(user, targetId) {
    try {
      await config.getTarget(user, targetId);
      return true;
    } catch (error) {
      if (error instanceof HttpError && error.status === 404) return false;
      throw error;
    }
  }

  // A quién avisar por un comentario nuevo (sin contar al dueño del contenido) → Map(userId → tipo)
  // - repliedToId: autor del comentario al que se respondió → types.reply
  // - @usuario del texto (máximo MAX_MENTIONS) → types.mention
  // Una sola notificación por persona (reply gana a mention), nunca al autor, solo usuarios activos y solo si
  // pueden ver el contenido (así no se revela un post privado o de un grupo al que no pertenecen).
  async function commentRecipients(viewer, targetId, content, repliedToId) {
    const names = extractMentions(content).slice(0, MAX_MENTIONS);
    if (!names.length && !repliedToId) return new Map();

    const conditions = [];
    if (names.length) conditions.push('u.username IN (:names)');
    if (repliedToId) conditions.push('u.id = :repliedToId');
    const users = await sequelize.query(
      `SELECT u.id, u.username, r.name AS role FROM users AS u JOIN roles AS r ON r.id = u.role_id
       WHERE u.is_active = true AND u.is_approved = true AND (${conditions.join(' OR ')})`,
      { replacements: { names, repliedToId: repliedToId ?? null }, type: QueryTypes.SELECT }
    );

    // Primero el autor respondido (así recibe reply y no mention), luego los mencionados en orden
    const byName = new Map(users.map((u) => [u.username, u]));
    const candidates = [
      ...users.filter((u) => u.id === repliedToId).map((u) => [u, types.reply]),
      ...names.filter((n) => byName.has(n)).map((n) => [byName.get(n), types.mention]),
    ];

    const recipients = new Map();
    for (const [user, type] of candidates) {
      if (user.id === viewer.id || recipients.has(user.id)) continue;
      // Una consulta por persona, con un máximo de MAX_MENTIONS + 1 (solo al comentar, no al listar)
      if (await canSee({ id: user.id, role: user.role }, targetId)) recipients.set(user.id, type);
    }
    return recipients;
  }

  // content ya validado por el controller. parentId (opcional): comentario al que se responde (raíz o respuesta) del
  // MISMO contenido; si es una respuesta, la nueva se guarda en el hilo de su raíz. El comentario y todos sus avisos
  // se guardan juntos. → { comment, comments_count }
  async function addComment(viewer, targetId, content, parentId = null) {
    const target = await config.getTarget(viewer, targetId);
    await config.assertCanComment(viewer, target);

    let rootId = null;
    let repliedToId = null;
    if (parentId) {
      const authorStatus = { association: 'author', attributes: ['id', 'is_active'] };
      const parent = await Comment.findOne({ where: { id: parentId, [foreignKey]: targetId }, include: [authorStatus] });
      const root = parent?.parent_id ? await Comment.findByPk(parent.parent_id, { include: [authorStatus] }) : parent;
      if (!parent || !parent.author.is_active || !root?.author.is_active) {
        throw new HttpError(400, 'El comentario al que respondes no existe en esta publicación');
      }
      rootId = root.id;
      repliedToId = parent.user_id;
    }

    const recipients = await commentRecipients(viewer, targetId, content, repliedToId);
    const ownerId = config.ownerIdOf(target);

    const id = await sequelize.transaction(async (transaction) => {
      const created = await Comment.create(
        { user_id: viewer.id, [foreignKey]: targetId, parent_id: rootId, content },
        { transaction }
      );
      for (const [userId, type] of recipients) {
        await notifications.notify({ userId, actorId: viewer.id, type, referenceId: targetId }, { transaction });
      }
      // El dueño sigue recibiendo "comment", salvo que ya le llegue otro aviso por este comentario
      if (!recipients.has(ownerId)) {
        await notifications.notify(
          { userId: ownerId, actorId: viewer.id, type: types.comment, referenceId: targetId },
          { transaction }
        );
      }
      return created.id;
    });

    const comment = await Comment.findByPk(id, { include: [config.authorInclude()] });
    const [formatted] = await formatMany([comment]);
    // Un comentario raíz nuevo no tiene respuestas; así tiene la misma forma que los de getComments
    const result = rootId ? formatted : { ...formatted, replies_count: 0, replies: [] };
    return { comment: result, comments_count: await countComments(targetId) };
  }

  // Lo borran su autor, el dueño del contenido o un Administrador (borrar un raíz borra sus respuestas: cascade)
  // → { comments_count } después de borrar
  // moderation: { reasonCategory, message, reportId }. Si lo borra un Administrador que no es el autor ni el dueño
  // del contenido, el motivo es obligatorio y el autor recibe el aviso content_removed (config.moderation =
  // moderation.service, config.commentContentType = 'comment' o 'marketplace_comment').
  async function deleteComment(user, commentId, moderation = {}) {
    const comment = await config.findCommentToDelete(user, commentId);
    const ownerId = config.commentOwnerIdOf(comment);
    const allowed = comment.user_id === user.id || ownerId === user.id || user.role === ROLES.ADMINISTRADOR;
    if (!allowed) throw new HttpError(403, 'No tienes permiso para eliminar este comentario');
    await sequelize.transaction(async (transaction) => {
      await config.moderation.recordContentRemoval(
        user,
        { authorId: comment.user_id, ownerId, contentType: config.commentContentType, snapshot: comment.content },
        moderation,
        { transaction }
      );
      await comment.destroy({ transaction });
    });
    return { comments_count: await countComments(comment[foreignKey]) };
  }

  return { countAttributes, countLikes, countComments, toggleLike, getComments, getReplies, addComment, deleteComment };
}

module.exports = { createEngagement, extractMentions, MAX_MENTIONS, PREVIEW_REPLIES };
