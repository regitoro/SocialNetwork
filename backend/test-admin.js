// Prueba de extremo a extremo del panel de administración: /api/admin (permisos, estadísticas, lista con
// filtros y paginación, cambio de rol, suspensión y reactivación) y los eventos account:* de Socket.IO.
// Requisitos: el backend corriendo (npm run dev) y el seed aplicado (npm run seed).
// Uso: npm run test:admin
// Crea usuarios temporales (entre ellos dos Administradores de prueba) y al final los borra.
const { io } = require('socket.io-client');
const { Op } = require('sequelize');
const sequelize = require('./src/libs/sequelize');
const { User, Role } = require('./src/models');
const { ROLES } = require('./src/libs/roles');
const { LEVELS } = require('./src/libs/levels');
const { ACCOUNT_EVENTS, ADMIN_ACTIONS } = require('./src/libs/admin');
const adminService = require('./src/service/admin.service');
const { suffix, call, check, show, createUser, run } = require('./test-helpers');

const SOCKET_URL = `http://localhost:${(process.env.PORT || '3001').trim()}`;
const WAIT_MS = 2000;
const PASSWORD = 'password123';
const openSockets = [];

// → socket conectado (o lanza si el servidor lo rechaza)
function connect(user) {
  return new Promise((resolve, reject) => {
    const socket = io(SOCKET_URL, { auth: { token: user.token }, reconnection: false, forceNew: true });
    openSockets.push(socket);
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });
}

// Empieza a escuchar ANTES de la acción → payload (true si el evento no trae datos), o null si no llegó a tiempo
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

const setRole = (admin, target, role) => call('PATCH', `/admin/users/${target.user.id}/role`, admin.token, { role });
const setActive = (admin, target, isActive) =>
  call('PATCH', `/admin/users/${target.user.id}/status`, admin.token, { is_active: isActive });
const list = (admin, query) => call('GET', `/admin/users?${new URLSearchParams(query)}`, admin.token);
const login = (user) => call('POST', '/auth/login', null, { email: user.user.email, password: PASSWORD });
const feedIds = async (viewer) => (await call('GET', '/posts?limit=30', viewer.token)).data.posts.map((p) => p.id);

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
  const alumno = await createUser('alumno');
  const docente = await createUser('docente', ROLES.DOCENTE);
  const administrativo = await createUser('administrativo', ROLES.ADMINISTRATIVO);
  const lector = await createUser('lector'); // ve el feed de los demás
  await call('PATCH', '/users/me/privacy', alumno.token, { is_private: false }); // sus posts "Amigos" los ve todos

  // --- Permisos: solo Administrador ---
  const routes = [
    ['GET', '/admin/stats'],
    ['GET', '/admin/users'],
    ['PATCH', `/admin/users/${lector.user.id}/role`, { role: ROLES.DOCENTE }],
    ['PATCH', `/admin/users/${lector.user.id}/status`, { is_active: false }],
  ];
  for (const user of [alumno, docente, administrativo]) {
    const statuses = await Promise.all(routes.map(([method, url, body]) => call(method, url, user.token, body)));
    check(
      `${user.user.role} → 403 en todas las rutas de /admin`,
      statuses.every((r) => r.status === 403),
      statuses.map((r) => r.status).join(',')
    );
  }
  check('sin token → 401', (await call('GET', '/admin/stats')).status === 401);

  // --- Estadísticas ---
  const stats = await call('GET', '/admin/stats', admin.token);
  show('GET /admin/stats', stats);
  const u = stats.data.users;
  check(
    'stats: total = activos + suspendidos + pendientes = suma por rol',
    u.total === u.active + u.suspended + u.pending_approval && u.total === u.by_role.reduce((t, r) => t + r.total, 0)
  );
  check('stats: los 4 roles en by_role', Object.values(ROLES).every((role) => u.by_role.some((r) => r.role === role)));
  check('stats: al menos 6 usuarios nuevos en 7 días', u.new_last_7_days >= 6);
  check(
    'stats: posts y mensajes son números',
    [stats.data.posts.total, stats.data.posts.last_7_days, stats.data.messages.total].every(Number.isInteger)
  );

  // --- Lista: búsqueda, filtros y paginación (todos los de prueba llevan el sufijo en username y email) ---
  await call('POST', '/posts', alumno.token, { content: 'Post 1 del alumno' });
  await call('POST', '/posts', alumno.token, { content: 'Post 2 del alumno' });

  const all = await list(admin, { q: suffix });
  show(`GET /admin/users?q=${suffix}`, all);
  check('búsqueda por sufijo → total 6', all.data.total === 6 && all.data.users.length === 6, `total ${all.data.total}`);
  const fila = all.data.users.find((user) => user.id === alumno.user.id);
  check(
    'fila con los campos esperados y posts_count = 2',
    fila && fila.posts_count === 2 && fila.email === alumno.user.email && fila.is_active === true &&
      fila.role === ROLES.ALUMNO && 'avatar_url' in fila && 'created_at' in fila
  );
  const byEmail = await list(admin, { q: `docente_${suffix}@prueba` });
  check('búsqueda por email → 1', byEmail.data.total === 1 && byEmail.data.users[0].id === docente.user.id);
  const admins = await list(admin, { q: suffix, role: ROLES.ADMINISTRADOR });
  check('filtro rol Administrador → 2', admins.data.total === 2);
  const page1 = await list(admin, { q: suffix, limit: 4, page: 1 });
  const page2 = await list(admin, { q: suffix, limit: 4, page: 2 });
  check(
    'paginación: página 1 con 4, página 2 con 2, total_pages = 2',
    page1.data.users.length === 4 && page2.data.users.length === 2 && page1.data.total_pages === 2 &&
      page2.data.page === 2 && page2.data.total === 6
  );
  const ids = new Set([...page1.data.users, ...page2.data.users].map((user) => user.id));
  check('paginación: sin repetidos entre páginas', ids.size === 6);
  check('rol inexistente en el filtro → 400', (await list(admin, { role: 'Rey' })).status === 400);
  check('status inválido → 400', (await list(admin, { status: 'borrado' })).status === 400);
  check('page = 0 → 400', (await list(admin, { page: 0 })).status === 400);

  // --- Cambiar rol (con el MISMO token del usuario) ---
  const alumnoSocket = await connect(alumno);
  const levels = await call('GET', '/posts/levels', alumno.token);
  const institucional = levels.data.levels.find((level) => level.name === LEVELS.INSTITUCIONAL);
  check('Alumno: sin el nivel Institucional', !institucional);

  const roleEvent = nextEvent(alumnoSocket, ACCOUNT_EVENTS.ROLE_CHANGED);
  const promoted = await setRole(admin, alumno, ROLES.ADMINISTRATIVO);
  show('PATCH /admin/users/:id/role (Alumno → Administrativo)', promoted);
  check('cambiar rol → 200 con el usuario actualizado', promoted.status === 200 && promoted.data.user.role === ROLES.ADMINISTRATIVO);
  const roleEventPayload = await roleEvent;
  check(`socket: ${ACCOUNT_EVENTS.ROLE_CHANGED} con el rol nuevo`, roleEventPayload?.role === ROLES.ADMINISTRATIVO);

  const newLevels = await call('GET', '/posts/levels', alumno.token);
  const institucionalId = newLevels.data.levels.find((level) => level.name === LEVELS.INSTITUCIONAL)?.id;
  check('mismo token: ya tiene el nivel Institucional', Boolean(institucionalId));
  const official = await call('POST', '/posts', alumno.token, { content: 'Aviso oficial', level_id: institucionalId });
  check('mismo token: publica como Institucional → 201', official.status === 201 && official.data.post.is_official === true);
  check('Administrativo: /admin sigue en 403', (await call('GET', '/admin/stats', alumno.token)).status === 403);
  check('rol inexistente → 400', (await setRole(admin, alumno, 'Rey')).status === 400);
  check('usuario inexistente → 404', (await call('PATCH', '/admin/users/999999999/role', admin.token, { role: ROLES.DOCENTE })).status === 404);

  // --- Suspender ---
  const commentPost = await call('POST', '/posts', lector.token, { content: 'Post del lector' });
  await call('PATCH', '/users/me/privacy', lector.token, { is_private: false });
  await call('POST', `/posts/${commentPost.data.post.id}/comments`, alumno.token, { content: 'Comentario del alumno' });
  const officialId = official.data.post.id;
  check('antes: el lector ve el post del alumno', (await feedIds(lector)).includes(officialId));

  const suspendedEvent = nextEvent(alumnoSocket, ACCOUNT_EVENTS.SUSPENDED);
  const disconnected = nextEvent(alumnoSocket, 'disconnect');
  const suspended = await setActive(admin, alumno, false);
  show('PATCH /admin/users/:id/status (suspender)', suspended);
  check('suspender → 200 con is_active = false', suspended.status === 200 && suspended.data.user.is_active === false);
  check(`socket: recibe ${ACCOUNT_EVENTS.SUSPENDED}`, (await suspendedEvent) !== null);
  check('socket: se desconecta', (await disconnected) !== null && !alumnoSocket.connected);

  check('mismo token → 403', (await call('GET', '/posts', alumno.token)).status === 403);
  check('login → 403', (await login(alumno)).status === 403);
  check('socket nuevo → rechazado', await connect(alumno).then(() => false, () => true));
  check('feed del lector: ya no ve sus posts', !(await feedIds(lector)).includes(officialId));
  check('feed del administrador: tampoco', !(await feedIds(admin)).includes(officialId));
  check('GET /posts/:id → 404', (await call('GET', `/posts/${officialId}`, lector.token)).status === 404);
  check('perfil → 404', (await call('GET', `/users/${alumno.username}`, lector.token)).status === 404);
  const comments = await call('GET', `/posts/${commentPost.data.post.id}/comments`, lector.token);
  const lectorPost = await call('GET', `/posts/${commentPost.data.post.id}`, lector.token);
  check(
    'sus comentarios no se ven y no cuentan',
    comments.data.comments.length === 0 && lectorPost.data.post.comments_count === 0
  );
  const search = await call('GET', `/users/search?q=${alumno.username}`, lector.token);
  check('búsqueda de usuarios: no aparece', search.data.users.length === 0);
  const suspendedList = await list(admin, { q: suffix, status: 'suspended' });
  check('filtro status=suspended → 1', suspendedList.data.total === 1 && suspendedList.data.users[0].id === alumno.user.id);
  check('filtro status=active → 5', (await list(admin, { q: suffix, status: 'active' })).data.total === 5);

  // --- Reactivar ---
  const reactivated = await setActive(admin, alumno, true);
  check('reactivar → 200 con is_active = true', reactivated.status === 200 && reactivated.data.user.is_active === true);
  check('mismo token → 200', (await call('GET', '/posts', alumno.token)).status === 200);
  check('login → 200', (await login(alumno)).status === 200);
  check('socket nuevo → conecta', await connect(alumno).then(() => true, () => false));
  check('feed del lector: vuelve a ver sus posts', (await feedIds(lector)).includes(officialId));
  const commentsBack = await call('GET', `/posts/${commentPost.data.post.id}/comments`, lector.token);
  check('sus comentarios vuelven', commentsBack.data.comments.length === 1);
  check('perfil → 200', (await call('GET', `/users/${alumno.username}`, lector.token)).status === 200);

  // --- Sobre sí mismo → 400 ---
  const selfRole = await setRole(admin, admin, ROLES.ALUMNO);
  show('Cambiarse el rol a sí mismo', selfRole);
  check('cambiarse el rol → 400', selfRole.status === 400);
  check('suspenderse → 400', (await setActive(admin, admin, false)).status === 400);

  // --- Entre administradores (hay más de uno activo → se permite) ---
  check('degradar a otro admin (quedan más) → 200', (await setRole(admin, admin2, ROLES.DOCENTE)).status === 200);
  check('volver a ascenderlo → 200', (await setRole(admin, admin2, ROLES.ADMINISTRADOR)).status === 200);

  // --- Último administrador activo → 409 ---
  // Con la API no se llega a este caso uno por uno: quien hace la petición es un admin activo distinto del
  // objetivo, así que siempre queda él. Solo pasa con dos peticiones simultáneas (A degrada a B y B a A).
  // Por eso se prueba assertCanManageUser directo, dentro de una transacción que "suspende" a todos los demás
  // administradores y al final se DESHACE (rollback): los datos reales no cambian.
  const adminRole = await Role.findOne({ where: { name: ROLES.ADMINISTRADOR } });
  const lastAdminErrors = [];
  await sequelize
    .transaction(async (transaction) => {
      await User.update(
        { is_active: false },
        { where: { role_id: adminRole.id, id: { [Op.ne]: admin2.user.id } }, transaction }
      );
      const target = await User.findByPk(admin2.user.id, { include: ['role'], transaction });
      for (const action of [
        { type: ADMIN_ACTIONS.CHANGE_ROLE, role: ROLES.DOCENTE },
        { type: ADMIN_ACTIONS.SUSPEND },
      ]) {
        try {
          await adminService.assertCanManageUser(admin.user, target, action, { transaction });
          lastAdminErrors.push(null);
        } catch (error) {
          lastAdminErrors.push(error);
        }
      }
      // Mismo usuario pero sin quitarle el rol: no aplica la regla
      await adminService.assertCanManageUser(admin.user, target, { type: ADMIN_ACTIONS.CHANGE_ROLE, role: ROLES.ADMINISTRADOR }, { transaction });
      throw new Error('rollback');
    })
    .catch((error) => {
      if (error.message !== 'rollback') throw error;
    });
  const [demoteError, suspendError] = lastAdminErrors;
  check(
    'degradar al último admin activo → 409',
    demoteError?.status === 409 && demoteError.message === 'Debe existir al menos un administrador activo',
    demoteError?.message
  );
  check('suspender al último admin activo → 409', suspendError?.status === 409);
  check('rollback: los administradores reales siguen activos', (await User.count({ where: { role_id: adminRole.id, is_active: true } })) >= 3);

}

run(main);
