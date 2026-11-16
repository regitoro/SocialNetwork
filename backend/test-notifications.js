// Prueba de extremo a extremo de las notificaciones: Socket.IO (autenticación, salas, eventos) y la API
// /api/notifications, más GET /api/posts/:id.
// Requisitos: el backend corriendo (npm run dev) y el seed aplicado (npm run seed).
// Uso: npm run test:notifications
// Crea usuarios temporales y al final los borra (sus notificaciones se borran en cascada).
const { io } = require('socket.io-client');
const { Notification } = require('./src/models');
const { call, check, show, createUser, run } = require('./test-helpers');

const SOCKET_URL = `http://localhost:${(process.env.PORT || '3001').trim()}`;
const WAIT_MS = 2000; // cuánto se espera un evento antes de darlo por perdido
const openSockets = [];

// Conecta un socket con ese token → { socket } si se conectó, { error } si el servidor lo rechazó
function connect(token) {
  return new Promise((resolve) => {
    const socket = io(SOCKET_URL, { auth: token ? { token } : {}, reconnection: false, forceNew: true });
    openSockets.push(socket);
    socket.once('connect', () => resolve({ socket }));
    socket.once('connect_error', (error) => resolve({ error }));
  });
}

// Empieza a escuchar ANTES de la acción. Devuelve una promesa con el payload, o null si no llegó a tiempo.
function nextEvent(socket, event, ms = WAIT_MS) {
  return new Promise((resolve) => {
    const handler = (payload) => {
      clearTimeout(timer);
      resolve(payload);
    };
    const timer = setTimeout(() => {
      socket.off(event, handler);
      resolve(null);
    }, ms);
    socket.once(event, handler);
  });
}

const unread = async (user) => (await call('GET', '/notifications/unread-count', user.token)).data.unread_count;
const countRows = (where) => Notification.count({ where });

async function main() {
  try {
    await tests();
  } finally {
    openSockets.forEach((socket) => socket.disconnect()); // si no, el proceso no termina
  }
}

async function tests() {
  const ana = await createUser('ana');
  const beto = await createUser('beto');
  const carla = await createUser('carla');

  // --- Autenticación del socket ---
  const sinToken = await connect(null);
  check('socket sin token → rechazado con "No autorizado"', sinToken.error?.message === 'No autorizado', sinToken.error?.message);
  const tokenMalo = await connect('esto.no.es.un.token');
  check('socket con token inválido → rechazado', tokenMalo.error?.message === 'No autorizado', tokenMalo.error?.message);

  const anaTab1 = (await connect(ana.token)).socket;
  const anaTab2 = (await connect(ana.token)).socket; // segunda pestaña de Ana
  const betoSocket = (await connect(beto.token)).socket;
  check('socket con token válido → conectado (2 pestañas de Ana y 1 de Beto)', Boolean(anaTab1?.connected && anaTab2?.connected && betoSocket?.connected));

  // --- Endpoints básicos ---
  const vacia = await call('GET', '/notifications', ana.token);
  check('GET /notifications sin avisos → lista vacía', vacia.status === 200 && vacia.data.notifications.length === 0 && vacia.data.nextCursor === null);
  check('contador inicial = 0', (await unread(ana)) === 0);
  const sinSesion = await call('GET', '/notifications', null);
  check('GET /notifications sin sesión → 401', sinSesion.status === 401);

  // --- GET /posts/:id ---
  const post = await call('POST', '/posts', ana.token, { content: 'Post de Ana (Amigos, cuenta privada)' });
  const postId = post.data.post.id;
  const propio = await call('GET', `/posts/${postId}`, ana.token);
  check('GET /posts/:id del autor → 200 con el post', propio.status === 200 && propio.data.post.id === postId && propio.data.post.likes_count === 0);
  const ajeno = await call('GET', `/posts/${postId}`, beto.token);
  check('GET /posts/:id de una cuenta privada sin ser amigo → 404', ajeno.status === 404, ajeno.data?.message);
  const noExiste = await call('GET', '/posts/999999999', ana.token);
  check('GET /posts/:id inexistente → 404', noExiste.status === 404);
  const idMalo = await call('GET', '/posts/abc', ana.token);
  check('GET /posts/abc → 400', idMalo.status === 400);
  // Beto necesita poder ver el post para darle like: Ana hace pública su cuenta
  await call('PATCH', '/users/me/privacy', ana.token, { is_private: false });
  check('con la cuenta pública, Beto ve el post → 200', (await call('GET', `/posts/${postId}`, beto.token)).status === 200);

  // --- Like: notification:new en todas las pestañas ---
  let tab1 = nextEvent(anaTab1, 'notification:new');
  let tab2 = nextEvent(anaTab2, 'notification:new');
  const ajenoEvento = nextEvent(betoSocket, 'notification:new');
  await call('POST', `/posts/${postId}/like`, beto.token);
  const [nuevo1, nuevo2, deBeto] = await Promise.all([tab1, tab2, ajenoEvento]);
  console.log('\n--- notification:new (like)');
  console.log(JSON.stringify(nuevo1, null, 2));
  check(
    'like de Beto → Ana recibe notification:new tipo like con el actor y el post',
    nuevo1?.notification.type === 'like' && nuevo1.notification.reference_id === postId &&
      nuevo1.notification.actor?.username === beto.username && nuevo1.notification.is_read === false
  );
  check('el evento trae unread_count = 1', nuevo1?.unread_count === 1);
  check('la segunda pestaña de Ana también lo recibe', nuevo2?.notification.id === nuevo1?.notification.id);
  check('Beto (quien dio el like) no recibe nada', deBeto === null);
  check('GET /unread-count = 1', (await unread(ana)) === 1);

  // --- Quitar el like: notification:removed ---
  const removido = nextEvent(anaTab1, 'notification:removed');
  await call('POST', `/posts/${postId}/like`, beto.token);
  const quitado = await removido;
  show('notification:removed (quitar like)', { status: 'socket', data: quitado });
  check('quitar el like → notification:removed con el id y unread_count = 0', quitado?.ids?.includes(nuevo1?.notification.id) && quitado.unread_count === 0);

  // --- Like, quitar, like: solo 1 aviso ---
  await call('POST', `/posts/${postId}/like`, beto.token);
  await call('POST', `/posts/${postId}/like`, beto.token);
  await call('POST', `/posts/${postId}/like`, beto.token);
  const likesDeBeto = await countRows({ user_id: ana.user.id, actor_id: beto.user.id, type: 'like', reference_id: postId });
  check('like, quitar y like de nuevo → solo 1 notificación', likesDeBeto === 1, `hay ${likesDeBeto}`);

  // --- Like a uno mismo ---
  const propioEvento = nextEvent(anaTab1, 'notification:new', 800);
  await call('POST', `/posts/${postId}/like`, ana.token);
  check('darte like a ti mismo → sin evento', (await propioEvento) === null);
  check('darte like a ti mismo → sin fila', (await countRows({ user_id: ana.user.id, actor_id: ana.user.id })) === 0);

  // --- Comentario ---
  tab1 = nextEvent(anaTab1, 'notification:new');
  await call('POST', `/posts/${postId}/comments`, beto.token, { content: '¡Buen post!' });
  const comentario = await tab1;
  check('comentario de Beto → Ana recibe tipo comment con el id del post', comentario?.notification.type === 'comment' && comentario.notification.reference_id === postId);
  const propioComentario = nextEvent(anaTab1, 'notification:new', 800);
  await call('POST', `/posts/${postId}/comments`, ana.token, { content: 'Gracias' });
  check('comentar tu propio post → sin aviso', (await propioComentario) === null);
  check('contador = 2 (like + comentario)', (await unread(ana)) === 2);

  // --- Solicitud de amistad: enviar y cancelar ---
  tab1 = nextEvent(anaTab1, 'notification:new');
  const enviada = await call('POST', `/users/${ana.user.id}/friend-request`, beto.token);
  const solicitud = await tab1;
  check(
    'solicitud de Beto → Ana recibe friend_request con el id de la solicitud',
    solicitud?.notification.type === 'friend_request' && solicitud.notification.reference_id === enviada.data.request_id
  );
  let removida = nextEvent(anaTab1, 'notification:removed');
  await call('DELETE', `/users/friend-requests/${enviada.data.request_id}`, beto.token); // Beto cancela
  check('Beto cancela → Ana recibe notification:removed', (await removida)?.ids?.includes(solicitud?.notification.id));

  // --- Solicitud: enviar y rechazar ---
  await call('POST', `/users/${ana.user.id}/friend-request`, beto.token);
  const pendiente = await call('GET', '/users/me/friend-requests?type=sent', beto.token);
  removida = nextEvent(anaTab1, 'notification:removed');
  await call('DELETE', `/users/friend-requests/${pendiente.data.requests[0].id}`, ana.token); // Ana rechaza
  check('Ana rechaza → se borra su aviso friend_request', Boolean(await removida) && (await countRows({ user_id: ana.user.id, type: 'friend_request' })) === 0);

  // --- Solicitud: enviar y aceptar ---
  const otra = await call('POST', `/users/${ana.user.id}/friend-request`, beto.token);
  const aceptada = nextEvent(betoSocket, 'notification:new');
  const quitadaAna = nextEvent(anaTab1, 'notification:removed');
  await call('POST', `/users/friend-requests/${otra.data.request_id}/accept`, ana.token);
  const avisoBeto = await aceptada;
  check(
    'Ana acepta → Beto recibe friend_accepted (reference_id = id de Ana)',
    avisoBeto?.notification.type === 'friend_accepted' && avisoBeto.notification.reference_id === ana.user.id &&
      avisoBeto.notification.actor?.id === ana.user.id
  );
  check('al aceptar se borra el friend_request de Ana', Boolean(await quitadaAna) && (await countRows({ user_id: ana.user.id, type: 'friend_request' })) === 0);

  // --- Aceptación automática (Carla → Beto y luego Beto → Carla) ---
  const carlaSocket = (await connect(carla.token)).socket;
  await call('POST', `/users/${beto.user.id}/friend-request`, carla.token);
  const autoCarla = nextEvent(carlaSocket, 'notification:new');
  const auto = await call('POST', `/users/${carla.user.id}/friend-request`, beto.token);
  const avisoCarla = await autoCarla;
  check('aceptación automática → amigos', auto.data.friendship_status === 'friends');
  check('aceptación automática → Carla recibe friend_accepted de Beto', avisoCarla?.notification.type === 'friend_accepted' && avisoCarla.notification.actor?.id === beto.user.id);
  check('aceptación automática → Beto ya no tiene el friend_request de Carla', (await countRows({ user_id: beto.user.id, type: 'friend_request' })) === 0);

  // --- Lista con cursor ---
  const lista = await call('GET', '/notifications?limit=1', ana.token);
  show('GET /notifications?limit=1 (Ana)', lista);
  check('lista paginada: 1 aviso y nextCursor', lista.data.notifications.length === 1 && lista.data.nextCursor !== null);
  const pagina2 = await call('GET', `/notifications?cursor=${lista.data.nextCursor}&limit=10`, ana.token);
  const ids = [...lista.data.notifications, ...pagina2.data.notifications].map((n) => n.id);
  check('las dos páginas suman los 2 avisos de Ana sin repetir', ids.length === 2 && new Set(ids).size === 2, JSON.stringify(ids));

  // --- Marcar como leídas ---
  const ajenaLeida = await call('PATCH', `/notifications/${avisoBeto?.notification.id}/read`, ana.token);
  check('marcar como leída una notificación ajena → 404', ajenaLeida.status === 404);
  const otraPestana = nextEvent(anaTab2, 'notification:count');
  const leida = await call('PATCH', `/notifications/${ids[0]}/read`, ana.token);
  check('PATCH /:id/read → unread_count = 1', leida.status === 200 && leida.data.unread_count === 1, JSON.stringify(leida.data));
  check('la otra pestaña recibe notification:count = 1', (await otraPestana)?.unread_count === 1);
  const todasEvento = nextEvent(anaTab2, 'notification:count');
  const todas = await call('PATCH', '/notifications/read-all', ana.token);
  check('PATCH /read-all → unread_count = 0', todas.status === 200 && todas.data.unread_count === 0);
  check('la otra pestaña recibe notification:count = 0', (await todasEvento)?.unread_count === 0);
  check('GET /unread-count = 0', (await unread(ana)) === 0);

  // --- Borrar el post quita sus avisos ---
  await call('DELETE', `/posts/${postId}`, ana.token);
  check('borrar el post → se borran sus avisos de like y comentario', (await countRows({ reference_id: postId, type: ['like', 'comment'] })) === 0);
}

run(main);
