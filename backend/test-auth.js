// Prueba de extremo a extremo de las cuentas: aprobación, usuarios creados por el Administrador con contraseña
// temporal, cambio de contraseña, recuperación por correo (SIMULADO) y la bandeja /admin/emails.
// Requisitos: el backend corriendo (npm run dev) y el seed aplicado (npm run seed).
// Uso: npm run test:auth
// Crea usuarios temporales y al final los borra (con sus correos simulados).
const { io } = require('socket.io-client');
const { User, Recover, SimulatedEmail } = require('./src/models');
const { ROLES } = require('./src/libs/roles');
const { ADMIN_EVENTS } = require('./src/libs/admin');
const {
  AUTH_MESSAGES,
  FORGOT_PASSWORD_MESSAGE,
  TEMP_PASSWORD_LENGTH,
  hashToken,
  parseEmailDomains,
  getAllowedEmailDomains,
  isAllowedEmail,
  emailDomainsMessage,
} = require('./src/libs/auth');
const { NOTIFICATION_TYPES } = require('./src/libs/notificationTypes');
const { suffix, call, check, show, createUser, trackUser, loginAdmin, run } = require('./test-helpers');

const PORT = (process.env.PORT || '3001').trim();
const API = `http://localhost:${PORT}/api`;
const WAIT_MS = 2000;
const openSockets = [];

// Socket conectado → { socket } o { error } si el servidor lo rechaza
function connect(token) {
  return new Promise((resolve) => {
    const socket = io(`http://localhost:${PORT}`, { auth: { token }, reconnection: false, forceNew: true });
    openSockets.push(socket);
    socket.once('connect', () => resolve({ socket }));
    socket.once('connect_error', (error) => resolve({ error }));
  });
}

function nextEvent(socket, event, ms = WAIT_MS) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    socket.once(event, (payload) => {
      clearTimeout(timer);
      resolve(payload ?? true);
    });
  });
}

// forgot-password con un contador de rate limit propio de esta corrida (X-Test-Rate-Key, solo en desarrollo).
// Devuelve también el texto crudo para revisar que NO contiene el token.
async function forgot(email, rateKey = `auth-${suffix}`) {
  const res = await fetch(`${API}/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Test-Rate-Key': rateKey },
    body: JSON.stringify({ email }),
  });
  const raw = await res.text();
  return { status: res.status, raw, data: raw ? JSON.parse(raw) : null };
}

const login = (email, password) => call('POST', '/auth/login', null, { email, password });
const lastEmailTo = (email) => SimulatedEmail.findOne({ where: { to_email: email }, order: [['id', 'DESC']] });

// =====================================================================================
// Solo correos institucionales (ALLOWED_EMAIL_DOMAINS) en el registro y en "Crear usuario" del panel
// =====================================================================================
async function institutionalEmails(admin) {
  const domains = getAllowedEmailDomains();
  const domainMessage = emailDomainsMessage();
  const register = (name, email) => call('POST', '/auth/register', null, { username: `${name}_${suffix}`, email, password: 'password123' });
  const trackByEmail = async (email) => {
    const user = await User.findOne({ where: { email } });
    if (user) trackUser(user.id);
    return user;
  };

  const config = await call('GET', '/auth/config');
  show('GET /auth/config (sin sesión)', config);
  check('GET /auth/config es pública y devuelve los dominios del .env', config.status === 200 && JSON.stringify(config.data.allowed_email_domains) === JSON.stringify(domains));
  check('el .env de las pruebas permite @uvaq.edu.mx', domains.includes('uvaq.edu.mx'), domains.join(', '));
  check('el mensaje muestra los dominios de la configuración', domainMessage === `Solo se permiten correos institucionales (${domains.map((d) => `@${d}`).join(', ')})`, domainMessage);

  const gmail = await register('d_gmail', `d_gmail_${suffix}@gmail.com`);
  show('POST /auth/register con @gmail.com', gmail);
  check('registro con @gmail.com → 400 con el mensaje de los dominios', gmail.status === 400 && gmail.data.message === domainMessage, gmail.data.message);
  check('y no se creó la cuenta', (await trackByEmail(`d_gmail_${suffix}@gmail.com`)) === null);

  const okEmail = `d_ok_${suffix}@uvaq.edu.mx`;
  const ok = await register('d_ok', okEmail);
  const okUser = await trackByEmail(okEmail);
  check('registro con @uvaq.edu.mx → 201 y queda pendiente de aprobación', ok.status === 201 && ok.data.pending === true && okUser?.is_approved === false);

  const upperEmail = `  D_MAYUS_${suffix}@UVAQ.EDU.MX  `;
  const upper = await register('d_mayus', upperEmail);
  const upperUser = await trackByEmail(`d_mayus_${suffix}@uvaq.edu.mx`);
  check('email con mayúsculas y espacios → se acepta y se guarda en minúsculas', upper.status === 201 && upperUser?.email === `d_mayus_${suffix}@uvaq.edu.mx`, upperUser?.email);

  for (const [index, [label, email]] of [
    ['x@uvaq.edu.mx.otro.com', `d_otro_${suffix}@uvaq.edu.mx.otro.com`],
    ['x@fakeuvaq.edu.mx', `d_fake_${suffix}@fakeuvaq.edu.mx`],
    ['x@sub.uvaq.edu.mx (subdominio no listado)', `d_sub_${suffix}@sub.uvaq.edu.mx`],
    ['dos @ (x@uvaq.edu.mx@gmail.com)', `d_dos_${suffix}@uvaq.edu.mx@gmail.com`],
  ].entries()) {
    const res = await register(`d_malo${index}`, email);
    await trackByEmail(email.toLowerCase());
    check(`registro con ${label} → 400`, res.status === 400, res.data.message);
  }

  const adminOther = await call('POST', '/admin/users', admin.token, { username: `d_panel_${suffix}`, email: `d_panel_${suffix}@gmail.com`, role: ROLES.DOCENTE });
  await trackByEmail(`d_panel_${suffix}@gmail.com`);
  show('POST /admin/users con @gmail.com', adminOther);
  check('crear usuario desde el panel con otro dominio → 400 con el mismo mensaje', adminOther.status === 400 && adminOther.data.message === domainMessage, adminOther.data.message);

  // Con dos dominios en ALLOWED_EMAIL_DOMAINS (se prueba la función directamente: el .env del servidor no cambia)
  const two = parseEmailDomains(' uvaq.edu.mx , @Otra.Edu.MX ');
  check('ALLOWED_EMAIL_DOMAINS con dos dominios (con espacios, @ y mayúsculas) → se normalizan', JSON.stringify(two) === JSON.stringify(['uvaq.edu.mx', 'otra.edu.mx']), two.join(', '));
  check('con dos dominios, ambos se aceptan', isAllowedEmail('ana@uvaq.edu.mx', two) && isAllowedEmail(' BETO@OTRA.EDU.MX ', two));
  check('con dos dominios, los demás siguen rechazados', !isAllowedEmail('ana@gmail.com', two) && !isAllowedEmail('ana@otra.edu.mx.com', two) && !isAllowedEmail('@uvaq.edu.mx', two));
  check('el mensaje lista los dos dominios', emailDomainsMessage(two) === 'Solo se permiten correos institucionales (@uvaq.edu.mx, @otra.edu.mx)');
  check('una lista vacía no acepta ningún correo', !isAllowedEmail('ana@uvaq.edu.mx', parseEmailDomains('')));
}

// =====================================================================================
// Usernames sin distinguir mayúsculas y límite de intentos fallidos del login
// =====================================================================================
async function usernamesAndLoginLimit(admin) {
  const base = `e_caso_${suffix}`;
  const first = await call('POST', '/auth/register', null, { username: base, email: `${base}@uvaq.edu.mx`, password: 'password123' });
  const firstUser = await User.findOne({ where: { email: `${base}@uvaq.edu.mx` } });
  if (firstUser) trackUser(firstUser.id);
  check('registro de un username nuevo → 201', first.status === 201);

  const upperEmail = `e_caso2_${suffix}@uvaq.edu.mx`;
  const upper = await call('POST', '/auth/register', null, { username: base.toUpperCase(), email: upperEmail, password: 'password123' });
  const upperUser = await User.findOne({ where: { email: upperEmail } });
  if (upperUser) trackUser(upperUser.id);
  check('el mismo username con otras mayúsculas → 409 (no se crea)', upper.status === 409 && upperUser === null, upper.data?.message);

  const panelEmail = `e_caso3_${suffix}@uvaq.edu.mx`;
  const panel = await call('POST', '/admin/users', admin.token, { username: `E_Caso_${suffix}`, email: panelEmail, role: ROLES.ALUMNO });
  const panelUser = await User.findOne({ where: { email: panelEmail } });
  if (panelUser) trackUser(panelUser.id);
  check('"Crear usuario" del panel con otras mayúsculas → 409', panel.status === 409 && panelUser === null);

  // Login: 10 intentos fallidos pasan (401) y el 11.º → 429, aunque ya sea la contraseña correcta
  const target = await createUser('e_limite');
  const statuses = [];
  for (let i = 0; i < 10; i++) statuses.push((await login(`${target.username}@uvaq.edu.mx`, 'incorrecta123')).status);
  check('login: 10 intentos fallidos → 401 cada uno', statuses.every((s) => s === 401), statuses.join(','));
  const blocked = await login(`${target.username}@uvaq.edu.mx`, 'password123');
  check('el intento 11 → 429 aunque la contraseña sea correcta', blocked.status === 429, blocked.data?.message);
  check('con un correo distinto no se bloquea', (await login(`nadie_${suffix}@uvaq.edu.mx`, 'incorrecta123')).status === 401);

  // Registro: 5 por hora desde la misma conexión; el sexto → 429 (con un contador propio de esta corrida)
  const registerKey = { 'X-Test-Rate-Key': `register-limit-${suffix}` };
  const registerStatuses = [];
  for (let i = 0; i < 6; i++) {
    const email = `e_reg${i}_${suffix}@uvaq.edu.mx`;
    registerStatuses.push((await call('POST', '/auth/register', null, { username: `e_reg${i}_${suffix}`, email, password: 'password123' }, registerKey)).status);
    const created = await User.findOne({ where: { email } });
    if (created) trackUser(created.id);
  }
  check('registro: 5 por hora pasan y el sexto → 429', registerStatuses.slice(0, 5).every((s) => s === 201) && registerStatuses[5] === 429, registerStatuses.join(','));
  check('y la sexta cuenta no se creó', (await User.count({ where: { email: `e_reg5_${suffix}@uvaq.edu.mx` } })) === 0);

  // Entrar bien no gasta intentos
  const other = await createUser('e_bien');
  const okStatuses = [];
  for (let i = 0; i < 12; i++) okStatuses.push((await login(`${other.username}@uvaq.edu.mx`, 'password123')).status);
  check('12 logins correctos seguidos → todos 200', okStatuses.every((s) => s === 200), okStatuses.join(','));
}

// =====================================================================================
// Respuestas de error de la API (ids enormes, body demasiado grande, ruta inexistente)
// =====================================================================================
async function apiErrors(user) {
  const bigId = 99999999999; // más grande que un integer de PostgreSQL
  const readBig = await call('PATCH', `/notifications/${bigId}/read`, user.token);
  check('id más grande que un integer → 400 (no 500)', readBig.status === 400, readBig.data?.message);
  const chatBig = await call('POST', '/chat/conversations', user.token, { user_id: bigId });
  check('user_id más grande que un integer → 400 (no 500)', chatBig.status === 400, chatBig.data?.message);
  check('el id máximo de un integer sigue siendo válido (404)', (await call('PATCH', '/notifications/2147483647/read', user.token)).status === 404);

  const huge = await call('POST', '/posts', user.token, { content: 'x'.repeat(200 * 1024) });
  check('body de más de 100 KB → 413 { message }', huge.status === 413 && typeof huge.data?.message === 'string', huge.data?.message);

  const missing = await call('GET', '/no-existe', user.token);
  check('ruta inexistente de la API → 404 en JSON', missing.status === 404 && missing.data?.message === 'Ruta no encontrada');
  check('también sin sesión y con otro método', (await call('POST', '/auth/no-existe')).status === 404);
}

async function main() {
  try {
    await tests();
  } finally {
    openSockets.forEach((socket) => socket.disconnect()); // si no, el proceso no termina
  }
}

async function tests() {
  const admin = await loginAdmin();
  const alumno = await createUser('a_alumno'); // ya aprobado (createUser lo aprueba en la BD)

  // =====================================================================================
  // 1. Registro y aprobación
  // =====================================================================================
  const adminSocket = (await connect(admin.token)).socket;
  const requestEvent = nextEvent(adminSocket, 'notification:new');
  const countEvent = nextEvent(adminSocket, ADMIN_EVENTS.PENDING_USERS);

  const pendingEmail = `a_pend_${suffix}@uvaq.edu.mx`;
  const pendingName = `a_pend_${suffix}`;
  const reg = await call('POST', '/auth/register', null, { username: pendingName, email: pendingEmail, password: 'password123' });
  show('POST /auth/register', reg);
  const pending = await User.findOne({ where: { email: pendingEmail } });
  if (pending) trackUser(pending.id);
  check('registro → 201 { pending: true } sin token ni usuario', reg.status === 201 && reg.data.pending === true && !reg.data.token && !reg.data.user);
  check('la cuenta queda con is_approved = false', pending?.is_approved === false);

  const pendingLogin = await login(pendingEmail, 'password123');
  check('login de una cuenta pendiente → 403 con su mensaje', pendingLogin.status === 403 && pendingLogin.data.message === AUTH_MESSAGES.PENDING, pendingLogin.data.message);
  check('contraseña incorrecta de una pendiente → 401 (no revela que existe)', (await login(pendingEmail, 'otra-cosa')).status === 401);

  const notification = (await requestEvent)?.notification;
  check('los administradores reciben account_request (actor = quien se registró)', notification?.type === NOTIFICATION_TYPES.ACCOUNT_REQUEST && notification.reference_id === pending.id && notification.actor?.id === pending.id, JSON.stringify(notification));
  check(`socket: ${ADMIN_EVENTS.PENDING_USERS} con el contador`, (await countEvent)?.pending_count >= 1);
  const pendingCount = await call('GET', '/admin/users/pending-count', admin.token);
  check('GET /admin/users/pending-count', pendingCount.status === 200 && pendingCount.data.pending_count >= 1);

  const pendingList = await call('GET', `/admin/users?status=pending&q=${pendingName}`, admin.token);
  check('filtro status=pending la muestra (is_approved false)', pendingList.data.total === 1 && pendingList.data.users[0].is_approved === false);
  check('no aparece en status=active', (await call('GET', `/admin/users?status=active&q=${pendingName}`, admin.token)).data.total === 0);
  check('no aparece en la búsqueda de usuarios', !(await call('GET', `/users/search?q=${pendingName}`, alumno.token)).data.users.some((u) => u.id === pending.id));
  check('su perfil no existe → 404', (await call('GET', `/users/${pendingName}`, alumno.token)).status === 404);
  const stats = (await call('GET', '/admin/stats', admin.token)).data.users;
  check('estadísticas: pending_approval separado de activos', stats.pending_approval >= 1 && stats.total === stats.active + stats.suspended + stats.pending_approval);

  check('un no administrador no aprueba → 403', (await call('PATCH', `/admin/users/${pending.id}/approve`, alumno.token)).status === 403);
  const approvedCount = nextEvent(adminSocket, ADMIN_EVENTS.PENDING_USERS);
  const approved = await call('PATCH', `/admin/users/${pending.id}/approve`, admin.token);
  show('PATCH /admin/users/:id/approve', approved);
  check('aprobar → 200 con is_approved true', approved.status === 200 && approved.data.user.is_approved === true);
  check('el contador de pendientes se actualiza por socket', (await approvedCount) !== null);
  const approvalEmail = await lastEmailTo(pendingEmail);
  check('se guarda el correo simulado "Tu cuenta fue aprobada"', approvalEmail?.subject === 'Tu cuenta fue aprobada' && approvalEmail.user_id === pending.id && approvalEmail.body_html.includes('<a '));
  const adminNotifications = (await call('GET', '/notifications?limit=30', admin.token)).data.notifications;
  check('al aprobar se quita el aviso account_request', !adminNotifications.some((n) => n.type === NOTIFICATION_TYPES.ACCOUNT_REQUEST && n.reference_id === pending.id));
  check('aprobar dos veces → 409', (await call('PATCH', `/admin/users/${pending.id}/approve`, admin.token)).status === 409);
  const approvedLogin = await login(pendingEmail, 'password123');
  check('ya aprobada, inicia sesión', approvedLogin.status === 200 && Boolean(approvedLogin.data.token));

  // Rechazar: borra la cuenta (solo si nunca fue aprobada)
  const rejectEmail = `a_rech_${suffix}@uvaq.edu.mx`;
  await call('POST', '/auth/register', null, { username: `a_rech_${suffix}`, email: rejectEmail, password: 'password123' });
  const toReject = await User.findOne({ where: { email: rejectEmail } });
  trackUser(toReject.id);
  check('rechazar una cuenta aprobada → 409', (await call('DELETE', `/admin/users/${pending.id}/reject`, admin.token)).status === 409);
  const rejected = await call('DELETE', `/admin/users/${toReject.id}/reject`, admin.token);
  check('rechazar una pendiente → 204 y la cuenta se borra', rejected.status === 204 && (await User.count({ where: { id: toReject.id } })) === 0);
  check('rechazar un usuario que no existe → 404', (await call('DELETE', `/admin/users/${toReject.id}/reject`, admin.token)).status === 404);

  await institutionalEmails(admin);
  await usernamesAndLoginLimit(admin);
  await apiErrors(alumno);

  // =====================================================================================
  // 2. Usuario creado por el Administrador (contraseña temporal) y cambio obligatorio
  // =====================================================================================
  const newEmail = `a_nuevo_${suffix}@uvaq.edu.mx`;
  const createdRes = await call('POST', '/admin/users', admin.token, { username: `a_nuevo_${suffix}`, email: newEmail, role: ROLES.DOCENTE });
  show('POST /admin/users', { status: createdRes.status, data: { ...createdRes.data, temp_password: '(oculta en el log)' } });
  if (createdRes.data?.user) trackUser(createdRes.data.user.id);
  const temp = createdRes.data?.temp_password;
  check(`crear usuario → 201 con contraseña temporal de ${TEMP_PASSWORD_LENGTH} caracteres`, createdRes.status === 201 && temp?.length === TEMP_PASSWORD_LENGTH);
  check('ya aprobado, con el rol pedido y must_change_password', createdRes.data.user.is_approved && createdRes.data.user.role === ROLES.DOCENTE && createdRes.data.user.must_change_password === true);
  const welcome = await lastEmailTo(newEmail);
  check('la contraseña temporal también va en el correo simulado', welcome?.subject === 'Tu cuenta fue creada' && welcome.body_text.includes(temp));
  check('email repetido → 409', (await call('POST', '/admin/users', admin.token, { username: `a_otro_${suffix}`, email: newEmail, role: ROLES.ALUMNO })).status === 409);
  check('rol inválido → 400', (await call('POST', '/admin/users', admin.token, { username: `a_otro_${suffix}`, email: `x_${suffix}@uvaq.edu.mx`, role: 'Rey' })).status === 400);
  check('un no administrador no crea usuarios → 403', (await call('POST', '/admin/users', alumno.token, { username: `a_otro_${suffix}`, email: `y_${suffix}@uvaq.edu.mx`, role: ROLES.ALUMNO })).status === 403);

  const tempLogin = await login(newEmail, temp);
  check('con la contraseña temporal el login funciona (must_change_password true)', tempLogin.status === 200 && tempLogin.data.user.must_change_password === true);
  const tempToken = tempLogin.data.token;
  const meTemp = await call('GET', '/auth/me', tempToken);
  check('GET /auth/me funciona y avisa must_change_password', meTemp.status === 200 && meTemp.data.user.must_change_password === true);
  const blocked = await call('GET', '/posts', tempToken);
  check('cualquier otra ruta → 403 hasta cambiarla', blocked.status === 403 && blocked.data.message === AUTH_MESSAGES.MUST_CHANGE_PASSWORD, blocked.data.message);
  check('el socket también la rechaza', Boolean((await connect(tempToken)).error));

  const change = (token, current, next) => call('POST', '/auth/change-password', token, { current_password: current, new_password: next });
  check('contraseña actual incorrecta → 400 (no 401: no cierra la sesión)', (await change(tempToken, 'incorrecta', 'nuevaClave123')).status === 400);
  check('la nueva igual a la actual → 400', (await change(tempToken, temp, temp)).status === 400);
  check('la nueva de menos de 8 caracteres → 400', (await change(tempToken, temp, 'corta')).status === 400);
  const changed = await change(tempToken, temp, 'nuevaClave123');
  show('POST /auth/change-password', { status: changed.status, data: { user: changed.data.user, token: changed.data.token ? '(nuevo)' : null } });
  check('cambiar → 200 con token nuevo y must_change_password false', changed.status === 200 && Boolean(changed.data.token) && changed.data.user.must_change_password === false);
  const oldSession = await call('GET', '/auth/me', tempToken);
  check('el token anterior deja de funcionar → 401', oldSession.status === 401 && oldSession.data.message === AUTH_MESSAGES.SESSION_EXPIRED, oldSession.data.message);
  const newToken = changed.data.token;
  check('con el token nuevo ya usa la app', (await call('GET', '/posts', newToken)).status === 200);
  const dbUser = await User.findOne({ where: { email: newEmail } });
  check('password_changed_at se guardó', dbUser.password_changed_at instanceof Date);

  // Restablecer desde el panel
  const docenteSocket = (await connect(newToken)).socket;
  const disconnected = nextEvent(docenteSocket, 'disconnect');
  const reset = await call('POST', `/admin/users/${dbUser.id}/reset-password`, admin.token);
  check('restablecer → 200 con otra contraseña temporal', reset.status === 200 && reset.data.temp_password?.length === TEMP_PASSWORD_LENGTH && reset.data.temp_password !== temp);
  check('se desconectan sus sockets', (await disconnected) !== null);
  check('su sesión anterior deja de funcionar → 401', (await call('GET', '/auth/me', newToken)).status === 401);
  check('va en el correo "Tu contraseña fue restablecida"', (await lastEmailTo(newEmail))?.body_text.includes(reset.data.temp_password));
  check('vuelve a tener que cambiarla', (await login(newEmail, reset.data.temp_password)).data.user?.must_change_password === true);
  check('el administrador no se restablece a sí mismo → 400', (await call('POST', `/admin/users/${admin.user.id}/reset-password`, admin.token)).status === 400);
  check('un no administrador no restablece → 403', (await call('POST', `/admin/users/${dbUser.id}/reset-password`, alumno.token)).status === 403);

  // =====================================================================================
  // 3. Recuperar contraseña (correo simulado)
  // =====================================================================================
  const target = alumno.user;
  const unknown = await forgot(`nadie_${suffix}@prueba.test`); // otro dominio: mismo mensaje genérico
  const known = await forgot(target.email);
  show('POST /auth/forgot-password', known);
  check('forgot-password responde lo mismo exista o no el correo', unknown.status === 200 && known.status === 200 && unknown.raw === known.raw && known.data.message === FORGOT_PASSWORD_MESSAGE);
  check('la respuesta NO contiene ningún token', !/[a-f0-9]{64}/.test(known.raw));
  const resetMail = await lastEmailTo(target.email);
  const link = resetMail?.body_text.match(/\/recuperar\/([a-f0-9]{64})/);
  const token1 = link?.[1];
  check('el correo queda en simulated_emails con el enlace /recuperar/:token', resetMail?.subject === 'Recupera tu contraseña' && Boolean(token1));
  const stored = await Recover.findOne({ where: { user_id: target.id, used_at: null } });
  check('en recovers solo está el hash SHA-256 del token', stored?.token === hashToken(token1) && stored.token !== token1);
  const otherDomain = await forgot(`alguien_${suffix}@gmail.com`, `auth-domain-${suffix}`);
  check('forgot-password con un correo de otro dominio → el mismo mensaje genérico (200)', otherDomain.status === 200 && otherDomain.raw === known.raw);
  check('no hay correo para el email inexistente', (await lastEmailTo(`nadie_${suffix}@prueba.test`)) === null);

  await forgot(target.email); // pide otro: el anterior se invalida
  const token2 = (await lastEmailTo(target.email)).body_text.match(/\/recuperar\/([a-f0-9]{64})/)[1];
  check('pedir otro invalida el anterior (solo 1 sin usar)', (await Recover.count({ where: { user_id: target.id, used_at: null } })) === 1);
  check('el enlace anterior → 400', (await call('GET', `/auth/reset-password/${token1}`)).status === 400);
  check('GET del enlace vigente → 200 { valid: true }', (await call('GET', `/auth/reset-password/${token2}`)).data?.valid === true);
  check('un token con formato inválido → 400', (await call('GET', '/auth/reset-password/abc')).status === 400);

  const sessionBefore = alumno.token;
  const reset1 = await call('POST', `/auth/reset-password/${token2}`, null, { new_password: 'recuperada123' });
  check('restablecer con el enlace → 200', reset1.status === 200, reset1.data?.message);
  check('el token de sesión anterior deja de funcionar → 401', (await call('GET', '/auth/me', sessionBefore)).status === 401);
  check('inicia sesión con la nueva contraseña', (await login(target.email, 'recuperada123')).status === 200);
  check('el mismo enlace por segunda vez → 400', (await call('POST', `/auth/reset-password/${token2}`, null, { new_password: 'otraClave123' })).status === 400);
  check('contraseña nueva corta → 400', (await call('POST', `/auth/reset-password/${token2}`, null, { new_password: 'x' })).status === 400);

  await forgot(target.email);
  const token3 = (await lastEmailTo(target.email)).body_text.match(/\/recuperar\/([a-f0-9]{64})/)[1];
  await Recover.update({ expires_at: new Date(Date.now() - 1000) }, { where: { token: hashToken(token3) } });
  check('un enlace vencido → 400 (GET y POST)', (await call('GET', `/auth/reset-password/${token3}`)).status === 400 && (await call('POST', `/auth/reset-password/${token3}`, null, { new_password: 'otraClave123' })).status === 400);

  // Rate limit: 5 por ventana; la sexta → 429 (con otro contador para no afectar lo anterior)
  const limitKey = `limit-${suffix}`;
  const attempts = [];
  for (let i = 0; i < 6; i++) attempts.push((await forgot(`nadie_${suffix}@prueba.test`, limitKey)).status);
  check('rate limit: 5 solicitudes pasan y la sexta → 429', attempts.slice(0, 5).every((s) => s === 200) && attempts[5] === 429, attempts.join(','));

  // =====================================================================================
  // 4. Bandeja de correos simulados
  // =====================================================================================
  const newLogin = await login(target.email, 'recuperada123');
  check('un no administrador → 403 en /admin/emails', (await call('GET', '/admin/emails', newLogin.data.token)).status === 403);
  const inbox = await call('GET', `/admin/emails?q=${encodeURIComponent(target.email)}`, admin.token);
  show('GET /admin/emails?q=', { status: inbox.status, data: { ...inbox.data, emails: inbox.data.emails.slice(0, 2) } });
  check('el administrador ve los correos, del más reciente al más antiguo', inbox.status === 200 && inbox.data.total >= 3 && inbox.data.emails[0].id > inbox.data.emails[1].id);
  check('la lista no trae el cuerpo', !('body_text' in inbox.data.emails[0]));
  const detail = await call('GET', `/admin/emails/${inbox.data.emails[0].id}`, admin.token);
  check('GET /admin/emails/:id trae el correo completo', detail.status === 200 && detail.data.email.body_html.includes('/recuperar/') && Boolean(detail.data.email.body_text));
  check('correo inexistente → 404', (await call('GET', '/admin/emails/999999999', admin.token)).status === 404);
  check('buscar por asunto', (await call('GET', `/admin/emails?q=${encodeURIComponent('Tu cuenta fue creada')}`, admin.token)).data.emails.some((e) => e.to_email === newEmail));
}

run(main);
