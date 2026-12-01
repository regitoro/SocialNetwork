const { Op, UniqueConstraintError } = require('sequelize');
const sequelize = require('../libs/sequelize');
const { Report, User, Role, PostImage, Message, GroupMessage, UserGroup } = require('../models');
const { HttpError } = require('../libs/errors');
const { ROLES } = require('../libs/roles');
const { emitToUser } = require('../libs/socket');
const {
  REPORT_TARGETS,
  REPORT_STATUS,
  REPORT_ACTIONS,
  REPORT_EVENTS,
  excludeOwnReportsSql,
} = require('../libs/reports');
const postsService = require('./posts.service');
const chatService = require('./chat.service');
const groupsService = require('./groups.service');
const usersService = require('./users.service');
const adminService = require('./admin.service');
const marketplaceService = require('./marketplace.service');
const moderationService = require('./moderation.service');
const { MODERATION_TYPES } = require('../libs/moderation');

// Reportes: cualquier usuario reporta lo que puede ver; un Administrador los revisa (rutas en /admin).

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;
const NOT_AVAILABLE = 'Este tipo de reporte aún no está disponible';

// --- Objetivo del reporte (ÚNICO lugar con estas reglas) ---

// Busca el contenido reportado, valida que user lo puede ver y devuelve su autor y una copia de su texto:
// → { reportedUserId, snapshot }
// - post / comment: reutiliza la visibilidad de posts.service (assertCanView); el comentario según su post.
// - message: user debe participar en la conversación.
// - group_message: user debe ser miembro activo del grupo (el Administrador ve solo el mensaje reportado).
// - user: el perfil debe estar activo.
// - marketplace_post: el producto debe verse (vendedor activo); snapshot con título, precio y descripción.
// - marketplace_comment: la pregunta debe verse (autor activo y producto visible); snapshot = su texto.
// Si no existe o no se puede ver → 404 (no se revela que existe). Si es de user → 400.
async function resolveReportTarget(user, type, id) {
  let target;
  switch (type) {
    case REPORT_TARGETS.POST: {
      const post = await postsService.getViewablePost(user, id);
      const imagesCount = await PostImage.count({ where: { post_id: post.id } });
      target = { reportedUserId: post.user_id, snapshot: postsService.postSnapshot(post.content, imagesCount) };
      break;
    }
    case REPORT_TARGETS.COMMENT: {
      const comment = await postsService.getViewableComment(user, id);
      target = { reportedUserId: comment.user_id, snapshot: comment.content };
      break;
    }
    case REPORT_TARGETS.MESSAGE: {
      const message = await chatService.findParticipantMessage(user.id, id);
      target = { reportedUserId: message.sender_id, snapshot: message.content };
      break;
    }
    case REPORT_TARGETS.USER: {
      const reported = await User.findOne({ where: { id, is_active: true }, include: usersService.userIncludes() });
      if (!reported) throw new HttpError(404, 'Usuario no encontrado');
      if (reported.id === user.id) throw new HttpError(400, 'No puedes reportarte a ti mismo');
      const bio = reported.profile?.bio;
      target = { reportedUserId: reported.id, snapshot: `Usuario: ${reported.full_name} (@${reported.username})\nBio: ${bio || '(sin bio)'}` };
      break;
    }
    case REPORT_TARGETS.GROUP_MESSAGE: {
      const message = await groupsService.findMemberMessage(user, id);
      target = { reportedUserId: message.user_id, snapshot: message.content };
      break;
    }
    case REPORT_TARGETS.MARKETPLACE_POST:
      target = await marketplaceService.getReportTarget(user, id);
      break;
    case REPORT_TARGETS.MARKETPLACE_COMMENT:
      target = await marketplaceService.getCommentReportTarget(user, id);
      break;
    default:
      throw new HttpError(400, NOT_AVAILABLE);
  }

  if (target.reportedUserId === user.id) {
    throw new HttpError(400, 'No puedes reportar tu propio contenido');
  }
  return target;
}

// --- Reportes sobre el propio administrador (ÚNICA regla) ---

// Condición para el where de una consulta de reportes: oculta POR COMPLETO los reportes sobre admin (los revisan
// los demás administradores). Se combina con [Op.and]. "Report" es el alias de la tabla en el SQL de Sequelize.
function excludeOwnReports(admin) {
  return sequelize.literal(excludeOwnReportsSql(admin.id, '"Report"'));
}

// --- Contador de pendientes ---

// Pendientes que admin puede ver (sin los reportes sobre él)
function countPending(admin) {
  return Report.count({ where: { status: REPORT_STATUS.PENDING, [Op.and]: [excludeOwnReports(admin)] } });
}

function findActiveAdmins() {
  return User.findAll({
    where: { is_active: true, is_approved: true, '$role.name$': ROLES.ADMINISTRADOR },
    attributes: ['id'],
    include: [{ model: Role, as: 'role', attributes: [] }],
  });
}

// Manda a cada administrador activo SU número de pendientes (cada uno ve un número distinto: no cuenta los reportes
// sobre él). Son pocos administradores: una consulta por cada uno. exceptId: a ese administrador no se le envía
// (ej. report:new de un reporte sobre él). Nunca lanza.
async function emitPendingCount(event, { admins, exceptId = null } = {}) {
  try {
    const recipients = (admins ?? (await findActiveAdmins())).filter((admin) => admin.id !== exceptId);
    await Promise.all(
      recipients.map(async (admin) => emitToUser(admin.id, event, { pending_count: await countPending(admin) }))
    );
  } catch (error) {
    console.error(`No se pudo emitir "${event}" a los administradores:`, error);
  }
}

// report:new a los administradores, menos al reportado. Si el reporte es sobre el ÚNICO administrador activo, nadie
// puede revisarlo: se queda pendiente y se avisa en la consola del servidor (el proyecto debe tener al menos dos).
async function notifyNewReport(report) {
  try {
    const admins = await findActiveAdmins();
    const reviewers = admins.filter((admin) => admin.id !== report.reported_user_id);
    if (reviewers.length === 0) {
      console.warn(
        `Aviso: el reporte ${report.id} es sobre el único administrador activo (usuario ${report.reported_user_id}) ` +
          'y nadie puede revisarlo. Se queda pendiente hasta que haya otro administrador.'
      );
    }
    await emitPendingCount(REPORT_EVENTS.NEW, { admins, exceptId: report.reported_user_id });
  } catch (error) {
    console.error('No se pudo avisar del reporte nuevo:', error);
  }
}

// --- Crear (cualquier usuario) ---

// type, id, category y details ya vienen validados por el controller.
// reported_user_id y target_snapshot salen del contenido real, nunca del cliente.
async function createReport(user, { target_type, target_id, category, details }) {
  const { reportedUserId, snapshot } = await resolveReportTarget(user, target_type, target_id);

  let report;
  try {
    report = await Report.create({
      reporter_id: user.id,
      reported_user_id: reportedUserId,
      target_type,
      target_id,
      category,
      details,
      target_snapshot: snapshot,
    });
  } catch (error) {
    // Índice único (reporter_id, target_type, target_id): también cubre dos clics simultáneos
    if (error instanceof UniqueConstraintError) throw new HttpError(409, 'Ya reportaste este contenido');
    throw error;
  }

  notifyNewReport(report); // sin await: la respuesta no espera a los avisos
  return { id: report.id, target_type, target_id, category, details: report.details, status: report.status, created_at: report.createdAt };
}

// --- Lista para el administrador ---

// Datos calculados en la MISMA consulta (subconsultas por fila, sin una consulta extra por reporte):
// - same_target_count: cuántos reportes tiene el mismo contenido.
// - target_exists: si el contenido sigue existiendo.
// - comment_post_id: post del comentario (para su enlace); comment_product_id: producto de la pregunta.
// "Report" es el alias de la tabla reports en el SQL que genera Sequelize.
const TARGET_EXISTS_SQL = `CASE "Report"."target_type"
  WHEN '${REPORT_TARGETS.POST}' THEN EXISTS (SELECT 1 FROM posts WHERE posts.id = "Report"."target_id")
  WHEN '${REPORT_TARGETS.COMMENT}' THEN EXISTS (SELECT 1 FROM comments WHERE comments.id = "Report"."target_id")
  WHEN '${REPORT_TARGETS.USER}' THEN EXISTS (SELECT 1 FROM users WHERE users.id = "Report"."target_id")
  WHEN '${REPORT_TARGETS.MESSAGE}' THEN EXISTS (SELECT 1 FROM messages WHERE messages.id = "Report"."target_id")
  WHEN '${REPORT_TARGETS.GROUP_MESSAGE}' THEN EXISTS (SELECT 1 FROM group_messages AS gmsg WHERE gmsg.id = "Report"."target_id")
  WHEN '${REPORT_TARGETS.MARKETPLACE_POST}' THEN EXISTS (SELECT 1 FROM marketplace_posts AS mp WHERE mp.id = "Report"."target_id")
  WHEN '${REPORT_TARGETS.MARKETPLACE_COMMENT}' THEN EXISTS (SELECT 1 FROM marketplace_comments AS mc WHERE mc.id = "Report"."target_id")
  ELSE false
END`;

// same_target_count tampoco cuenta los reportes sobre admin
const reportAttributes = (admin) => ({
  include: [
    [
      sequelize.literal(
        `(SELECT COUNT(*)::int FROM reports AS r WHERE r.target_type = "Report"."target_type" AND r.target_id = "Report"."target_id" AND ${excludeOwnReportsSql(admin.id, 'r')})`
      ),
      'same_target_count',
    ],
    [sequelize.literal(TARGET_EXISTS_SQL), 'target_exists'],
    [
      sequelize.literal(
        `(SELECT c.post_id FROM comments AS c WHERE "Report"."target_type" = '${REPORT_TARGETS.COMMENT}' AND c.id = "Report"."target_id")`
      ),
      'comment_post_id',
    ],
    [
      sequelize.literal(
        `(SELECT mc.marketplace_post_id FROM marketplace_comments AS mc WHERE "Report"."target_type" = '${REPORT_TARGETS.MARKETPLACE_COMMENT}' AND mc.id = "Report"."target_id")`
      ),
      'comment_product_id',
    ],
  ],
});

const userInclude = (as) => ({ model: User, as, attributes: ['id', 'username', 'full_name'], include: usersService.userIncludes() });
const reportIncludes = () => [userInclude('reporter'), userInclude('reportedUser'), userInclude('reviewer')];

// Ruta del frontend donde vive el contenido (null si ya no existe o si es un mensaje). Solo como REFERENCIA: el
// administrador revisa el contenido con GET /admin/reports/:id/content (la ruta normal aplica la visibilidad y
// podría responderle 404).
function buildTargetLink(report) {
  if (!report.get('target_exists')) return null;
  switch (report.target_type) {
    case REPORT_TARGETS.POST:
      return `/posts/${report.target_id}`;
    case REPORT_TARGETS.COMMENT:
      return `/posts/${report.get('comment_post_id')}`;
    case REPORT_TARGETS.USER:
      return report.reportedUser ? `/u/${report.reportedUser.username}` : null;
    case REPORT_TARGETS.MARKETPLACE_POST:
      return `/marketplace/${report.target_id}`;
    case REPORT_TARGETS.MARKETPLACE_COMMENT:
      return `/marketplace/${report.get('comment_product_id')}`;
    default:
      return null; // mensajes (privados y de grupo): el administrador solo ve el mensaje reportado, nunca el chat
  }
}

// Formato único de un reporte en el panel
function formatReport(report) {
  const summary = (user) => (user ? usersService.formatUserSummary(user) : null);
  return {
    id: report.id,
    target_type: report.target_type,
    target_id: report.target_id,
    category: report.category,
    details: report.details,
    target_snapshot: report.target_snapshot,
    status: report.status,
    created_at: report.createdAt,
    reporter: summary(report.reporter),
    reported_user: summary(report.reportedUser),
    reviewed_by: summary(report.reviewer),
    reviewed_at: report.reviewed_at,
    same_target_count: report.get('same_target_count'),
    target_exists: report.get('target_exists'),
    target_link: buildTargetLink(report),
  };
}

// Paginación por PÁGINA, del más reciente al más antiguo. status (por defecto pending), type y category ya
// vienen validados por el controller. Dos consultas: COUNT + página (los include son 1 a 1: no duplican filas).
// admin no ve los reportes sobre sí mismo.
async function listReports(admin, { status = REPORT_STATUS.PENDING, type, category, page = 1, limit } = {}) {
  const size = Math.min(limit || DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
  const where = { status, [Op.and]: [excludeOwnReports(admin)] };
  if (type) where.target_type = type;
  if (category) where.category = category;

  const [total, rows] = await Promise.all([
    Report.count({ where }),
    Report.findAll({
      where,
      attributes: reportAttributes(admin),
      include: reportIncludes(),
      order: [['createdAt', 'DESC'], ['id', 'DESC']],
      limit: size,
      offset: (page - 1) * size,
    }),
  ]);

  return { reports: rows.map(formatReport), total, page, total_pages: Math.ceil(total / size) };
}

async function getFormattedReport(admin, reportId) {
  const report = await Report.findByPk(reportId, { attributes: reportAttributes(admin), include: reportIncludes() });
  return formatReport(report);
}

// --- Contenido reportado (vista de moderación) ---

// Autor de un mensaje (privado o de grupo) con rol y avatar
const senderInclude = () => ({ model: User, as: 'sender', attributes: ['id', 'username', 'full_name'], include: usersService.userIncludes() });

function formatModerationMessage(message) {
  return {
    id: message.id,
    content: message.content,
    created_at: message.createdAt,
    sender: message.sender ? usersService.formatUserSummary(message.sender) : null,
    group: message.group ? { id: message.group.id, name: message.group.name } : null,
  };
}

// Perfil del usuario reportado SIN sus publicaciones (aunque la cuenta sea privada o esté suspendida)
function formatModerationUser(user) {
  return {
    ...usersService.formatUserSummary(user),
    bio: user.profile ? user.profile.bio : null,
    is_private: user.profile ? user.profile.is_private : true,
    is_active: user.is_active,
    created_at: user.createdAt,
  };
}

// Carga el contenido ACTUAL del objetivo según su tipo, SIN las reglas de visibilidad (assertCanView): es la vista
// de moderación limitada a lo reportado. Si ya no existe → null.
async function loadTargetContent(admin, report) {
  const id = report.target_id;
  switch (report.target_type) {
    case REPORT_TARGETS.POST: {
      const post = await postsService.findPostForModeration(admin, id);
      return post && { post };
    }
    case REPORT_TARGETS.COMMENT:
      return postsService.findCommentForModeration(admin, id);
    case REPORT_TARGETS.MARKETPLACE_POST: {
      const product = await marketplaceService.findProductForModeration(admin, id);
      return product && { product };
    }
    case REPORT_TARGETS.MARKETPLACE_COMMENT:
      return marketplaceService.findCommentForModeration(admin, id);
    case REPORT_TARGETS.USER: {
      const user = await User.findByPk(id, { include: usersService.userIncludes() });
      return user && { user: formatModerationUser(user) };
    }
    case REPORT_TARGETS.MESSAGE: {
      // Solo ese mensaje, nunca la conversación
      const message = await Message.findByPk(id, { include: [senderInclude()] });
      return message && { message: formatModerationMessage(message) };
    }
    case REPORT_TARGETS.GROUP_MESSAGE: {
      const message = await GroupMessage.findByPk(id, {
        include: [senderInclude(), { model: UserGroup, as: 'group', attributes: ['id', 'name'] }],
      });
      return message && { message: formatModerationMessage(message) };
    }
    default:
      return null;
  }
}

// GET /admin/reports/:id/content: el contenido reportado, actual y completo, para que el Administrador lo revise
// aunque las reglas de visibilidad no se lo dejen ver (ej. un post de nivel Amigos de una cuenta privada que no es
// su amiga). Solo lo reportado: un mensaje sin su conversación, un perfil sin sus publicaciones.
// Un reporte sobre el propio admin → 404 (excludeOwnReports). Todo es de solo lectura (can_interact: false).
// → { exists: true, target_type, can_interact: false, post? | comment? + post? | product? | user? | message? }
//   o { exists: false, target_type, target_snapshot } si ya se borró (el frontend muestra la copia).
async function getReportContent(admin, reportId) {
  const report = await Report.findOne({ where: { id: reportId, [Op.and]: [excludeOwnReports(admin)] } });
  if (!report) throw new HttpError(404, 'Reporte no encontrado');
  const content = await loadTargetContent(admin, report);
  if (!content) return { exists: false, target_type: report.target_type, target_snapshot: report.target_snapshot };
  return { exists: true, target_type: report.target_type, can_interact: false, ...content };
}

// --- Resolver (administrador) ---

// Borra el contenido reutilizando las funciones de borrado de cada dominio (como Administrador). moderation:
// { reasonCategory, message, reportId }: cada función crea el aviso content_removed para el autor (con la copia del
// contenido en ese momento). Si ya no existe (404), no hay nada que borrar: el reporte solo se marca como revisado.
async function deleteTarget(admin, report, moderation) {
  try {
    switch (report.target_type) {
      case REPORT_TARGETS.POST:
        return await postsService.deletePost(admin, report.target_id, moderation);
      case REPORT_TARGETS.COMMENT:
        return await postsService.deleteComment(admin, report.target_id, moderation);
      case REPORT_TARGETS.MESSAGE:
        return await chatService.deleteMessage(admin, report.target_id, moderation);
      case REPORT_TARGETS.GROUP_MESSAGE:
        return await groupsService.deleteGroupMessage(admin, report.target_id, moderation);
      case REPORT_TARGETS.MARKETPLACE_POST:
        return await marketplaceService.deleteProduct(admin, report.target_id, moderation);
      case REPORT_TARGETS.MARKETPLACE_COMMENT:
        return await marketplaceService.deleteComment(admin, report.target_id, moderation);
      case REPORT_TARGETS.USER:
        throw new HttpError(400, 'A un usuario no se le puede eliminar el contenido: usa "Suspender usuario"');
      default:
        throw new HttpError(400, NOT_AVAILABLE);
    }
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) return undefined;
    throw error;
  }
}

// Suspende al autor reutilizando adminService.setStatus (assertCanManageUser + avisos en tiempo real).
async function suspendTarget(admin, report) {
  if (!report.reported_user_id) {
    throw new HttpError(404, 'El usuario reportado ya no existe');
  }
  await adminService.setStatus(admin, report.reported_user_id, false);
}

// Imágenes ACTUALES del contenido reportado (posts y productos; [] si ya no existe o no tiene), para el aviso
function targetImageIds(report) {
  if (report.target_type === REPORT_TARGETS.POST) return postsService.postImageIds(report.target_id);
  if (report.target_type === REPORT_TARGETS.MARKETPLACE_POST) return marketplaceService.productImageIds(report.target_id);
  return [];
}

// Advertencia al autor del contenido reportado (aviso warning con la copia que se guardó al reportar y las imágenes
// del contenido, que el aviso conserva aunque después el autor lo borre).
// Nunca lleva datos de quien reportó (solo el id del reporte, que el usuario no ve).
// imageIds: con delete_content + also_warn se toman ANTES de borrar (después ya no existirían).
async function warnAuthor(admin, report, { reasonCategory, message }, imageIds) {
  if (!report.reported_user_id) throw new HttpError(404, 'El usuario reportado ya no existe');
  await moderationService.createModerationAction({
    userId: report.reported_user_id,
    moderatorId: admin.id,
    type: MODERATION_TYPES.WARNING,
    contentType: report.target_type,
    snapshot: report.target_snapshot,
    reasonCategory,
    message,
    reportId: report.id,
    imageIds: imageIds ?? (await targetImageIds(report)),
  });
}

// Aplica action al reporte y marca como resueltos TODOS los pendientes del mismo contenido
// (mismo target_type y target_id), con reviewed_by y reviewed_at.
// moderation: { reasonCategory, message, alsoWarn } para warn y delete_content (ya validados en el controller).
// → { report (actualizado), resolved_count (cuántos se resolvieron), pending_count }
// Un reporte sobre el propio admin → 404 (para él no existe).
async function resolveReport(admin, reportId, action, moderation = {}) {
  const report = await Report.findOne({ where: { id: reportId, [Op.and]: [excludeOwnReports(admin)] } });
  if (!report) throw new HttpError(404, 'Reporte no encontrado');
  if (report.status !== REPORT_STATUS.PENDING) {
    throw new HttpError(409, 'Este reporte ya fue resuelto');
  }

  const { reasonCategory, message, alsoWarn } = moderation;
  if (action === REPORT_ACTIONS.DELETE_CONTENT) {
    const imageIds = alsoWarn ? await targetImageIds(report) : [];
    await deleteTarget(admin, report, { reasonCategory, message, reportId: report.id });
    if (alsoWarn) await warnAuthor(admin, report, { reasonCategory, message }, imageIds);
  }
  if (action === REPORT_ACTIONS.WARN) await warnAuthor(admin, report, { reasonCategory, message });
  if (action === REPORT_ACTIONS.SUSPEND_USER) await suspendTarget(admin, report);

  const status = action === REPORT_ACTIONS.DISMISS ? REPORT_STATUS.DISMISSED : REPORT_STATUS.REVIEWED;
  const [resolved_count] = await Report.update(
    { status, reviewed_by: admin.id, reviewed_at: new Date() },
    {
      where: {
        target_type: report.target_type,
        target_id: report.target_id,
        status: REPORT_STATUS.PENDING, // los ya resueltos conservan su revisión
      },
    }
  );

  emitPendingCount(REPORT_EVENTS.COUNT);
  const [formatted, pending_count] = await Promise.all([getFormattedReport(admin, report.id), countPending(admin)]);
  return { report: formatted, resolved_count, pending_count };
}

module.exports = {
  excludeOwnReports,
  resolveReportTarget,
  countPending,
  createReport,
  listReports,
  getReportContent,
  resolveReport,
};
