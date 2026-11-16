// Prueba de extremo a extremo del chat privado: API /api/chat, eventos de Socket.IO (message:new, message:read,
// chat:unread-count, chat:typing) y can_message del perfil.
// Requisitos: el backend corriendo (npm run dev) y el seed aplicado (npm run seed).
// Uso: npm run test:chat
// Crea usuarios temporales y al final los borra (conversaciones y mensajes se borran en cascada).
const { io } = require('socket.io-client');
const { User } = require('./src/models');
const { call, check, show, createUser, run } = require('./test-helpers');

const SOCKET_URL = `http://localhost:${(process.env.PORT || '3001').trim()}`;
const WAIT_MS = 2000;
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

// Empieza a escuchar ANTES de la acción → payload, o null si no llegó a tiempo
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

const open = (from, to) => call('POST', '/chat/conversations', from.token, { user_id: to.user.id });
const send = (from, conversationId, content, clientId) =>
  call('POST', `/chat/conversations/${conversationId}/messages`, from.token, { content, client_id: clientId });
const unread = async (user) => (await call('GET', '/chat/unread-count', user.token)).data.unread_count;
const profile = async (viewer, target) => (await call('GET', `/users/${target.username}`, viewer.token)).data.user;

async function main() {
  try {
    await tests();
  } finally {
    openSockets.forEach((socket) => socket.disconnect()); // si no, el proceso no termina
  }
}

async function tests() {
  const ana = await createUser('ana'); // privada (por defecto)
  const beto = await createUser('beto'); // privada, será amigo de Ana
  const carla = await createUser('carla'); // pública
  const dani = await createUser('dani'); // privada, no es amiga de nadie
  const eva = await createUser('eva'); // tercera persona

  await call('PATCH', '/users/me/privacy', carla.token, { is_private: false });
  const solicitud = await call('POST', `/users/${ana.user.id}/friend-request`, beto.token);
  await call('POST', `/users/friend-requests/${solicitud.data.request_id}/accept`, ana.token);

  // --- can_message en el perfil ---
  check('perfil: Ana → Beto (amigos) can_message = true', (await profile(ana, beto)).can_message === true);
  check('perfil: Ana → Carla (pública) can_message = true', (await profile(ana, carla)).can_message === true);
  check('perfil: Ana → Dani (privada, no amiga) can_message = false', (await profile(ana, dani)).can_message === false);
  check('perfil propio: can_message = false', (await profile(ana, ana)).can_message === false);

  // --- Iniciar conversaciones ---
  const conAmigo = await open(ana, beto);
  show('POST /chat/conversations (Ana → Beto)', conAmigo);
  check('con un amigo → 201', conAmigo.status === 201 && conAmigo.data.conversation.other_user.id === beto.user.id);
  check('nueva: sin mensajes y can_message = true', conAmigo.data.conversation.last_message === null && conAmigo.data.conversation.can_message === true);
  const convId = conAmigo.data.conversation.id;
  const conPublica = await open(ana, carla);
  check('con una cuenta pública → 201', conPublica.status === 201);
  const conPrivada = await open(ana, dani);
  check('con una cuenta privada que no es amiga → 403', conPrivada.status === 403, conPrivada.data.message);
  const conmigo = await open(ana, ana);
  check('contigo mismo → 400', conmigo.status === 400);
  const noExiste = await call('POST', '/chat/conversations', ana.token, { user_id: 999999999 });
  check('con un usuario inexistente → 404', noExiste.status === 404);
  const otraVez = await open(ana, beto);
  check('otra vez (mismo sentido) → 200 y la misma conversación', otraVez.status === 200 && otraVez.data.conversation.id === convId);
  const alReves = await open(beto, ana);
  check('al revés (Beto → Ana) → la misma conversación', alReves.data.conversation.id === convId);
  check('Beto la ve con other_user = Ana', alReves.data.conversation.other_user.username === ana.username);

  // --- Un tercero no puede verla ---
  const leerAjena = await call('GET', `/chat/conversations/${convId}/messages`, eva.token);
  check('un tercero lee los mensajes → 404', leerAjena.status === 404, leerAjena.data.message);
  check('un tercero pide la conversación → 404', (await call('GET', `/chat/conversations/${convId}`, eva.token)).status === 404);
  check('un tercero envía → 404', (await send(eva, convId, 'hola')).status === 404);
  check('un tercero la marca como leída → 404', (await call('PATCH', `/chat/conversations/${convId}/read`, eva.token)).status === 404);

  // --- Bandeja: las vacías no aparecen ---
  const bandejaVacia = await call('GET', '/chat/conversations', ana.token);
  check('bandeja sin mensajes → vacía', bandejaVacia.status === 200 && bandejaVacia.data.conversations.length === 0);

  // --- Enviar: message:new a los dos y contador del receptor ---
  const anaSocket = await connect(ana);
  const anaTab2 = await connect(ana); // otra pestaña de Ana
  const betoSocket = await connect(beto);
  const evaSocket = await connect(eva);

  let recibido = nextEvent(anaSocket, 'message:new');
  const contadorAna = nextEvent(anaSocket, 'chat:unread-count');
  const eco = nextEvent(betoSocket, 'message:new');
  const enviado = await send(beto, convId, '  Hola Ana \n¿cómo estás?  ', 'tmp-1');
  show('POST /chat/conversations/:id/messages (Beto)', enviado);
  check('enviar → 201 con el mensaje (con trim) y el client_id', enviado.status === 201 && enviado.data.message.content === 'Hola Ana \n¿cómo estás?' && enviado.data.client_id === 'tmp-1');
  const nuevo = await recibido;
  check('Ana recibe message:new con el client_id', nuevo?.message.id === enviado.data.message.id && nuevo.client_id === 'tmp-1' && nuevo.conversation_id === convId);
  check('Beto (remitente) también recibe message:new (sus otras pestañas)', (await eco)?.message.id === enviado.data.message.id);
  check('Ana recibe chat:unread-count = 1', (await contadorAna)?.unread_count === 1);
  check('GET /chat/unread-count de Ana = 1', (await unread(ana)) === 1);
  check('el contador de Beto (remitente) sigue en 0', (await unread(beto)) === 0);

  // Otro mensaje en la misma conversación: sigue siendo 1 conversación sin leer
  await send(beto, convId, 'Segundo mensaje');
  check('2 mensajes sin leer en la misma conversación → contador = 1 (cuenta conversaciones)', (await unread(ana)) === 1);

  // --- Bandeja con datos ---
  await send(carla, conPublica.data.conversation.id, 'Hola, soy Carla'); // la más reciente
  const bandeja = await call('GET', '/chat/conversations', ana.token);
  show('GET /chat/conversations (Ana)', bandeja);
  const [primera, segunda] = bandeja.data.conversations;
  check('bandeja ordenada: Carla (último mensaje) primero, luego Beto', primera?.other_user.username === carla.username && segunda?.other_user.username === beto.username);
  check('conversación con Beto: last_message, unread_count = 2 y can_message', segunda?.last_message?.content === 'Segundo mensaje' && segunda.last_message.sender_id === beto.user.id && segunda.unread_count === 2 && segunda.can_message === true);
  const pagina1 = await call('GET', '/chat/conversations?limit=1', ana.token);
  const pagina2 = await call('GET', `/chat/conversations?limit=1&cursor=${pagina1.data.nextCursor}`, ana.token);
  check('bandeja paginada: página 1 Carla, página 2 Beto, sin más', pagina1.data.conversations[0]?.id === primera?.id && pagina2.data.conversations[0]?.id === segunda?.id && pagina2.data.nextCursor === null);

  // --- Marcar como leída: message:read al remitente ---
  const visto = nextEvent(betoSocket, 'message:read');
  const contadorOtraPestana = nextEvent(anaTab2, 'chat:unread-count');
  const leida = await call('PATCH', `/chat/conversations/${convId}/read`, ana.token);
  check('PATCH /read → unread_count = 1 (queda la de Carla)', leida.status === 200 && leida.data.unread_count === 1, JSON.stringify(leida.data));
  const avisoVisto = await visto;
  check('Beto recibe message:read (para el "Visto")', avisoVisto?.conversation_id === convId && avisoVisto.reader_id === ana.user.id);
  check('la otra pestaña de Ana recibe chat:unread-count = 1', (await contadorOtraPestana)?.unread_count === 1);
  const sinVisto = nextEvent(betoSocket, 'message:read', 800);
  await call('PATCH', `/chat/conversations/${convId}/read`, ana.token);
  check('marcar otra vez sin nada nuevo → no se repite message:read', (await sinVisto) === null);

  // --- Historial hacia atrás ---
  await send(ana, convId, 'Respuesta 1');
  await send(ana, convId, 'Respuesta 2');
  const historial = await call('GET', `/chat/conversations/${convId}/messages?limit=3`, beto.token);
  show('GET /chat/conversations/:id/messages?limit=3 (Beto)', historial);
  const contenidos = historial.data.messages.map((m) => m.content);
  check('del más nuevo al más viejo, con nextCursor', JSON.stringify(contenidos) === JSON.stringify(['Respuesta 2', 'Respuesta 1', 'Segundo mensaje']) && historial.data.nextCursor !== null);
  const anteriores = await call('GET', `/chat/conversations/${convId}/messages?limit=3&cursor=${historial.data.nextCursor}`, beto.token);
  check('página anterior: el primer mensaje, ya leído, sin más', anteriores.data.messages.length === 1 && anteriores.data.messages[0].is_read === true && anteriores.data.nextCursor === null);

  // --- Validaciones del contenido ---
  check('mensaje vacío → 400', (await send(ana, convId, '')).status === 400);
  check('solo espacios → 400', (await send(ana, convId, '   \n ')).status === 400);
  check('sin content → 400', (await call('POST', `/chat/conversations/${convId}/messages`, ana.token, {})).status === 400);
  const largo = await send(ana, convId, 'a'.repeat(2001));
  check('2001 caracteres → 400', largo.status === 400, largo.data.message);
  check('2000 caracteres → 201', (await send(ana, convId, 'a'.repeat(2000))).status === 201);
  check('client_id que no es texto → 400', (await send(ana, convId, 'hola', 123)).status === 400);

  // --- "escribiendo..." ---
  const escribiendo = nextEvent(betoSocket, 'chat:typing');
  anaSocket.emit('chat:typing', { conversation_id: convId });
  const typing = await escribiendo;
  check('chat:typing llega al otro participante con user_id', typing?.conversation_id === convId && typing.user_id === ana.user.id);
  const segundaTecla = nextEvent(betoSocket, 'chat:typing');
  anaSocket.emit('chat:typing', { conversation_id: convId });
  check('una segunda tecla también llega (ya validada en memoria)', Boolean(await segundaTecla));
  const intruso = nextEvent(betoSocket, 'chat:typing', 800);
  const intrusoAna = nextEvent(anaSocket, 'chat:typing', 800);
  evaSocket.emit('chat:typing', { conversation_id: convId });
  check('chat:typing de alguien que no participa → no llega a nadie', (await intruso) === null && (await intrusoAna) === null);
  const basura = nextEvent(betoSocket, 'chat:typing', 500);
  anaSocket.emit('chat:typing', { conversation_id: 'abc' });
  check('chat:typing con un id inválido → se ignora', (await basura) === null);

  // --- Responder: una cuenta pública le contesta a una privada que le escribió ---
  await call('PATCH', '/users/me/privacy', dani.token, { is_private: true });
  const daniCarla = await open(dani, carla); // Dani (privada) → Carla (pública): permitido
  check('Dani (privada) inicia chat con Carla (pública) → 201', daniCarla.status === 201);
  await send(dani, daniCarla.data.conversation.id, 'Hola Carla');
  const respuesta = await send(carla, daniCarla.data.conversation.id, 'Hola Dani');
  check('Carla (pública) le responde a Dani (privada, no amiga) → 201', respuesta.status === 201);
  check('pero Carla NO puede iniciar un chat con Eva (privada, no amiga) → 403', (await open(carla, eva)).status === 403);

  // --- Después de eliminar la amistad (los dos privados) ---
  await call('DELETE', `/users/${beto.user.id}/friend`, ana.token);
  const leerDespues = await call('GET', `/chat/conversations/${convId}/messages`, ana.token);
  check('sin amistad: el historial se puede leer → 200', leerDespues.status === 200 && leerDespues.data.messages.length > 0);
  const enviarDespues = await send(beto, convId, '¿Sigues ahí?');
  check('sin amistad: enviar → 403 con el mensaje', enviarDespues.status === 403 && enviarDespues.data.message === 'Ya no puedes enviar mensajes a este usuario', enviarDespues.data.message);
  check('sin amistad: Ana tampoco puede enviar → 403', (await send(ana, convId, 'hola')).status === 403);
  const enBandeja = (await call('GET', '/chat/conversations', ana.token)).data.conversations.find((c) => c.id === convId);
  check('sin amistad: la bandeja la muestra con can_message = false', enBandeja?.can_message === false);
  check('sin amistad: el perfil muestra can_message = false', (await profile(ana, beto)).can_message === false);
  check('sin amistad: abrirla otra vez → 200 (se puede leer el historial)', (await open(ana, beto)).status === 200);

  // --- Cuenta suspendida ---
  await User.update({ is_active: false }, { where: { id: carla.user.id } });
  check('a un usuario suspendido no se le puede escribir → 403', (await send(ana, conPublica.data.conversation.id, 'hola')).status === 403);
}

run(main);
