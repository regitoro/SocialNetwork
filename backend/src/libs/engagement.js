const { Op, QueryTypes } = require('sequelize');
const sequelize = require('./sequelize');
const { HttpError } = require('./errors');
const { ROLES } = require('./roles');

// Likes y comentarios REUTILIZABLES: los usan los posts (posts.service) y los productos del Marketplace
// (marketplace.service) con las mismas funciones, sin copiar código. Cada dominio llama a createEngagement una vez
// con SUS modelos, su llave foránea y SUS reglas de permisos, y recibe las funciones ya configuradas.
//
// Reglas comunes (viven solo aquí):
// - Los likes y comentarios de usuarios suspendidos no se ven ni se cuentan.
// - Dar y quitar like no acumula avisos: quitarlo borra la notificación que generó.
// - Un comentario lo borran su autor, el dueño del contenido (autor del post o vendedor) o un Administrador.
// - Los conteos (likes_count, comments_count, liked_by_me) se calculan con subconsultas en la MISMA consulta de la
//   lista o el detalle (countAttributes), sin una consulta extra por fila.
//
// config:
// - Like, Comment: modelos; foreignKey: columna que apunta al contenido ('post_id', 'marketplace_post_id').
// - likesTable, commentsTable: nombres de las tablas; modelAlias: alias de la tabla principal en el SQL de Sequelize
//   ('Post', 'MarketplacePost').
// - types: { like, comment } → tipos de notificación. notifications: notifications.service ({ notify, removeNotification }).
// - authorInclude(): include del autor del comentario; formatComment(comment): formato de respuesta.
// - getTarget(viewer, id): el contenido si viewer lo puede ver (si no, lanza 404). ownerIdOf(target): su dueño.
// - assertCanLike(viewer, target) y assertCanComment(viewer, target): lanzan si no se permite.
// - findCommentToDelete(user, commentId): el comentario (lanza 404); commentOwnerIdOf(comment): dueño del contenido.
// - pageSize(limit): tamaño de página de los comentarios (con su máximo).
function createEngagement(config) {
  const { Like, Comment, foreignKey, likesTable, commentsTable, modelAlias, types, notifications } = config;

  // Conteos "solo de usuarios activos", completados con el id del contenido (SQL escrito en el código)
  const likesCountSql = (targetSql) =>
    `SELECT COUNT(*)::int FROM ${likesTable} AS l JOIN users AS lu ON lu.id = l.user_id
     WHERE lu.is_active = true AND l.${foreignKey} = ${targetSql}`;
  const commentsCountSql = (targetSql) =>
    `SELECT COUNT(*)::int FROM ${commentsTable} AS c JOIN users AS cu ON cu.id = c.user_id
     WHERE cu.is_active = true AND c.${foreignKey} = ${targetSql}`;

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

  // Del más antiguo al más nuevo (id > cursor), sin los de cuentas suspendidas → { comments, nextCursor }
  async function getComments(viewer, targetId, { cursor, limit } = {}) {
    await config.getTarget(viewer, targetId);

    const size = config.pageSize(limit);
    const where = { [foreignKey]: targetId, '$author.is_active$': true };
    if (cursor) where.id = { [Op.gt]: cursor };

    const rows = await Comment.findAll({ where, include: [config.authorInclude()], order: [['id', 'ASC']], limit: size + 1 });
    const hasMore = rows.length > size;
    const page = hasMore ? rows.slice(0, size) : rows;
    return { comments: page.map(config.formatComment), nextCursor: hasMore ? page[page.length - 1].id : null };
  }

  // content ya validado por el controller. Comentario y aviso al dueño, juntos → { comment, comments_count }
  async function addComment(viewer, targetId, content) {
    const target = await config.getTarget(viewer, targetId);
    await config.assertCanComment(viewer, target);

    const id = await sequelize.transaction(async (transaction) => {
      const created = await Comment.create({ user_id: viewer.id, [foreignKey]: targetId, content }, { transaction });
      await notifications.notify(
        { userId: config.ownerIdOf(target), actorId: viewer.id, type: types.comment, referenceId: targetId },
        { transaction }
      );
      return created.id;
    });

    const comment = await Comment.findByPk(id, { include: [config.authorInclude()] });
    return { comment: config.formatComment(comment), comments_count: await countComments(targetId) };
  }

  // Lo borran su autor, el dueño del contenido o un Administrador → { comments_count } después de borrar
  async function deleteComment(user, commentId) {
    const comment = await config.findCommentToDelete(user, commentId);
    const allowed =
      comment.user_id === user.id || config.commentOwnerIdOf(comment) === user.id || user.role === ROLES.ADMINISTRADOR;
    if (!allowed) throw new HttpError(403, 'No tienes permiso para eliminar este comentario');
    await comment.destroy();
    return { comments_count: await countComments(comment[foreignKey]) };
  }

  return { countAttributes, countLikes, countComments, toggleLike, getComments, addComment, deleteComment };
}

module.exports = { createEngagement };
