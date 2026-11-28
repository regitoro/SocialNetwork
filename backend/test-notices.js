// Prueba de extremo a extremo de las noticias: /api/notices (permisos, validaciones, filtros, búsqueda,
// paginación, destacada) y la notificación masiva de las de prioridad alta (notifyMany) por Socket.IO.
// Requisitos: el backend corriendo (npm run dev) y el seed aplicado (npm run seed).
// Uso: npm run test:notices
// Crea usuarios temporales y al final los borra. notices.user_id es RESTRICT: antes se borran sus noticias.
const { io } = require('socket.io-client');
const { Op } = require('sequelize');
const sequelize = require('./src/libs/sequelize');
const { Notice, Notification, User } = require('./src/models');
const { ROLES } = require('./src/libs/roles');
const { NOTICE_PRIORITIES } = require('./src/libs/notices');
const { NOTIFICATION_TYPES, NOTIFICATION_EVENTS } = require('./src/libs/notificationTypes');
const noticesService = require('./src/service/notices.service');
const { suffix, call, check, show, createUser, run } = require('./test-helpers');

const SOCKET_URL = `http://localhost:${(process.env.PORT || '3001').trim()}`;
const WAIT_MS = 2000;
const openSockets = [];
const testUserIds = [];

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

const create = (user, body) => call('POST', '/notices', user.token, body);
const list = (user, query = {}) => call('GET', `/notices?${new URLSearchParams(query)}`, user.token);
const noticeRows = (noticeId) =>
  Notification.findAll({ where: { type: NOTIFICATION_TYPES.NOTICE, reference_id: noticeId }, raw: true });

async function newUser(name, role) {
  const user = await createUser(name, role);
  testUserIds.push(user.user.id);
  return user;
}

async function main() {
  try {
    await tests();
  } finally {
    openSockets.forEach((socket) => socket.disconnect()); // si no, el proceso no termina
    // RESTRICT: hay que borrar las noticias (y sus avisos) antes de que run() borre a los usuarios
    const notices = await Notice.findAll({ where: { user_id: testUserIds }, attributes: ['id'], raw: true });
    const ids = notices.map((n) => n.id);
    if (ids.length) {
      await Notification.destroy({ where: { type: NOTIFICATION_TYPES.NOTICE, reference_id: ids } });
      await Notice.destroy({ where: { id: ids } });
    }
  }
}

async function tests() {
  const admin = await newUser('admin', ROLES.ADMINISTRADOR);
  const admvo = await newUser('admvo', ROLES.ADMINISTRATIVO); // autor
  const admvo2 = await newUser('admvo2', ROLES.ADMINISTRATIVO);
  const docente = await newUser('docente', ROLES.DOCENTE);
  const alumno = await newUser('alumno');
  const suspended = await newUser('suspendido');

  // --- Permisos para crear ---
  const body = { title: `Aviso ${suffix}`, content: 'Contenido del aviso', priority: NOTICE_PRIORITIES.MEDIUM };
  const byAlumno = await create(alumno, body);
  check('Alumno crea → 403', byAlumno.status === 403, byAlumno.data?.message);
  check('Docente crea → 403', (await create(docente, body)).status === 403);

  // Una noticia de prioridad media → nadie recibe notificación
  const alumnoSocket = await connect(alumno);
  const quiet = nextEvent(alumnoSocket, NOTIFICATION_EVENTS.NEW);
  const medium = await create(admvo, { ...body, title: `  Aviso ${suffix}  `, content: '  Línea 1\nLínea 2  ' });
  show('POST /notices (Administrativo, media)', medium);
  check('Administrativo crea → 201', medium.status === 201);
  const notice = medium.data.notice;
  check('title y content con trim', notice.title === `Aviso ${suffix}` && notice.content === 'Línea 1\nLínea 2');
  check('autor con id, username, role y avatar_url', notice.author.id === admvo.user.id && notice.author.role === ROLES.ADMINISTRATIVO && 'avatar_url' in notice.author);
  check('is_edited = false al crear', notice.is_edited === false);
  check('prioridad media → nadie recibe notification:new', (await quiet) === null);
  check('prioridad media → 0 filas en notifications', (await noticeRows(notice.id)).length === 0);
  const defaultPriority = await create(admin, { title: `Sin prioridad ${suffix}`, content: 'x' });
  check('sin priority → medium por defecto', defaultPriority.data?.notice?.priority === NOTICE_PRIORITIES.MEDIUM);

  // --- Validaciones ---
  check('título de 2 caracteres → 400', (await create(admvo, { ...body, title: ' ab ' })).status === 400);
  check('título de 201 caracteres → 400', (await create(admvo, { ...body, title: 'x'.repeat(201) })).status === 400);
  check('contenido vacío → 400', (await create(admvo, { ...body, content: '   ' })).status === 400);
  check('contenido de 10001 → 400', (await create(admvo, { ...body, content: 'x'.repeat(10001) })).status === 400);
  check('prioridad inválida → 400', (await create(admvo, { ...body, priority: 'urgente' })).status === 400);

  // --- Leer, editar y borrar ---
  const read = await call('GET', `/notices/${notice.id}`, alumno.token);
  check('un Alumno lee la noticia → 200', read.status === 200 && read.data.notice.id === notice.id);
  check('noticia inexistente → 404', (await call('GET', '/notices/999999999', alumno.token)).status === 404);
  const otherEdit = await call('PATCH', `/notices/${notice.id}`, admvo2.token, { title: 'Cambio ajeno' });
  check('otro Administrativo edita → 403', otherEdit.status === 403, otherEdit.data?.message);
  check('otro Administrativo borra → 403', (await call('DELETE', `/notices/${notice.id}`, admvo2.token)).status === 403);
  check('un Alumno edita → 403', (await call('PATCH', `/notices/${notice.id}`, alumno.token, { title: 'Hola' })).status === 403);
  check('PATCH sin cambios → 400', (await call('PATCH', `/notices/${notice.id}`, admvo.token, {})).status === 400);
  await new Promise((resolve) => setTimeout(resolve, 20)); // para que updated_at sea distinto de created_at
  const edited = await call('PATCH', `/notices/${notice.id}`, admvo.token, { title: `Aviso editado ${suffix}`, priority: NOTICE_PRIORITIES.LOW });
  check('el autor edita → 200, is_edited = true', edited.status === 200 && edited.data.notice.is_edited === true && edited.data.notice.priority === NOTICE_PRIORITIES.LOW);
  const adminEdit = await call('PATCH', `/notices/${notice.id}`, admin.token, { content: 'Corregido por el administrador' });
  check('un Administrador edita una noticia ajena → 200', adminEdit.status === 200);

  // Autor suspendido: sus noticias se siguen viendo
  await User.update({ is_active: false }, { where: { id: admvo.user.id } });
  check('autor suspendido → la noticia se sigue viendo', (await call('GET', `/notices/${notice.id}`, alumno.token)).status === 200);
  await User.update({ is_active: true }, { where: { id: admvo.user.id } });

  const adminDelete = await call('DELETE', `/notices/${notice.id}`, admin.token, { reason_category: 'other' });
  check('un Administrador borra la noticia de otro → 204', adminDelete.status === 204);
  check('después de borrarla → 404', (await call('GET', `/notices/${notice.id}`, alumno.token)).status === 404);

  // --- Prioridad alta: notificación a TODOS los activos menos el autor ---
  await User.update({ is_active: false }, { where: { id: suspended.user.id } });
  const sockets = {
    admin: await connect(admin),
    admvo2: await connect(admvo2),
    docente: await connect(docente),
    alumno: alumnoSocket,
  };
  const authorSocket = await connect(admvo);
  const expected = Object.fromEntries(Object.entries(sockets).map(([name, s]) => [name, nextEvent(s, NOTIFICATION_EVENTS.NEW)]));
  const authorEvent = nextEvent(authorSocket, NOTIFICATION_EVENTS.NEW);
  const activeOthers = await User.count({ where: { is_active: true, id: { [Op.ne]: admvo.user.id } } });

  const high = await create(admvo, { title: `Suspensión de clases ${suffix}`, content: 'Mañana no hay clases', priority: NOTICE_PRIORITIES.HIGH });
  check('prioridad alta → 201', high.status === 201);
  const highId = high.data.notice.id;
  for (const [name, promise] of Object.entries(expected)) {
    const payload = await promise;
    check(
      `socket: ${name} recibe notification:new de tipo notice con preview y unread_count null`,
      payload?.notification?.type === NOTIFICATION_TYPES.NOTICE &&
        payload.notification.reference_id === highId &&
        payload.notification.preview === `Suspensión de clases ${suffix}` &&
        payload.notification.actor?.id === admvo.user.id &&
        payload.unread_count === null,
      JSON.stringify(payload)
    );
  }
  check('socket: el autor NO recibe notificación', (await authorEvent) === null);

  const rows = await noticeRows(highId);
  check(`una fila por cada usuario activo menos el autor (${activeOthers})`, rows.length === activeOthers, `${rows.length} filas`);
  check('el autor no tiene fila', !rows.some((row) => row.user_id === admvo.user.id));
  check('el usuario suspendido no tiene fila', !rows.some((row) => row.user_id === suspended.user.id));
  check('todas las filas con el mismo created_at (un solo INSERT)', new Set(rows.map((row) => row.createdAt.getTime())).size === 1);

  const inList = await call('GET', '/notifications?limit=5', docente.token);
  const fromList = inList.data.notifications.find((n) => n.reference_id === highId && n.type === NOTIFICATION_TYPES.NOTICE);
  check('GET /notifications incluye preview = título de la noticia', fromList?.preview === `Suspensión de clases ${suffix}`);
  check('otros tipos llevan preview null', inList.data.notifications.every((n) => n.type === NOTIFICATION_TYPES.NOTICE || n.preview === null));

  // GET /highlighted → la más reciente de prioridad alta
  const highlighted = await call('GET', '/notices/highlighted', alumno.token);
  show('GET /notices/highlighted', highlighted);
  check('GET /highlighted → la noticia de prioridad alta', highlighted.data.notice?.id === highId);
  const high2Event = nextEvent(sockets.docente, NOTIFICATION_EVENTS.NEW);
  const high2 = await create(admin, { title: `Segunda alta ${suffix}`, content: 'x', priority: NOTICE_PRIORITIES.HIGH });
  await high2Event; // se espera para que no se confunda con la prueba de "editar no vuelve a notificar"
  check('GET /highlighted → la MÁS RECIENTE de prioridad alta', (await call('GET', '/notices/highlighted', alumno.token)).data.notice?.id === high2.data.notice.id);

  // Editar no vuelve a notificar
  const noRenotify = nextEvent(sockets.docente, NOTIFICATION_EVENTS.NEW);
  await call('PATCH', `/notices/${highId}`, admvo.token, { content: 'Editado' });
  check('editar una noticia alta → nadie recibe otra notificación', (await noRenotify) === null);

  // Borrar la noticia borra sus notificaciones y avisa notification:removed
  const removed = nextEvent(sockets.docente, NOTIFICATION_EVENTS.REMOVED);
  check('el autor borra su noticia → 204', (await call('DELETE', `/notices/${highId}`, admvo.token)).status === 204);
  const removedPayload = await removed;
  check(
    'socket: notification:removed con ids, unread_removed = 1 y unread_count null',
    removedPayload?.ids?.length === 1 && removedPayload.unread_removed === 1 && removedPayload.unread_count === null,
    JSON.stringify(removedPayload)
  );
  check('borrar la noticia → 0 filas en notifications', (await noticeRows(highId)).length === 0);

  // Un solo INSERT en notifications (se llama al service en este proceso y se cuentan las consultas)
  const inserts = [];
  const previousLogging = sequelize.options.logging;
  sequelize.options.logging = (sql) => {
    if (/INSERT INTO "notifications"/.test(sql)) inserts.push(sql);
  };
  let direct;
  try {
    direct = await noticesService.createNotice(
      { id: admvo.user.id, role: ROLES.ADMINISTRATIVO },
      { title: `Directa ${suffix}`, content: 'x', priority: NOTICE_PRIORITIES.HIGH }
    );
  } finally {
    sequelize.options.logging = previousLogging;
  }
  check(`notifyMany: ${activeOthers} notificaciones con UNA sola consulta INSERT`, inserts.length === 1 && (await noticeRows(direct.id)).length === activeOthers, `${inserts.length} INSERT`);
  await noticesService.deleteNotice({ id: admin.user.id, role: ROLES.ADMINISTRADOR }, direct.id, { reasonCategory: 'other' });

  // --- Filtros, búsqueda y paginación ---
  const tag = `zq${suffix}`; // texto único para aislar las noticias de esta prueba
  for (let i = 1; i <= 3; i++) {
    await create(admvo, { title: `Baja ${i} ${tag}`, content: 'contenido', priority: NOTICE_PRIORITIES.LOW });
  }
  await create(admvo, { title: 'Media con etiqueta en el contenido', content: `Más info: ${tag.toUpperCase()}`, priority: NOTICE_PRIORITIES.MEDIUM });

  const search = await list(alumno, { q: tag });
  check('búsqueda en título y contenido (sin distinguir mayúsculas) → 4', search.data.notices.length === 4, `${search.data.notices.length}`);
  const ids = search.data.notices.map((n) => n.id);
  check('orden: del más reciente al más antiguo', ids.every((id, i) => i === 0 || ids[i - 1] > id));
  const lows = await list(alumno, { q: tag, priority: NOTICE_PRIORITIES.LOW });
  check('filtro priority=low → 3', lows.data.notices.length === 3 && lows.data.notices.every((n) => n.priority === NOTICE_PRIORITIES.LOW));
  const mediums = await list(alumno, { q: tag, priority: NOTICE_PRIORITIES.MEDIUM });
  check('filtro priority=medium → 1 (encontrada por el contenido)', mediums.data.notices.length === 1);
  check('filtro priority inválido → 400', (await list(alumno, { priority: 'urgente' })).status === 400);
  check('búsqueda con % no es comodín → 0', (await list(alumno, { q: `${tag}%` })).data.notices.length === 0);

  const page1 = await list(alumno, { q: tag, limit: 3 });
  check('página 1 (limit 3) → 3 y nextCursor', page1.data.notices.length === 3 && page1.data.nextCursor === page1.data.notices[2].id);
  const page2 = await list(alumno, { q: tag, limit: 3, cursor: page1.data.nextCursor });
  check('página 2 → 1 y nextCursor null', page2.data.notices.length === 1 && page2.data.nextCursor === null);
  check('sin repetidos entre páginas', !page1.data.notices.some((n) => n.id === page2.data.notices[0].id));
  check('cursor inválido → 400', (await list(alumno, { cursor: 'abc' })).status === 400);
  check('sin sesión → 401', (await call('GET', '/notices')).status === 401);
}

run(main);
