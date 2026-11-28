const { Op } = require('sequelize');
const sequelize = require('../libs/sequelize');
const { Notice, User, Role, Profile } = require('../models');
const { HttpError } = require('../libs/errors');
const { NOTICE_PRIORITIES, HIGHLIGHT_DAYS, assertCanManageNotice } = require('../libs/notices');
const { NOTIFICATION_TYPES } = require('../libs/notificationTypes');
const mediaService = require('./media.service');
const usersService = require('./users.service');
const notificationsService = require('./notifications.service');
const moderationService = require('./moderation.service');
const { MODERATION_CONTENT_TYPES } = require('../libs/moderation');

// Noticias: avisos oficiales. Las leen todos los usuarios con sesión (también las de autores suspendidos:
// son comunicados de la institución). Los permisos para crear, editar y borrar están SOLO en
// assertCanManageNotice (libs/notices.js).

const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 30;

// Autor con su rol y avatar, en la misma consulta de la noticia
const authorInclude = () => ({
  model: User,
  as: 'author',
  attributes: ['id', 'username', 'full_name'],
  include: [
    { model: Role, as: 'role', attributes: ['name'] },
    { model: Profile, as: 'profile', attributes: ['avatar_id'], include: [mediaService.avatarInclude()] },
  ],
});

// Formato único de respuesta (requiere el autor cargado con authorInclude)
function formatNotice(n) {
  return {
    id: n.id,
    title: n.title,
    content: n.content,
    priority: n.priority,
    author: usersService.formatUserSummary(n.author),
    is_edited: n.updatedAt.getTime() !== n.createdAt.getTime(),
    created_at: n.createdAt,
    updated_at: n.updatedAt,
  };
}

// Noticia (modelo) por id o 404
async function findNotice(id, options = {}) {
  const notice = await Notice.findByPk(id, options);
  if (!notice) {
    throw new HttpError(404, 'Noticia no encontrada');
  }
  return notice;
}

// --- Lectura ---

// Del más reciente al más antiguo: noticias con id < cursor → { notices, nextCursor }
// priority: filtro opcional. q: búsqueda opcional en título y contenido (sin distinguir mayúsculas).
async function getNotices({ cursor, limit, priority, q } = {}) {
  const size = Math.min(limit || DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
  const where = {};
  if (cursor) where.id = { [Op.lt]: cursor };
  if (priority) where.priority = priority;
  if (q) {
    const pattern = `%${usersService.escapeLike(q)}%`;
    where[Op.or] = [{ title: { [Op.iLike]: pattern } }, { content: { [Op.iLike]: pattern } }];
  }

  const rows = await Notice.findAll({
    where,
    include: [authorInclude()],
    order: [['id', 'DESC']],
    limit: size + 1, // uno de más para saber si hay otra página sin hacer un COUNT
  });
  const hasMore = rows.length > size;
  const page = hasMore ? rows.slice(0, size) : rows;
  return { notices: page.map(formatNotice), nextCursor: hasMore ? page[page.length - 1].id : null };
}

async function getNotice(id) {
  return formatNotice(await findNotice(id, { include: [authorInclude()] }));
}

// La noticia de prioridad alta más reciente de los últimos HIGHLIGHT_DAYS días, o null (aviso del Feed)
async function getHighlighted() {
  const since = new Date(Date.now() - HIGHLIGHT_DAYS * 24 * 60 * 60 * 1000);
  const notice = await Notice.findOne({
    where: { priority: NOTICE_PRIORITIES.HIGH, created_at: { [Op.gte]: since } },
    include: [authorInclude()],
    order: [['created_at', 'DESC'], ['id', 'DESC']],
  });
  return notice ? formatNotice(notice) : null;
}

// --- Crear, editar y borrar ---

// data: { title, content, priority } ya validados por el controller.
// Si es de prioridad alta, avisa a TODOS los usuarios activos menos el autor (notifyMany: un solo INSERT).
async function createNotice(user, { title, content, priority }) {
  assertCanManageNotice(user);

  const id = await sequelize.transaction(async (transaction) => {
    const notice = await Notice.create({ user_id: user.id, title, content, priority }, { transaction });
    if (priority === NOTICE_PRIORITIES.HIGH) {
      const recipients = await User.findAll({
        where: { is_active: true, is_approved: true, id: { [Op.ne]: user.id } },
        attributes: ['id'],
        raw: true,
        transaction,
      });
      await notificationsService.notifyMany(
        recipients.map((row) => row.id),
        { actorId: user.id, type: NOTIFICATION_TYPES.NOTICE, referenceId: notice.id },
        { transaction }
      );
    }
    return notice.id;
  });
  return getNotice(id);
}

// changes: { title?, content?, priority? } ya validados (al menos uno). No vuelve a notificar.
async function updateNotice(user, id, changes) {
  const notice = await findNotice(id);
  assertCanManageNotice(user, notice);
  await notice.update(changes);
  return getNotice(id);
}

// Borra la noticia y sus notificaciones (una sola consulta; reference_id no es FK)
// moderation: { reasonCategory, message }. Si la borra un Administrador que no es el autor, el motivo es obligatorio
// y el autor recibe el aviso content_removed (con el título y el texto de la noticia).
async function deleteNotice(user, id, moderation = {}) {
  const notice = await findNotice(id);
  assertCanManageNotice(user, notice);
  await sequelize.transaction(async (transaction) => {
    await moderationService.recordContentRemoval(
      user,
      { authorId: notice.user_id, contentType: MODERATION_CONTENT_TYPES.NOTICE, snapshot: `${notice.title}\n\n${notice.content}` },
      moderation,
      { transaction }
    );
    await notificationsService.removeManyByReference(
      { types: [NOTIFICATION_TYPES.NOTICE], referenceId: notice.id },
      { transaction }
    );
    await notice.destroy({ transaction });
  });
}

module.exports = {
  formatNotice,
  getNotices,
  getNotice,
  getHighlighted,
  createNotice,
  updateNotice,
  deleteNotice,
};
