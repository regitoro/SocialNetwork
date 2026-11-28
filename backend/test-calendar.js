// Prueba de extremo a extremo del calendario: API /api/calendar (calendario personal, eventos escolares y de grupo,
// agregar a mi calendario, tareas y categorías), permisos y la notificación "event" de Socket.IO.
// Requisitos: el backend corriendo (npm run dev) y el seed aplicado (npm run seed).
// Uso: npm run test:calendar
// Crea usuarios temporales y al final los borra. school_events, calendar_categories y user_groups tienen
// created_by RESTRICT: antes se borran lo que crearon.
const { io } = require('socket.io-client');
const { SchoolEvent, CalendarCategory, UserGroup } = require('./src/models');
const { ROLES } = require('./src/libs/roles');
const { NOTIFICATION_TYPES } = require('./src/libs/notificationTypes');
const { CATEGORY_COLORS, TASK_COLORS, DEFAULT_TASK_COLOR, GROUP_EVENT_COLOR, RESERVATION_COLOR } = require('./src/libs/calendar');
const { call, check, show, createUser, suffix, run } = require('./test-helpers');

const SOCKET_URL = `http://localhost:${(process.env.PORT || '3001').trim()}`;
const WAIT_MS = 2000;
const openSockets = [];
const testUserIds = [];

// Fechas de prueba (texto, como en toda la app)
const MONTH = '2026-12';
const RANGE = { from: `${MONTH}-01`, to: `${MONTH}-31` };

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

async function newUser(name, role) {
  const user = await createUser(name, role);
  testUserIds.push(user.user.id);
  return user;
}

const createEvent = (user, body) => call('POST', '/calendar/events', user.token, body);
const calendarOf = async (user, range = RANGE) =>
  (await call('GET', `/calendar?${new URLSearchParams(range)}`, user.token)).data.items;
const findItem = (items, kind, id) => items.find((item) => item.kind === kind && item.id === id);

async function main() {
  try {
    await tests();
  } finally {
    openSockets.forEach((socket) => socket.disconnect()); // si no, el proceso no termina
    // RESTRICT: se borra lo que crearon antes de que run() borre a los usuarios
    if (testUserIds.length) {
      // Primero los grupos (borran sus eventos en cascada) y después los eventos escolares y las categorías
      await UserGroup.destroy({ where: { created_by: testUserIds } });
      await SchoolEvent.destroy({ where: { created_by: testUserIds } });
      await CalendarCategory.destroy({ where: { created_by: testUserIds } });
    }
  }
}

// Las tres paletas no comparten colores (ni repiten dentro de sí mismas) y el predeterminado es de su paleta
function checkPalettes() {
  const all = [...CATEGORY_COLORS, ...TASK_COLORS, GROUP_EVENT_COLOR, RESERVATION_COLOR];
  const repeated = all.filter((color, i) => all.indexOf(color) !== i);
  check('las paletas de colores no se repiten entre sí', repeated.length === 0, repeated.join(', '));
  check('todos los colores tienen formato #RRGGBB en mayúsculas', all.every((color) => /^#[0-9A-F]{6}$/.test(color)));
  check('el color predeterminado de las tareas es de TASK_COLORS', TASK_COLORS.includes(DEFAULT_TASK_COLOR));
}

async function tests() {
  checkPalettes();
  const alumno = await newUser('c_alumno');
  const alumno2 = await newUser('c_alumno2');
  const outsider = await newUser('c_fuera');
  const docente = await newUser('c_docente', ROLES.DOCENTE);
  const admvo = await newUser('c_admvo', ROLES.ADMINISTRATIVO);

  const categories = (await call('GET', '/calendar/categories', alumno.token)).data.categories;
  check('el seed creó las categorías iniciales', ['Académico', 'Exámenes', 'Cultural', 'Deportivo', 'Administrativo', 'Otro'].every((name) => categories.some((c) => c.name === name)));
  const academico = categories.find((c) => c.name === 'Académico');
  check('las categorías del seed usan colores de CATEGORY_COLORS', categories.every((c) => CATEGORY_COLORS.includes(c.color)));

  const colors = await call('GET', '/calendar/colors', alumno.token);
  check(
    'GET /calendar/colors devuelve las tres paletas',
    colors.status === 200 &&
      colors.data.category_colors.length === CATEGORY_COLORS.length &&
      colors.data.task_colors.length === TASK_COLORS.length &&
      colors.data.default_task_color === DEFAULT_TASK_COLOR &&
      colors.data.group_event_color === GROUP_EVENT_COLOR
  );

  // --- Eventos escolares: quién los crea ---
  const schoolBody = { title: 'Ceremonia de fin de año', event_date: `${MONTH}-10`, event_time: '09:30', location: 'Auditorio', category_id: academico.id };
  check('Alumno crea un evento escolar → 403', (await createEvent(alumno, schoolBody)).status === 403);
  check('Docente crea un evento escolar → 403', (await createEvent(docente, schoolBody)).status === 403);
  const school = await createEvent(admvo, schoolBody);
  show('POST /calendar/events (Administrativo, escolar)', school);
  check('Administrativo crea un evento escolar → 201', school.status === 201);
  check('la hora se devuelve como HH:MM', school.data.event.time === '09:30');
  check('el color es el de su categoría', school.data.event.color === academico.color && school.data.event.kind === 'school');
  const schoolId = school.data.event.id;

  // --- Validaciones ---
  check('título de 2 caracteres → 400', (await createEvent(admvo, { ...schoolBody, title: 'ab' })).status === 400);
  check('fecha inválida → 400', (await createEvent(admvo, { ...schoolBody, event_date: '2026-02-31' })).status === 400);
  check('fecha de fin anterior → 400', (await createEvent(admvo, { ...schoolBody, end_date: `${MONTH}-01` })).status === 400);
  check('hora inválida → 400', (await createEvent(admvo, { ...schoolBody, event_time: '25:00' })).status === 400);
  check('categoría que no existe → 400', (await createEvent(admvo, { ...schoolBody, category_id: 999999 })).status === 400);
  check('rango de más de 93 días → 400', (await call('GET', '/calendar?from=2026-01-01&to=2026-06-01', alumno.token)).status === 400);

  // --- Zona horaria: un evento del 25 se queda en el 25 ---
  const christmas = await createEvent(admvo, { title: 'Posada', event_date: `${MONTH}-25` });
  check('un evento del día 25 se devuelve como "…-25"', christmas.data.event.date === `${MONTH}-25` && christmas.data.event.time === null);

  // --- Grupo de clase: Docente (principal), Alumno (admin), Administrativo (admin), Alumno2 (miembro) ---
  const group = await call('POST', '/groups', docente.token, { name: `Clase calendario ${suffix}`, type: 'class' });
  const groupId = group.data.group.id;
  for (const member of [alumno, alumno2, admvo]) {
    await call('POST', `/groups/${groupId}/members`, docente.token, { user_id: member.user.id });
  }
  await call('PATCH', `/groups/${groupId}/members/${alumno.user.id}/role`, docente.token, { role: 'admin' });
  await call('PATCH', `/groups/${groupId}/members/${admvo.user.id}/role`, docente.token, { role: 'admin' });

  const alumno2Socket = await connect(alumno2);
  const notified = nextEvent(alumno2Socket, 'notification:new');
  const groupEvent = await createEvent(docente, { title: 'Examen parcial', event_date: `${MONTH}-15`, group_id: groupId });
  check('un Docente admin crea un evento del grupo → 201', groupEvent.status === 201 && groupEvent.data.event.kind === 'group');
  check('el evento del grupo usa GROUP_EVENT_COLOR', groupEvent.data.event.color === GROUP_EVENT_COLOR);
  const groupEventId = groupEvent.data.event.id;
  const notification = (await notified)?.notification;
  check(
    'los miembros reciben la notificación "event" (título, grupo y fecha)',
    notification?.type === NOTIFICATION_TYPES.EVENT &&
      notification.reference_id === groupEventId &&
      notification.preview?.title === 'Examen parcial' &&
      notification.preview?.group === `Clase calendario ${suffix}` &&
      notification.preview?.date === `${MONTH}-15`,
    JSON.stringify(notification)
  );
  check('un Alumno admin crea un evento del grupo → 201', (await createEvent(alumno, { title: 'Repaso', event_date: `${MONTH}-16`, group_id: groupId })).status === 201);
  check('un miembro normal no crea eventos del grupo → 403', (await createEvent(alumno2, { title: 'Otro', event_date: `${MONTH}-16`, group_id: groupId })).status === 403);
  const byAdmvo = await createEvent(admvo, { title: 'Junta de padres', event_date: `${MONTH}-17`, group_id: groupId });
  check('un Administrativo admin crea un evento del grupo → 201', byAdmvo.status === 201);
  check('un no miembro no ve el evento del grupo → 404', (await call('GET', `/calendar/events/${groupEventId}`, outsider.token)).status === 404);
  check('ni la lista de eventos del grupo → 404', (await call('GET', `/calendar/events?group_id=${groupId}`, outsider.token)).status === 404);
  const groupList = await call('GET', `/calendar/events?group_id=${groupId}&${new URLSearchParams(RANGE)}`, alumno2.token);
  check('un miembro ve la lista de eventos del grupo', groupList.data.events.length === 3 && groupList.data.events.every((e) => e.can_edit === false));
  check('un Alumno admin puede editar el evento', (await call('PATCH', `/calendar/events/${groupEventId}`, alumno.token, { title: 'Examen parcial' })).status === 200);
  check('un miembro normal no puede editarlo → 403', (await call('PATCH', `/calendar/events/${groupEventId}`, alumno2.token, { title: 'Otro' })).status === 403);
  check('el Administrativo admin sí puede editarlo', (await call('PATCH', `/calendar/events/${groupEventId}`, admvo.token, { location: 'Salón 4' })).data?.event?.location === 'Salón 4');

  // --- Calendario personal: los eventos del grupo aparecen solos ---
  let items = await calendarOf(alumno2);
  check('un miembro ve el evento del grupo en GET /calendar sin agregarlo', Boolean(findItem(items, 'group', groupEventId)));
  check('el evento del grupo trae el grupo', findItem(items, 'group', groupEventId)?.group?.id === groupId);
  check('los eventos escolares no agregados no aparecen', !findItem(items, 'school', schoolId));
  await call('POST', `/groups/${groupId}/leave`, alumno2.token);
  items = await calendarOf(alumno2);
  check('al salir del grupo deja de ver sus eventos', !findItem(items, 'group', groupEventId));

  // --- Agregar a mi calendario ---
  const add = await call('POST', `/calendar/events/${schoolId}/add`, alumno2.token);
  check('agregar un evento escolar → 201', add.status === 201 && add.data.added === true);
  check('aparece en GET /calendar', Boolean(findItem(await calendarOf(alumno2), 'school', schoolId)));
  check('agregarlo dos veces → 409', (await call('POST', `/calendar/events/${schoolId}/add`, alumno2.token)).status === 409);
  const explore = await call('GET', `/calendar/events?${new URLSearchParams(RANGE)}`, alumno2.token);
  check('la lista de eventos escolares marca added', explore.data.events.find((e) => e.id === schoolId)?.added === true);
  check('agregar un evento de grupo → 400', (await call('POST', `/calendar/events/${groupEventId}/add`, alumno.token)).status === 400);
  check('quitarlo → 200', (await call('DELETE', `/calendar/events/${schoolId}/add`, alumno2.token)).data?.added === false);
  check('ya no aparece en GET /calendar', !findItem(await calendarOf(alumno2), 'school', schoolId));

  // --- Eventos de varios días ---
  const multiDay = await createEvent(admvo, { title: 'Semana cultural', event_date: '2026-11-28', end_date: `${MONTH}-03` });
  check('evento de varios días → 201 con end_date', multiDay.data.event.end_date === `${MONTH}-03`);
  await call('POST', `/calendar/events/${multiDay.data.event.id}/add`, alumno.token);
  check('un evento que empieza antes del rango aparece en GET /calendar', Boolean(findItem(await calendarOf(alumno), 'school', multiDay.data.event.id)));

  // --- Tareas ---
  const task = await call('POST', '/calendar/tasks', alumno.token, { title: '  Entregar ensayo  ', event_date: `${MONTH}-12` });
  check('crear una tarea → 201 con trim', task.status === 201 && task.data.task.title === 'Entregar ensayo' && task.data.task.kind === 'task');
  const taskId = task.data.task.id;
  check('otro usuario no puede cambiar la tarea → 404', (await call('PATCH', `/calendar/tasks/${taskId}`, alumno2.token, { is_completed: true })).status === 404);
  check('ni borrarla → 404', (await call('DELETE', `/calendar/tasks/${taskId}`, alumno2.token)).status === 404);
  check('otro usuario no ve la tarea en su calendario', !findItem(await calendarOf(alumno2), 'task', taskId));
  const completed = await call('PATCH', `/calendar/tasks/${taskId}`, alumno.token, { is_completed: true });
  check('completar una tarea', completed.data?.task?.is_completed === true);
  check('aparece completada en GET /calendar', findItem(await calendarOf(alumno), 'task', taskId)?.is_completed === true);
  check('una tarea sin título → 400', (await call('POST', '/calendar/tasks', alumno.token, { event_date: `${MONTH}-12` })).status === 400);

  // --- Colores de las tareas ---
  check('una tarea sin color usa el predeterminado', task.data.task.color === DEFAULT_TASK_COLOR);
  const colored = await call('POST', '/calendar/tasks', alumno.token, { title: 'Estudiar', event_date: `${MONTH}-13`, color: TASK_COLORS[2].toLowerCase() });
  check('una tarea con un color de TASK_COLORS → 201 (en mayúsculas)', colored.status === 201 && colored.data.task.color === TASK_COLORS[2]);
  check('una tarea con un color de categoría → 400', (await call('POST', '/calendar/tasks', alumno.token, { title: 'Estudiar', event_date: `${MONTH}-13`, color: CATEGORY_COLORS[0] })).status === 400);
  check('una tarea con el color de los grupos → 400', (await call('POST', '/calendar/tasks', alumno.token, { title: 'Estudiar', event_date: `${MONTH}-13`, color: GROUP_EVENT_COLOR })).status === 400);
  const recolored = await call('PATCH', `/calendar/tasks/${taskId}`, alumno.token, { color: TASK_COLORS[1] });
  check('cambiar el color de una tarea', recolored.data?.task?.color === TASK_COLORS[1]);
  check('cambiarlo a un color de categoría → 400', (await call('PATCH', `/calendar/tasks/${taskId}`, alumno.token, { color: CATEGORY_COLORS[1] })).status === 400);
  check('GET /calendar devuelve el color de la tarea', findItem(await calendarOf(alumno), 'task', taskId)?.color === TASK_COLORS[1]);

  // --- Próximos días (hoy en adelante, sin tareas completadas) ---
  const upcoming = await call('GET', '/calendar/upcoming?days=7', alumno.token);
  check('GET /calendar/upcoming responde con items', upcoming.status === 200 && Array.isArray(upcoming.data.items));
  check('days de más de 31 → 400', (await call('GET', '/calendar/upcoming?days=60', alumno.token)).status === 400);

  // --- Categorías ---
  check('un Alumno no crea categorías → 403', (await call('POST', '/calendar/categories', alumno.token, { name: `Cat ${suffix}`, color: CATEGORY_COLORS[3] })).status === 403);
  check('color inválido → 400', (await call('POST', '/calendar/categories', admvo.token, { name: `Cat ${suffix}`, color: 'rojo' })).status === 400);
  check('un color fuera de la paleta → 400', (await call('POST', '/calendar/categories', admvo.token, { name: `Cat ${suffix}`, color: '#ABCDEF' })).status === 400);
  check('un color de tarea en una categoría → 400', (await call('POST', '/calendar/categories', admvo.token, { name: `Cat ${suffix}`, color: TASK_COLORS[0] })).status === 400);
  check('el color de los grupos en una categoría → 400', (await call('POST', '/calendar/categories', admvo.token, { name: `Cat ${suffix}`, color: GROUP_EVENT_COLOR })).status === 400);
  const category = await call('POST', '/calendar/categories', admvo.token, { name: `Cat ${suffix}`, color: CATEGORY_COLORS[3].toLowerCase() });
  check('un Administrativo crea una categoría (color en mayúsculas)', category.status === 201 && category.data.category.color === CATEGORY_COLORS[3]);
  check('nombre repetido → 409', (await call('POST', '/calendar/categories', admvo.token, { name: `Cat ${suffix}`, color: CATEGORY_COLORS[4] })).status === 409);
  check('editar la categoría con un color de tarea → 400', (await call('PATCH', `/calendar/categories/${category.data.category.id}`, admvo.token, { color: TASK_COLORS[3] })).status === 400);
  const categorized = await createEvent(admvo, { title: 'Feria de ciencias', event_date: `${MONTH}-20`, category_id: category.data.category.id });
  check('el evento usa la categoría nueva', categorized.data.event.category?.id === category.data.category.id);
  check('borrar la categoría → 204', (await call('DELETE', `/calendar/categories/${category.data.category.id}`, admvo.token)).status === 204);
  const orphan = await call('GET', `/calendar/events/${categorized.data.event.id}`, alumno.token);
  check('sus eventos quedan con category: null', orphan.data.event.category === null);

  // --- Borrar un evento de grupo borra su notificación ---
  const deleted = await call('DELETE', `/calendar/events/${groupEventId}`, docente.token);
  check('borrar el evento del grupo → 204', deleted.status === 204);
  const notifications = (await call('GET', '/notifications', alumno2.token)).data.notifications;
  check('se borró su notificación', !notifications.some((n) => n.type === NOTIFICATION_TYPES.EVENT && n.reference_id === groupEventId));

  // --- Editar y borrar eventos escolares: su creador o un Administrador ---
  const admvo2 = await newUser('c_admvo2', ROLES.ADMINISTRATIVO);
  const admin = await newUser('c_admin', ROLES.ADMINISTRADOR);
  check('otro Administrativo no edita un evento escolar ajeno → 403', (await call('PATCH', `/calendar/events/${schoolId}`, admvo2.token, { title: 'Cambio' })).status === 403);
  check('ni lo borra → 403', (await call('DELETE', `/calendar/events/${schoolId}`, admvo2.token)).status === 403);
  check('un Administrador sí lo borra → 204', (await call('DELETE', `/calendar/events/${schoolId}`, admin.token)).status === 204);
  check('el grupo del evento no se puede cambiar → 400', (await call('PATCH', `/calendar/events/${byAdmvo.data.event.id}`, admvo.token, { group_id: 1 })).status === 400);
}

run(main);
