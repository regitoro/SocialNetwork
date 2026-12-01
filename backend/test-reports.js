// Prueba de extremo a extremo de los reportes: POST /api/reports, la revisión en /api/admin/reports
// (lista, contador, acciones) y el evento report:new de Socket.IO.
// Requisitos: el backend corriendo (npm run dev) y el seed aplicado (npm run seed).
// Uso: npm run test:reports
// Crea usuarios temporales y al final los borra (sus reportes se borran en cascada).
const { io } = require('socket.io-client');
const { Report, Message, User, ModerationAction } = require('./src/models');
const { MODERATION_TYPES } = require('./src/libs/moderation');
const moderationService = require('./src/service/moderation.service');
const { NOTIFICATION_TYPES } = require('./src/libs/notificationTypes');
const { ROLES } = require('./src/libs/roles');
const { LEVELS } = require('./src/libs/levels');
const { REPORT_TARGETS, REPORT_CATEGORIES, REPORT_STATUS, REPORT_ACTIONS, REPORT_EVENTS } = require('./src/libs/reports');
const { call, check, show, createUser, multipartForm, makeImage, fileExists, run } = require('./test-helpers');

const SOCKET_URL = `http://localhost:${(process.env.PORT || '3001').trim()}`;
const WAIT_MS = 2000;
const openSockets = [];

function connect(user) {
  return new Promise((resolve, reject) => {
    const socket = io(SOCKET_URL, { auth: { token: user.token }, reconnection: false, forceNew: true });
    openSockets.push(socket);
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });
}

// Empieza a escuchar ANTES de la acción → payload, o null si no llegó a tiempo
function nextEvent(socket, event, ms = WAIT_MS) {
  return new Promise((resolve) => {
    const handler = (payload) => {
      clearTimeout(timer);
      resolve(payload ?? true);
    };
    const timer = setTimeout(() => {
      socket.off(event, handler);
      resolve(null);
    }, ms);
    socket.once(event, handler);
  });
}

const report = (user, target_type, target_id, category = REPORT_CATEGORIES.SPAM, details) =>
  call('POST', '/reports', user.token, { target_type, target_id, category, details });
// extra: { reason_category, message, also_warn } (warn y delete_content piden el motivo)
const resolve = (admin, id, action, extra = {}) => call('PATCH', `/admin/reports/${id}`, admin.token, { action, ...extra });
const REASON = { reason_category: REPORT_CATEGORIES.SPAM };
const list = (admin, query = {}) => call('GET', `/admin/reports?${new URLSearchParams({ limit: 50, ...query })}`, admin.token);
const pendingCount = async (admin) => (await call('GET', '/admin/reports/pending-count', admin.token)).data.pending_count;
// Busca un reporte por id en la lista (con los filtros dados)
const findInList = async (admin, id, query) => (await list(admin, query)).data.reports.find((r) => r.id === id);

async function main() {
  try {
    await tests();
  } finally {
    openSockets.forEach((socket) => socket.disconnect()); // si no, el proceso no termina
  }
}

async function tests() {
  const admin = await createUser('admin', ROLES.ADMINISTRADOR);
  const admin2 = await createUser('admin2', ROLES.ADMINISTRADOR);
  const ana = await createUser('ana'); // pública: autora del contenido reportado
  const beto = await createUser('beto');
  const carla = await createUser('carla'); // pública
  await call('PATCH', '/users/me/privacy', ana.token, { is_private: false });
  await call('PATCH', '/users/me/privacy', carla.token, { is_private: false });
  await call('PATCH', '/users/me', ana.token, { bio: 'Hola, soy Ana' });

  // --- Contenido de Ana: post con imagen, comentario y post Privado ---
  const post = await call('POST', '/posts', ana.token, multipartForm({ content: 'Post de Ana' }, [await makeImage()]));
  const postId = post.data.post.id;
  const comment = await call('POST', `/posts/${postId}/comments`, ana.token, { content: 'Comentario de Ana' });
  const commentId = comment.data.comment.id;
  const levels = (await call('GET', '/posts/levels', ana.token)).data.levels;
  const privadoId = levels.find((level) => level.name === LEVELS.PRIVADO).id;
  const privatePost = await call('POST', '/posts', ana.token, { content: 'Solo yo', level_id: privadoId });

  // --- Conversación Beto ↔ Carla (Carla es pública) ---
  const conversation = await call('POST', '/chat/conversations', beto.token, { user_id: carla.user.id });
  const conversationId = conversation.data.conversation.id;
  await call('POST', `/chat/conversations/${conversationId}/messages`, beto.token, { content: 'Hola Carla' });
  const carlaMsg = await call('POST', `/chat/conversations/${conversationId}/messages`, carla.token, { content: 'Mensaje ofensivo' });
  const messageId = carlaMsg.data.message.id;

  // --- Crear reportes (y report:new a los administradores) ---
  const adminSocket = await connect(admin);
  const before = await pendingCount(admin);
  const newEvent = nextEvent(adminSocket, REPORT_EVENTS.NEW);
  const postReport = await report(beto, REPORT_TARGETS.POST, postId, REPORT_CATEGORIES.SPAM, '  Es publicidad  ');
  show('POST /reports (post)', postReport);
  check('reportar un post → 201', postReport.status === 201 && postReport.data.report.status === REPORT_STATUS.PENDING);
  const eventPayload = await newEvent;
  check(`socket: el administrador recibe ${REPORT_EVENTS.NEW} con el nuevo pendiente`, eventPayload?.pending_count === before + 1, JSON.stringify(eventPayload));

  const postRow = await Report.findByPk(postReport.data.report.id);
  check('post: reported_user_id = autora', postRow.reported_user_id === ana.user.id);
  check('post: snapshot con el texto y las imágenes', postRow.target_snapshot === 'Post de Ana\n\n[1 imagen]', postRow.target_snapshot);
  check('post: details con trim', postRow.details === 'Es publicidad');

  const commentReport = await report(beto, REPORT_TARGETS.COMMENT, commentId, REPORT_CATEGORIES.HARASSMENT);
  check('reportar un comentario → 201', commentReport.status === 201);
  const commentRow = await Report.findByPk(commentReport.data.report.id);
  check('comentario: autora y snapshot', commentRow.reported_user_id === ana.user.id && commentRow.target_snapshot === 'Comentario de Ana');

  const userReport = await report(beto, REPORT_TARGETS.USER, ana.user.id, REPORT_CATEGORIES.FALSE_INFO);
  check('reportar un usuario → 201', userReport.status === 201);
  const userRow = await Report.findByPk(userReport.data.report.id);
  check(
    'usuario: reported_user_id y snapshot con nombre, @usuario y bio',
    userRow.reported_user_id === ana.user.id && userRow.target_snapshot === `Usuario: ${ana.user.full_name} (@${ana.username})\nBio: Hola, soy Ana`,
    userRow.target_snapshot
  );

  const messageReport = await report(beto, REPORT_TARGETS.MESSAGE, messageId, REPORT_CATEGORIES.INAPPROPRIATE);
  check('reportar un mensaje → 201', messageReport.status === 201);
  const messageRow = await Report.findByPk(messageReport.data.report.id);
  check('mensaje: remitente y snapshot', messageRow.reported_user_id === carla.user.id && messageRow.target_snapshot === 'Mensaje ofensivo');

  // --- Lo que no se puede reportar ---
  const privateRes = await report(beto, REPORT_TARGETS.POST, privatePost.data.post.id);
  check('post Privado de otro → 404', privateRes.status === 404, privateRes.data?.message);
  check('post inexistente → 404', (await report(beto, REPORT_TARGETS.POST, 999999999)).status === 404);
  check('mensaje de una conversación ajena → 404', (await report(ana, REPORT_TARGETS.MESSAGE, messageId)).status === 404);
  const ownPost = await report(ana, REPORT_TARGETS.POST, postId);
  check('tu propio post → 400', ownPost.status === 400, ownPost.data?.message);
  check('tu propio comentario → 400', (await report(ana, REPORT_TARGETS.COMMENT, commentId)).status === 400);
  const self = await report(beto, REPORT_TARGETS.USER, beto.user.id);
  check('a ti mismo → 400', self.status === 400, self.data?.message);
  const dup = await report(beto, REPORT_TARGETS.POST, postId);
  check('reporte duplicado → 409', dup.status === 409 && dup.data.message === 'Ya reportaste este contenido', dup.data?.message);
  // Productos y preguntas del Marketplace: se prueban a fondo en test-marketplace.js
  check('pregunta del Marketplace que no existe → 404', (await report(beto, REPORT_TARGETS.MARKETPLACE_COMMENT, 999999999)).status === 404);
  check('tipo inventado → 400', (await report(beto, 'pizza', 1)).status === 400);
  check('categoría inválida → 400', (await call('POST', '/reports', beto.token, { target_type: 'post', target_id: postId, category: 'feo' })).status === 400);
  check('details de más de 500 → 400', (await report(carla, REPORT_TARGETS.POST, postId, 'spam', 'x'.repeat(501))).status === 400);

  // --- Permisos del panel ---
  const forbidden = await Promise.all([
    call('GET', '/admin/reports', beto.token),
    call('GET', '/admin/reports/pending-count', beto.token),
    call('PATCH', `/admin/reports/${postReport.data.report.id}`, beto.token, { action: 'dismiss' }),
  ]);
  check('no administrador → 403 en /admin/reports', forbidden.every((r) => r.status === 403), forbidden.map((r) => r.status).join(','));

  // --- Dos usuarios reportan el mismo post ---
  const carlaPostReport = await report(carla, REPORT_TARGETS.POST, postId, REPORT_CATEGORIES.OTHER);
  check('otro usuario reporta el mismo post → 201', carlaPostReport.status === 201);

  const pending = await list(admin, { type: REPORT_TARGETS.POST });
  show('GET /admin/reports?type=post (pendientes)', { status: pending.status, data: { ...pending.data, reports: pending.data.reports.slice(0, 1) } });
  const listedPost = pending.data.reports.find((r) => r.id === postReport.data.report.id);
  check('lista: por defecto solo pendientes', pending.data.reports.every((r) => r.status === REPORT_STATUS.PENDING));
  check('lista: same_target_count = 2', listedPost?.same_target_count === 2);
  check(
    'lista: campos del reporte',
    listedPost.reporter.id === beto.user.id && listedPost.reported_user.id === ana.user.id && listedPost.reviewed_by === null &&
      listedPost.target_exists === true && listedPost.target_link === `/posts/${postId}`
  );
  const ids = pending.data.reports.map((r) => r.id);
  check('lista: del más reciente al más antiguo', ids.indexOf(carlaPostReport.data.report.id) < ids.indexOf(postReport.data.report.id));
  const listedComment = await findInList(admin, commentReport.data.report.id, { type: REPORT_TARGETS.COMMENT });
  check('comentario: target_link al post', listedComment?.target_link === `/posts/${postId}`);
  const listedUser = await findInList(admin, userReport.data.report.id, { type: REPORT_TARGETS.USER });
  check('usuario: target_link al perfil', listedUser?.target_link === `/u/${ana.username}`);
  const listedMessage = await findInList(admin, messageReport.data.report.id, { type: REPORT_TARGETS.MESSAGE });
  check('mensaje: sin target_link', listedMessage && listedMessage.target_link === null && listedMessage.target_exists === true);
  const byCategory = await list(admin, { category: REPORT_CATEGORIES.HARASSMENT });
  check('filtro por categoría', byCategory.data.reports.every((r) => r.category === REPORT_CATEGORIES.HARASSMENT) && byCategory.data.reports.some((r) => r.id === commentReport.data.report.id));
  check('filtro inválido → 400', (await list(admin, { status: 'borrado' })).status === 400);

  const stats = await call('GET', '/admin/stats', admin.token);
  const count = await pendingCount(admin);
  check('stats.pending_reports = pending-count', stats.data.pending_reports === count && count >= 5, `${stats.data.pending_reports} / ${count}`);

  // --- Acciones ---
  check('acción inválida → 400', (await resolve(admin, postReport.data.report.id, 'borrar')).status === 400);
  check('reporte inexistente → 404', (await resolve(admin, 999999999, 'dismiss')).status === 404);
  check('delete_content sobre un usuario → 400', (await resolve(admin, userReport.data.report.id, REPORT_ACTIONS.DELETE_CONTENT, REASON)).status === 400);

  // Descartar el comentario (antes de borrar el post: el comentario se borraría en cascada)
  const dismissed = await resolve(admin, commentReport.data.report.id, REPORT_ACTIONS.DISMISS);
  check(
    'dismiss → descartado con reviewed_by y reviewed_at',
    dismissed.status === 200 && dismissed.data.report.status === REPORT_STATUS.DISMISSED &&
      dismissed.data.report.reviewed_by?.id === admin.user.id && Boolean(dismissed.data.report.reviewed_at)
  );
  check('el comentario sigue existiendo', (await call('GET', `/posts/${postId}/comments`, beto.token)).data.comments.length === 1);

  // Eliminar el post: resuelve los DOS reportes del mismo post
  const noReasonDelete = await resolve(admin, carlaPostReport.data.report.id, REPORT_ACTIONS.DELETE_CONTENT);
  check('delete_content sin reason_category → 400', noReasonDelete.status === 400, noReasonDelete.data?.message);
  check('y el post no se borró', (await call('GET', `/posts/${postId}`, beto.token)).status === 200);
  const countEvent = nextEvent(adminSocket, REPORT_EVENTS.COUNT);
  const deleted = await resolve(admin, carlaPostReport.data.report.id, REPORT_ACTIONS.DELETE_CONTENT, {
    reason_category: REPORT_CATEGORIES.SPAM,
    message: 'Publicidad no permitida',
  });
  show('PATCH /admin/reports/:id (delete_content)', deleted);
  check('delete_content → revisado, resolved_count = 2', deleted.status === 200 && deleted.data.report.status === REPORT_STATUS.REVIEWED && deleted.data.resolved_count === 2);
  check(`socket: ${REPORT_EVENTS.COUNT} con el nuevo número`, (await countEvent)?.pending_count === deleted.data.pending_count);
  check('el post se borró', (await call('GET', `/posts/${postId}`, beto.token)).status === 404);
  const otherRow = await Report.findByPk(postReport.data.report.id);
  check('el otro reporte del post también quedó revisado', otherRow.status === REPORT_STATUS.REVIEWED && otherRow.reviewed_by === admin.user.id);
  const reviewedPost = await findInList(admin, postReport.data.report.id, { status: REPORT_STATUS.REVIEWED, type: REPORT_TARGETS.POST });
  check(
    'revisado: snapshot conservado, target_exists = false, sin enlace',
    reviewedPost?.target_snapshot === 'Post de Ana\n\n[1 imagen]' && reviewedPost.target_exists === false && reviewedPost.target_link === null
  );
  check('resolver un reporte ya resuelto → 409', (await resolve(admin, postReport.data.report.id, REPORT_ACTIONS.REVIEW)).status === 409);

  // Contenido que ya no existe: delete_content solo lo marca como revisado
  const anaPost2 = await call('POST', '/posts', ana.token, { content: 'Otro post' });
  const goneReport = await report(beto, REPORT_TARGETS.POST, anaPost2.data.post.id);
  await call('DELETE', `/posts/${anaPost2.data.post.id}`, ana.token);
  const gone = await resolve(admin, goneReport.data.report.id, REPORT_ACTIONS.DELETE_CONTENT, REASON);
  check('delete_content de algo ya borrado → 200 revisado', gone.status === 200 && gone.data.report.status === REPORT_STATUS.REVIEWED);

  // Eliminar el mensaje (los participantes reciben message:deleted)
  const carlaSocket = await connect(carla);
  const msgDeleted = nextEvent(carlaSocket, 'message:deleted');
  const delMsg = await resolve(admin, messageReport.data.report.id, REPORT_ACTIONS.DELETE_CONTENT, REASON);
  check('delete_content de un mensaje → 200', delMsg.status === 200 && delMsg.data.report.status === REPORT_STATUS.REVIEWED);
  check('el mensaje se borró', (await Message.findByPk(messageId)) === null);
  check('socket: message:deleted al participante', (await msgDeleted)?.message_id === messageId);

  // =====================================================================================
  // Avisos de moderación: advertencias y contenido eliminado
  // =====================================================================================
  const anaSocket = await connect(ana);
  const actionsOf = (user) => ModerationAction.findAll({ where: { user_id: user.user.id }, order: [['id', 'ASC']] });
  // ¿Aparece algo de quien reportó (Beto o Carla) en esta respuesta?
  const leaksReporter = (data) => {
    const text = JSON.stringify(data);
    return text.includes(beto.user.username) || text.includes(carla.user.username) || text.includes('report_id') || text.includes('reporter');
  };

  // --- delete_content (arriba): Ana recibió content_removed con el snapshot del post ---
  const [removedPost] = await actionsOf(ana);
  check(
    'delete_content crea el aviso content_removed con el snapshot del post',
    removedPost?.type === MODERATION_TYPES.CONTENT_REMOVED && removedPost.content_type === 'post' &&
      removedPost.content_snapshot === 'Post de Ana\n\n[1 imagen]' && removedPost.reason_category === REPORT_CATEGORIES.SPAM &&
      removedPost.message === 'Publicidad no permitida' && removedPost.report_id === carlaPostReport.data.report.id
  );
  const anaNotifications = (await call('GET', '/notifications', ana.token)).data.notifications;
  const removedNotification = anaNotifications.find((n) => n.type === NOTIFICATION_TYPES.CONTENT_REMOVED && n.reference_id === removedPost?.id);
  check('Ana recibe la notificación content_removed, sin actor', Boolean(removedNotification) && removedNotification.actor === null);
  check('la notificación no revela quién reportó', !leaksReporter(removedNotification));
  const carlaRemoved = (await actionsOf(carla)).find((a) => a.content_type === 'message');
  check('delete_content de un mensaje: aviso al remitente con el texto', carlaRemoved?.content_snapshot === 'Mensaje ofensivo');

  // --- warn: advertencia sin borrar nada ---
  const warnPost = await call('POST', '/posts', ana.token, { content: 'Post con insultos' });
  const warnReport = await report(beto, REPORT_TARGETS.POST, warnPost.data.post.id, REPORT_CATEGORIES.HARASSMENT);
  check('warn sin reason_category → 400', (await resolve(admin, warnReport.data.report.id, REPORT_ACTIONS.WARN)).status === 400);
  check('warn con un motivo inválido → 400', (await resolve(admin, warnReport.data.report.id, REPORT_ACTIONS.WARN, { reason_category: 'feo' })).status === 400);
  const warningEvent = nextEvent(anaSocket, 'notification:new');
  const warned = await resolve(admin, warnReport.data.report.id, REPORT_ACTIONS.WARN, {
    reason_category: REPORT_CATEGORIES.HARASSMENT,
    message: '  Evita los insultos  ',
  });
  check('warn → 200 y el reporte queda revisado', warned.status === 200 && warned.data.report.status === REPORT_STATUS.REVIEWED);
  check('warn no borra el contenido', (await call('GET', `/posts/${warnPost.data.post.id}`, ana.token)).status === 200);
  const warning = (await actionsOf(ana)).at(-1);
  check(
    'warn crea el aviso warning (motivo, mensaje con trim y snapshot del reporte)',
    warning.type === MODERATION_TYPES.WARNING && warning.reason_category === REPORT_CATEGORIES.HARASSMENT &&
      warning.message === 'Evita los insultos' && warning.content_snapshot === 'Post con insultos' && warning.content_type === 'post'
  );
  const warningPayload = (await warningEvent)?.notification;
  check(
    'socket: Ana recibe moderation_warning sin actor ni datos de quien reportó',
    warningPayload?.type === NOTIFICATION_TYPES.MODERATION_WARNING && warningPayload.reference_id === warning.id &&
      warningPayload.actor === null && !leaksReporter(warningPayload)
  );

  // --- delete_content con also_warn: borra y además advierte ---
  const bothPost = await call('POST', '/posts', ana.token, { content: 'Spam repetido' });
  const bothReport = await report(beto, REPORT_TARGETS.POST, bothPost.data.post.id);
  const beforeBoth = (await actionsOf(ana)).length;
  const both = await resolve(admin, bothReport.data.report.id, REPORT_ACTIONS.DELETE_CONTENT, { reason_category: REPORT_CATEGORIES.SPAM, also_warn: true });
  const bothActions = (await actionsOf(ana)).slice(beforeBoth);
  check(
    'delete_content + also_warn → content_removed y warning',
    both.status === 200 && bothActions.length === 2 && bothActions.some((a) => a.type === MODERATION_TYPES.WARNING) &&
      bothActions.some((a) => a.type === MODERATION_TYPES.CONTENT_REMOVED)
  );
  check('also_warn que no es booleano → 400', (await resolve(admin, warnReport.data.report.id, REPORT_ACTIONS.DELETE_CONTENT, { reason_category: 'spam', also_warn: 'si' })).status === 400);

  // --- Borrado directo como Administrador ---
  const direct = await call('POST', '/posts', ana.token, { content: 'Post para borrar directo' });
  const noReason = await call('DELETE', `/posts/${direct.data.post.id}`, admin.token);
  check('el Administrador borra un post ajeno sin motivo → 400', noReason.status === 400, noReason.data?.message);
  check('y el post sigue existiendo', (await call('GET', `/posts/${direct.data.post.id}`, ana.token)).status === 200);
  const beforeDirect = (await actionsOf(ana)).length;
  const withReason = await call('DELETE', `/posts/${direct.data.post.id}`, admin.token, { reason_category: REPORT_CATEGORIES.INAPPROPRIATE, message: 'No es apropiado' });
  const directAction = (await actionsOf(ana)).at(-1);
  check(
    'con motivo → 204 y aviso content_removed (sin reporte)',
    withReason.status === 204 && (await actionsOf(ana)).length === beforeDirect + 1 &&
      directAction.type === MODERATION_TYPES.CONTENT_REMOVED && directAction.report_id === null && directAction.content_snapshot === 'Post para borrar directo'
  );
  const adminOwn = await call('POST', '/posts', admin.token, { content: 'Post del admin' });
  const adminActions = (await actionsOf(admin)).length;
  check('el Administrador borra su propio post sin motivo → 204', (await call('DELETE', `/posts/${adminOwn.data.post.id}`, admin.token)).status === 204);
  check('sin aviso al borrar lo propio', (await actionsOf(admin)).length === adminActions);

  // --- El autor borra lo suyo, o el autor del post borra un comentario en su post: sin aviso ---
  const ownPost2 = await call('POST', '/posts', ana.token, { content: 'Lo borro yo' });
  const betoComment = await call('POST', `/posts/${warnPost.data.post.id}/comments`, beto.token, { content: 'Comentario de Beto' });
  const [anaBefore, betoBefore] = [(await actionsOf(ana)).length, (await actionsOf(beto)).length];
  check('el autor borra su post → 204', (await call('DELETE', `/posts/${ownPost2.data.post.id}`, ana.token)).status === 204);
  check('el autor del post borra un comentario ajeno en su post → 200', (await call('DELETE', `/posts/comments/${betoComment.data.comment.id}`, ana.token)).status === 200);
  check('en esos casos no se crea ningún aviso', (await actionsOf(ana)).length === anaBefore && (await actionsOf(beto)).length === betoBefore);
  const anaComment = await call('POST', `/posts/${warnPost.data.post.id}/comments`, ana.token, { content: 'Comentario a moderar' });
  check('el Administrador borra un comentario ajeno sin motivo → 400', (await call('DELETE', `/posts/comments/${anaComment.data.comment.id}`, admin.token)).status === 400);
  await call('DELETE', `/posts/comments/${anaComment.data.comment.id}`, admin.token, { reason_category: REPORT_CATEGORIES.OTHER });
  check('con motivo → aviso del comentario', (await actionsOf(ana)).at(-1).content_type === 'comment');

  // --- Admin de un grupo borra la publicación de otro miembro (admin) ---
  const group = await call('POST', '/groups', beto.token, { name: 'Grupo moderación', type: 'work' });
  const groupId = group.data.group.id;
  await call('POST', `/groups/${groupId}/members`, beto.token, { user_id: ana.user.id });
  await call('PATCH', `/groups/${groupId}/members/${ana.user.id}/role`, beto.token, { role: 'admin' });
  const groupPost = await call('POST', `/groups/${groupId}/posts`, ana.token, { content: 'Post de Ana en el grupo' });
  check('el admin del grupo borra un post ajeno sin motivo → 400', (await call('DELETE', `/posts/${groupPost.data.post.id}`, beto.token)).status === 400);
  const groupDelete = await call('DELETE', `/posts/${groupPost.data.post.id}`, beto.token, { reason_category: REPORT_CATEGORIES.OTHER, message: 'Fuera de tema' });
  const groupAction = (await actionsOf(ana)).at(-1);
  check(
    'con motivo → 204 y aviso content_removed para el autor',
    groupDelete.status === 204 && groupAction.type === MODERATION_TYPES.CONTENT_REMOVED &&
      groupAction.moderator_id === beto.user.id && groupAction.content_snapshot === 'Post de Ana en el grupo'
  );
  await call('DELETE', `/groups/${groupId}`, beto.token); // created_by es RESTRICT: se borra antes que los usuarios

  // --- Endpoints del usuario ---
  const mine = await call('GET', '/users/me/moderation', ana.token);
  const total = (await actionsOf(ana)).length;
  check('GET /users/me/moderation → todos, del más reciente al más antiguo', mine.status === 200 && mine.data.actions.length === total && mine.data.actions[0].id > mine.data.actions.at(-1).id);
  check('mis avisos no revelan quién reportó ni el reporte', !leaksReporter(mine.data) && !('moderator' in mine.data.actions[0]));
  const pendingBefore = (await call('GET', '/users/me/moderation/pending', ana.token)).data.actions;
  check('pending: todos sin confirmar, del más antiguo al más nuevo', pendingBefore.length === total && pendingBefore[0].id < pendingBefore.at(-1).id);
  check('confirmar un aviso ajeno → 404', (await call('PATCH', `/users/me/moderation/${warning.id}/acknowledge`, beto.token)).status === 404);
  const ack = await call('PATCH', `/users/me/moderation/${warning.id}/acknowledge`, ana.token);
  check('confirmar el propio → 200 con acknowledged_at', ack.status === 200 && Boolean(ack.data.action.acknowledged_at));
  check('ya no está en los pendientes', (await call('GET', '/users/me/moderation/pending', ana.token)).data.actions.length === total - 1);

  // --- Panel del administrador ---
  const warningsTotal = (await actionsOf(ana)).filter((a) => a.type === MODERATION_TYPES.WARNING).length;
  const listed = (await call('GET', `/admin/users?q=${encodeURIComponent(ana.user.username)}`, admin.token)).data.users.find((u) => u.id === ana.user.id);
  check('GET /admin/users trae warnings_count', listed?.warnings_count === warningsTotal, `${listed?.warnings_count} vs ${warningsTotal}`);
  const history = await call('GET', `/admin/users/${ana.user.id}/moderation`, admin.token);
  check(
    'GET /admin/users/:id/moderation → historial con el moderador',
    history.status === 200 && history.data.actions.length === total && history.data.actions.some((a) => a.moderator?.id === admin.user.id)
  );
  check('el historial tampoco trae datos de quien reportó', !JSON.stringify(history.data).includes(carla.user.username));
  check('un no administrador no ve el historial → 403', (await call('GET', `/admin/users/${ana.user.id}/moderation`, beto.token)).status === 403);

  // --- Vista de moderación: GET /admin/reports/:id/content (sin las reglas de visibilidad) ---
  // Dani (cuenta privada, la de por defecto) publica con nivel Amigos y 2 imágenes; Eli, su amigo, lo reporta.
  // El administrador no es su amigo: /posts/:id le da 404, pero la vista de moderación le muestra todo.
  const dani = await createUser('dani');
  const eli = await createUser('eli');
  const request = await call('POST', `/users/${dani.user.id}/friend-request`, eli.token);
  await call('POST', `/users/friend-requests/${request.data.request_id}/accept`, dani.token);
  const amigosId = levels.find((level) => level.name === LEVELS.AMIGOS).id;
  const daniPost = await call(
    'POST',
    '/posts',
    dani.token,
    multipartForm({ content: 'Solo para mis amigos', level_id: amigosId }, [await makeImage(), await makeImage({ color: '#991b1b' })])
  );
  const daniPostId = daniPost.data.post.id;
  check('dani publica con nivel Amigos y 2 imágenes', daniPost.status === 201 && daniPost.data.post.images.length === 2);
  const daniReport = await report(eli, REPORT_TARGETS.POST, daniPostId, REPORT_CATEGORIES.INAPPROPRIATE);
  check('su amigo lo reporta → 201', daniReport.status === 201);
  const daniReportId = daniReport.data.report.id;
  check('el administrador (no es su amigo) → 404 en /posts/:id', (await call('GET', `/posts/${daniPostId}`, admin.token)).status === 404);

  const content = await call('GET', `/admin/reports/${daniReportId}/content`, admin.token);
  show('GET /admin/reports/:id/content (post de nivel Amigos de una cuenta privada)', content);
  const seen = content.data.post;
  check(
    'vista de moderación → 200 con el texto y las 2 imágenes',
    content.status === 200 && content.data.exists === true && seen?.id === daniPostId && seen.content === 'Solo para mis amigos' && seen.images.length === 2
  );
  check('trae nivel y autor', seen?.level === LEVELS.AMIGOS && seen?.author?.id === dani.user.id);
  check('es de solo lectura (can_interact: false)', content.data.can_interact === false && seen?.can_interact === false);
  check('un no administrador → 403', (await call('GET', `/admin/reports/${daniReportId}/content`, eli.token)).status === 403);
  check('reporte inexistente → 404', (await call('GET', '/admin/reports/2147483647/content', admin.token)).status === 404);
  check('id mayor que un integer → 400', (await call('GET', '/admin/reports/2147483648/content', admin.token)).status === 400);

  // Perfil privado: sin publicaciones; comentario con su post como contexto
  const daniUserReport = await report(eli, REPORT_TARGETS.USER, dani.user.id);
  const userContent = await call('GET', `/admin/reports/${daniUserReport.data.report.id}/content`, admin.token);
  check(
    'usuario: el perfil (aunque sea privado) sin sus publicaciones',
    userContent.data.user?.id === dani.user.id && userContent.data.user.is_private === true && userContent.data.posts === undefined
  );
  const daniComment = await call('POST', `/posts/${daniPostId}/comments`, dani.token, { content: 'Comentario privado' });
  const daniCommentReport = await report(eli, REPORT_TARGETS.COMMENT, daniComment.data.comment.id);
  const commentContent = await call('GET', `/admin/reports/${daniCommentReport.data.report.id}/content`, admin.token);
  check(
    'comentario: el comentario y su post como contexto',
    commentContent.data.comment?.content === 'Comentario privado' && commentContent.data.post?.id === daniPostId && commentContent.data.post.images.length === 2
  );

  // Contenido que ya se borró: { exists: false } con la copia del reporte
  const goneContent = await call('GET', `/admin/reports/${carlaPostReport.data.report.id}/content`, admin.token);
  check(
    'contenido borrado → { exists: false } con target_snapshot',
    goneContent.status === 200 && goneContent.data.exists === false && Boolean(goneContent.data.target_snapshot)
  );
  const goneMessage = await call('GET', `/admin/reports/${messageReport.data.report.id}/content`, admin.token);
  check('mensaje borrado → { exists: false }', goneMessage.data.exists === false);

  // --- Imágenes en los avisos de moderación (moderation_action_images) ---
  const fede = await createUser('fede');
  const twoImages = async () => [await makeImage(), await makeImage({ color: '#14532d' })];
  const myActions = async (user) => (await call('GET', '/users/me/moderation', user.token)).data.actions;
  const allExist = (images) => images.length > 0 && images.every((image) => fileExists(image.url));

  // 1) Un Administrador borra un post con 2 imágenes → el aviso las trae y los archivos siguen en uploads/
  const fedePost = await call('POST', '/posts', fede.token, multipartForm({ content: 'Post con fotos' }, await twoImages()));
  const fedePostImages = fedePost.data.post.images;
  const fedeRemoved = await call('DELETE', `/posts/${fedePost.data.post.id}`, admin.token, REASON);
  check('el Administrador borra el post con 2 imágenes → 204', fedeRemoved.status === 204);
  const removedAction = (await myActions(fede)).find((a) => a.type === MODERATION_TYPES.CONTENT_REMOVED && a.content_type === REPORT_TARGETS.POST);
  check(
    'el aviso content_removed trae las 2 imágenes, en su orden',
    removedAction?.images.length === 2 && removedAction.images.map((i) => i.id).join() === fedePostImages.map((i) => i.id).join(),
    JSON.stringify(removedAction?.images)
  );
  check('los archivos de esas imágenes siguen existiendo en uploads/', allExist(removedAction?.images ?? []));
  const pendingWithImages = (await call('GET', '/users/me/moderation/pending', fede.token)).data.actions.find((a) => a.id === removedAction?.id);
  check('/users/me/moderation/pending también trae las imágenes', pendingWithImages?.images.length === 2);
  const adminHistory = (await call('GET', `/admin/users/${fede.user.id}/moderation`, admin.token)).data.actions.find((a) => a.id === removedAction?.id);
  check('el historial del Administrador también trae las imágenes', adminHistory?.images.length === 2);

  // 2) Advertencia sobre un post con imágenes y después el autor lo borra → el aviso las conserva
  const warnedPost = await call('POST', '/posts', fede.token, multipartForm({ content: 'Post advertido' }, await twoImages()));
  await call('PATCH', '/users/me/privacy', fede.token, { is_private: false }); // para que Beto lo vea y lo reporte
  const warnedReport = await report(beto, REPORT_TARGETS.POST, warnedPost.data.post.id);
  const warnedRes = await resolve(admin, warnedReport.data.report.id, REPORT_ACTIONS.WARN, REASON);
  check('advertencia sobre un post con imágenes → 200', warnedRes.status === 200);
  const ownDelete = await call('DELETE', `/posts/${warnedPost.data.post.id}`, fede.token);
  check('el autor borra su post después → 204', ownDelete.status === 204);
  const warning2 = (await myActions(fede)).find((a) => a.type === MODERATION_TYPES.WARNING);
  check('la advertencia conserva las 2 imágenes', warning2?.images.length === 2, JSON.stringify(warning2?.images));
  check('y sus archivos siguen existiendo', allExist(warning2?.images ?? []));

  // 3) Un producto del Marketplace borrado por un Administrador → igual
  const categoryId = (await call('GET', '/marketplace/categories', fede.token)).data.categories[0].id;
  const product = await call(
    'POST',
    '/marketplace',
    fede.token,
    multipartForm({ title: 'Calculadora', price: '150', category_id: String(categoryId) }, await twoImages())
  );
  check('fede publica un producto con 2 imágenes → 201', product.status === 201, product.data?.message);
  const removedProduct = await call('DELETE', `/marketplace/${product.data.product.id}`, admin.token, REASON);
  check('el Administrador borra el producto → 204', removedProduct.status === 204);
  const productAction = (await myActions(fede)).find((a) => a.content_type === REPORT_TARGETS.MARKETPLACE_POST);
  check('el aviso del producto trae sus 2 imágenes', productAction?.images.length === 2);
  check('y sus archivos siguen existiendo', allExist(productAction?.images ?? []));

  // 4) Nadie más ve los avisos (ni sus imágenes)
  const betoActions = await myActions(beto);
  check('otro usuario no ve los avisos ajenos en su lista', !betoActions.some((a) => a.id === removedAction?.id));
  check('ni puede confirmarlos → 404', (await call('PATCH', `/users/me/moderation/${removedAction?.id}/acknowledge`, beto.token)).status === 404);
  check('ni ve el historial de otro → 403', (await call('GET', `/admin/users/${fede.user.id}/moderation`, beto.token)).status === 403);
  const ackWithImages = await call('PATCH', `/users/me/moderation/${removedAction?.id}/acknowledge`, fede.token);
  check('confirmar el aviso devuelve sus imágenes', ackWithImages.data.action?.images.length === 2);

  // 5) Borrar los avisos (como al borrar al usuario) limpia las imágenes que solo ellos conservaban
  const keptImages = [...removedAction.images, ...warning2.images, ...productAction.images];
  await moderationService.deleteModerationActions({ user_id: fede.user.id });
  check('deleteModerationActions borra los avisos', (await myActions(fede)).length === 0);
  check('y los archivos que solo ellos conservaban', keptImages.every((image) => !fileExists(image.url)));

  // --- Reportes sobre un administrador: él no los ve ni los resuelve; los revisan los demás ---
  // X = admin2 (el reportado), Y = admin (otro administrador)
  const xPost = await call('POST', '/posts', admin2.token, { content: 'Post del administrador X' });
  const xSocket = await connect(admin2);
  const ySocket = await connect(admin);
  const [xBefore, yBefore] = await Promise.all([pendingCount(admin2), pendingCount(admin)]);
  const xNew = nextEvent(xSocket, REPORT_EVENTS.NEW, 800);
  const yNew = nextEvent(ySocket, REPORT_EVENTS.NEW);
  const aboutX = await report(beto, REPORT_TARGETS.POST, xPost.data.post.id);
  const aboutXId = aboutX.data.report.id
  check('reportar un post del administrador X → 201', aboutX.status === 201);
  check(`X no recibe ${REPORT_EVENTS.NEW}`, (await xNew) === null);
  check(`Y recibe ${REPORT_EVENTS.NEW} con su contador`, (await yNew)?.pending_count === yBefore + 1);
  check('X no lo cuenta en pending-count', (await pendingCount(admin2)) === xBefore);
  check('X no lo cuenta en pending_reports de /admin/stats', (await call('GET', '/admin/stats', admin2.token)).data.pending_reports === xBefore);
  check('X no lo ve en la lista', !(await findInList(admin2, aboutXId)));
  check('Y lo ve en la lista', Boolean(await findInList(admin, aboutXId)));
  check('Y lo cuenta en pending-count', (await pendingCount(admin)) === yBefore + 1);
  const xResolve = await resolve(admin2, aboutXId, REPORT_ACTIONS.DISMISS);
  check('X intenta resolverlo → 404 y sigue pendiente', xResolve.status === 404 && (await Report.findByPk(aboutXId)).status === REPORT_STATUS.PENDING);
  check('X tampoco ve su contenido con la vista de moderación → 404', (await call('GET', `/admin/reports/${aboutXId}/content`, admin2.token)).status === 404);
  check('Y sí lo ve → 200', (await call('GET', `/admin/reports/${aboutXId}/content`, admin.token)).data.exists === true);
  const xCount = nextEvent(xSocket, REPORT_EVENTS.COUNT);
  const yResolve = await resolve(admin, aboutXId, REPORT_ACTIONS.DISMISS);
  check('Y lo resuelve → 200', yResolve.status === 200 && yResolve.data.report.status === REPORT_STATUS.DISMISSED);
  check(`X recibe ${REPORT_EVENTS.COUNT} con SU número (sin cambios)`, (await xCount)?.pending_count === xBefore);

  // Un reporte de USUARIO sobre un administrador: él tampoco lo ve, así que no puede usarlo para suspenderse (404).
  // Lo revisa otro administrador.
  const adminReport = await report(beto, REPORT_TARGETS.USER, admin2.user.id, REPORT_CATEGORIES.OTHER);
  const selfSuspend = await resolve(admin2, adminReport.data.report.id, REPORT_ACTIONS.SUSPEND_USER);
  check('suspend_user sobre ti mismo → 404 (no ves ese reporte) y sigue pendiente', selfSuspend.status === 404 && (await Report.findByPk(adminReport.data.report.id)).status === REPORT_STATUS.PENDING, selfSuspend.data?.message);
  check('review → revisado sin más acciones', (await resolve(admin, adminReport.data.report.id, REPORT_ACTIONS.REVIEW)).data.report.status === REPORT_STATUS.REVIEWED);
  check('admin2 sigue activo', (await User.findByPk(admin2.user.id)).is_active === true);

  // Suspender a Ana desde su reporte de usuario
  const suspended = await resolve(admin, userReport.data.report.id, REPORT_ACTIONS.SUSPEND_USER);
  check('suspend_user → 200 revisado', suspended.status === 200 && suspended.data.report.status === REPORT_STATUS.REVIEWED);
  check('la autora quedó suspendida', (await User.findByPk(ana.user.id)).is_active === false);
  check('su token ya no sirve (403)', (await call('GET', '/posts', ana.token)).status === 403);
}

run(main);
