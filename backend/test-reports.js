// Prueba de extremo a extremo de los reportes: POST /api/reports, la revisión en /api/admin/reports
// (lista, contador, acciones) y el evento report:new de Socket.IO.
// Requisitos: el backend corriendo (npm run dev) y el seed aplicado (npm run seed).
// Uso: npm run test:reports
// Crea usuarios temporales y al final los borra (sus reportes se borran en cascada).
const { io } = require('socket.io-client');
const { Report, Message, User } = require('./src/models');
const { ROLES } = require('./src/libs/roles');
const { LEVELS } = require('./src/libs/levels');
const { REPORT_TARGETS, REPORT_CATEGORIES, REPORT_STATUS, REPORT_ACTIONS, REPORT_EVENTS } = require('./src/libs/reports');
const { call, check, show, createUser, multipartForm, makeImage, run } = require('./test-helpers');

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
const resolve = (admin, id, action) => call('PATCH', `/admin/reports/${id}`, admin.token, { action });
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
    'usuario: reported_user_id y snapshot con username y bio',
    userRow.reported_user_id === ana.user.id && userRow.target_snapshot === `Usuario: ${ana.username}\nBio: Hola, soy Ana`,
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
  // Los productos ya se reportan (test-marketplace.js); los comentarios del Marketplace todavía no
  const market = await report(beto, REPORT_TARGETS.MARKETPLACE_COMMENT, 1);
  check(
    'tipo marketplace_comment → 400 "aún no disponible"',
    market.status === 400 && market.data.message === 'Este tipo de reporte aún no está disponible'
  );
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
  check('delete_content sobre un usuario → 400', (await resolve(admin, userReport.data.report.id, REPORT_ACTIONS.DELETE_CONTENT)).status === 400);

  // Descartar el comentario (antes de borrar el post: el comentario se borraría en cascada)
  const dismissed = await resolve(admin, commentReport.data.report.id, REPORT_ACTIONS.DISMISS);
  check(
    'dismiss → descartado con reviewed_by y reviewed_at',
    dismissed.status === 200 && dismissed.data.report.status === REPORT_STATUS.DISMISSED &&
      dismissed.data.report.reviewed_by?.id === admin.user.id && Boolean(dismissed.data.report.reviewed_at)
  );
  check('el comentario sigue existiendo', (await call('GET', `/posts/${postId}/comments`, beto.token)).data.comments.length === 1);

  // Eliminar el post: resuelve los DOS reportes del mismo post
  const countEvent = nextEvent(adminSocket, REPORT_EVENTS.COUNT);
  const deleted = await resolve(admin, carlaPostReport.data.report.id, REPORT_ACTIONS.DELETE_CONTENT);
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
  const gone = await resolve(admin, goneReport.data.report.id, REPORT_ACTIONS.DELETE_CONTENT);
  check('delete_content de algo ya borrado → 200 revisado', gone.status === 200 && gone.data.report.status === REPORT_STATUS.REVIEWED);

  // Eliminar el mensaje (los participantes reciben message:deleted)
  const carlaSocket = await connect(carla);
  const msgDeleted = nextEvent(carlaSocket, 'message:deleted');
  const delMsg = await resolve(admin, messageReport.data.report.id, REPORT_ACTIONS.DELETE_CONTENT);
  check('delete_content de un mensaje → 200', delMsg.status === 200 && delMsg.data.report.status === REPORT_STATUS.REVIEWED);
  check('el mensaje se borró', (await Message.findByPk(messageId)) === null);
  check('socket: message:deleted al participante', (await msgDeleted)?.message_id === messageId);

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
