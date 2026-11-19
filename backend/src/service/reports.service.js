const { UniqueConstraintError } = require('sequelize');
const sequelize = require('../libs/sequelize');
const { Report, User, Role, PostImage } = require('../models');
const { HttpError } = require('../libs/errors');
const { ROLES } = require('../libs/roles');
const { emitToUser } = require('../libs/socket');
const {
  REPORT_TARGETS,
  REPORT_STATUS,
  REPORT_ACTIONS,
  REPORT_EVENTS,
} = require('../libs/reports');
const postsService = require('./posts.service');
const chatService = require('./chat.service');
const groupsService = require('./groups.service');
const usersService = require('./users.service');
const adminService = require('./admin.service');

// Reportes: cualquier usuario reporta lo que puede ver; un Administrador los revisa (rutas en /admin).

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;
const NOT_AVAILABLE = 'Este tipo de reporte aún no está disponible';

// --- Objetivo del reporte (ÚNICO lugar con estas reglas) ---

// "3 imágenes" / "1 imagen"
const imagesLabel = (count) => `${count} ${count === 1 ? 'imagen' : 'imágenes'}`;

// Busca el contenido reportado, valida que user lo puede ver y devuelve su autor y una copia de su texto:
// → { reportedUserId, snapshot }
// - post / comment: reutiliza la visibilidad de posts.service (assertCanView); el comentario según su post.
// - message: user debe participar en la conversación.
// - group_message: user debe ser miembro activo del grupo (el Administrador ve solo el mensaje reportado).
// - user: el perfil debe estar activo.
// Si no existe o no se puede ver → 404 (no se revela que existe). Si es de user → 400.
async function resolveReportTarget(user, type, id) {
  let target;
  switch (type) {
    case REPORT_TARGETS.POST: {
      const post = await postsService.getViewablePost(user, id);
      const imagesCount = await PostImage.count({ where: { post_id: post.id } });
      const parts = [post.content, imagesCount > 0 ? `[${imagesLabel(imagesCount)}]` : null].filter(Boolean);
      target = { reportedUserId: post.user_id, snapshot: parts.join('\n\n') };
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
      target = { reportedUserId: reported.id, snapshot: `Usuario: ${reported.username}\nBio: ${bio || '(sin bio)'}` };
      break;
    }
    case REPORT_TARGETS.GROUP_MESSAGE: {
      const message = await groupsService.findMemberMessage(user, id);
      target = { reportedUserId: message.user_id, snapshot: message.content };
      break;
    }
    // TODO: marketplace_post y marketplace_comment cuando exista el Marketplace
    default:
      throw new HttpError(400, NOT_AVAILABLE);
  }

  if (target.reportedUserId === user.id) {
    throw new HttpError(400, 'No puedes reportar tu propio contenido');
  }
  return target;
}

// --- Contador de pendientes ---

function countPending() {
  return Report.count({ where: { status: REPORT_STATUS.PENDING } });
}

// Manda el número de pendientes a todos los administradores activos (todas sus pestañas). Nunca lanza.
async function emitPendingCount(event) {
  try {
    const [pending_count, admins] = await Promise.all([
      countPending(),
      User.findAll({
        where: { is_active: true, '$role.name$': ROLES.ADMINISTRADOR },
        attributes: ['id'],
        include: [{ model: Role, as: 'role', attributes: [] }],
      }),
    ]);
    admins.forEach((admin) => emitToUser(admin.id, event, { pending_count }));
  } catch (error) {
    console.error(`No se pudo emitir "${event}" a los administradores:`, error);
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

  emitPendingCount(REPORT_EVENTS.NEW); // sin await: la respuesta no espera a los avisos
  return { id: report.id, target_type, target_id, category, details: report.details, status: report.status, created_at: report.createdAt };
}

// --- Lista para el administrador ---

// Datos calculados en la MISMA consulta (subconsultas por fila, sin una consulta extra por reporte):
// - same_target_count: cuántos reportes tiene el mismo contenido.
// - target_exists: si el contenido sigue existiendo.
// - comment_post_id: post del comentario (para su enlace).
// "Report" es el alias de la tabla reports en el SQL que genera Sequelize.
const TARGET_EXISTS_SQL = `CASE "Report"."target_type"
  WHEN '${REPORT_TARGETS.POST}' THEN EXISTS (SELECT 1 FROM posts WHERE posts.id = "Report"."target_id")
  WHEN '${REPORT_TARGETS.COMMENT}' THEN EXISTS (SELECT 1 FROM comments WHERE comments.id = "Report"."target_id")
  WHEN '${REPORT_TARGETS.USER}' THEN EXISTS (SELECT 1 FROM users WHERE users.id = "Report"."target_id")
  WHEN '${REPORT_TARGETS.MESSAGE}' THEN EXISTS (SELECT 1 FROM messages WHERE messages.id = "Report"."target_id")
  WHEN '${REPORT_TARGETS.GROUP_MESSAGE}' THEN EXISTS (SELECT 1 FROM group_messages AS gmsg WHERE gmsg.id = "Report"."target_id")
  ELSE false
END`;

const reportAttributes = () => ({
  include: [
    [
      sequelize.literal(
        '(SELECT COUNT(*)::int FROM reports AS r WHERE r.target_type = "Report"."target_type" AND r.target_id = "Report"."target_id")'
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
  ],
});

const userInclude = (as) => ({ model: User, as, attributes: ['id', 'username'], include: usersService.userIncludes() });
const reportIncludes = () => [userInclude('reporter'), userInclude('reportedUser'), userInclude('reviewer')];

// Ruta del frontend para ver el contenido (null si ya no existe o si es un mensaje privado)
function buildTargetLink(report) {
  if (!report.get('target_exists')) return null;
  switch (report.target_type) {
    case REPORT_TARGETS.POST:
      return `/posts/${report.target_id}`;
    case REPORT_TARGETS.COMMENT:
      return `/posts/${report.get('comment_post_id')}`;
    case REPORT_TARGETS.USER:
      return report.reportedUser ? `/u/${report.reportedUser.username}` : null;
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
async function listReports({ status = REPORT_STATUS.PENDING, type, category, page = 1, limit } = {}) {
  const size = Math.min(limit || DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
  const where = { status };
  if (type) where.target_type = type;
  if (category) where.category = category;

  const [total, rows] = await Promise.all([
    Report.count({ where }),
    Report.findAll({
      where,
      attributes: reportAttributes(),
      include: reportIncludes(),
      order: [['createdAt', 'DESC'], ['id', 'DESC']],
      limit: size,
      offset: (page - 1) * size,
    }),
  ]);

  return { reports: rows.map(formatReport), total, page, total_pages: Math.ceil(total / size) };
}

async function getFormattedReport(reportId) {
  const report = await Report.findByPk(reportId, { attributes: reportAttributes(), include: reportIncludes() });
  return formatReport(report);
}

// --- Resolver (administrador) ---

// Borra el contenido reutilizando las funciones de borrado de cada dominio (como Administrador).
// Si ya no existe (404), no hay nada que borrar: el reporte solo se marca como revisado.
async function deleteTarget(admin, report) {
  try {
    switch (report.target_type) {
      case REPORT_TARGETS.POST:
        return await postsService.deletePost(admin, report.target_id);
      case REPORT_TARGETS.COMMENT:
        return await postsService.deleteComment(admin, report.target_id);
      case REPORT_TARGETS.MESSAGE:
        return await chatService.deleteMessage(admin, report.target_id);
      case REPORT_TARGETS.GROUP_MESSAGE:
        return await groupsService.deleteGroupMessage(admin, report.target_id);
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

// Aplica action al reporte y marca como resueltos TODOS los pendientes del mismo contenido
// (mismo target_type y target_id), con reviewed_by y reviewed_at.
// → { report (actualizado), resolved_count (cuántos se resolvieron), pending_count }
async function resolveReport(admin, reportId, action) {
  const report = await Report.findByPk(reportId);
  if (!report) throw new HttpError(404, 'Reporte no encontrado');
  if (report.status !== REPORT_STATUS.PENDING) {
    throw new HttpError(409, 'Este reporte ya fue resuelto');
  }

  if (action === REPORT_ACTIONS.DELETE_CONTENT) await deleteTarget(admin, report);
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
  const [formatted, pending_count] = await Promise.all([getFormattedReport(report.id), countPending()]);
  return { report: formatted, resolved_count, pending_count };
}

module.exports = {
  resolveReportTarget,
  countPending,
  createReport,
  listReports,
  resolveReport,
};
