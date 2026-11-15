// Prueba de extremo a extremo de las amistades (/api/users/... friend-request, friends) y de cómo afectan
// la visibilidad de los posts de nivel Amigos en cuentas privadas.
// Requisitos: el backend corriendo (npm run dev) y el seed aplicado (npm run seed).
// Uso: npm run test:friends
// Crea usuarios temporales y al final los borra (sus filas de friends se borran en cascada).
const { User } = require('./src/models');
const { call, check, show, createUser, run } = require('./test-helpers');

const postIds = (res) => res.data.posts.map((p) => p.id);
const profile = async (viewer, target) => (await call('GET', `/users/${target.username}`, viewer.token)).data.user;
const status = async (viewer, target) => (await profile(viewer, target)).friendship_status;

async function main() {
  const ana = await createUser('ana'); // cuenta privada (por defecto)
  const beto = await createUser('beto');
  const carla = await createUser('carla');
  const dani = await createUser('dani'); // se suspenderá
  await User.update({ is_active: false }, { where: { id: dani.user.id } });

  // --- Perfil: friends_count y friendship_status ---
  const propio = await profile(ana, ana);
  check('mi perfil: friendship_status = self y friends_count = 0', propio.friendship_status === 'self' && propio.friends_count === 0);
  const ajeno = await profile(beto, ana);
  check('perfil ajeno sin relación: none y sin request_id', ajeno.friendship_status === 'none' && ajeno.request_id === null);

  // --- Validaciones al enviar ---
  const aMiMismo = await call('POST', `/users/${ana.user.id}/friend-request`, ana.token);
  check('solicitud a ti mismo → 400', aMiMismo.status === 400, aMiMismo.data.message);
  const aSuspendido = await call('POST', `/users/${dani.user.id}/friend-request`, ana.token);
  check('solicitud a un usuario suspendido → 404', aSuspendido.status === 404, aSuspendido.data.message);
  const noExiste = await call('POST', '/users/999999999/friend-request', ana.token);
  check('solicitud a un usuario inexistente → 404', noExiste.status === 404);
  const idInvalido = await call('POST', '/users/abc/friend-request', ana.token);
  check('id no numérico → 400', idInvalido.status === 400);

  // --- Enviar (Beto → Ana) ---
  const enviada = await call('POST', `/users/${ana.user.id}/friend-request`, beto.token);
  show('POST /users/:id/friend-request (Beto → Ana)', enviada);
  check('enviar → pending_sent con request_id', enviada.status === 200 && enviada.data.friendship_status === 'pending_sent' && Boolean(enviada.data.request_id));
  const requestId = enviada.data.request_id;

  const duplicada = await call('POST', `/users/${ana.user.id}/friend-request`, beto.token);
  check('solicitud duplicada → 409', duplicada.status === 409, duplicada.data.message);

  const vistaPorAna = await profile(ana, beto);
  check('Ana ve a Beto como pending_received con el mismo request_id', vistaPorAna.friendship_status === 'pending_received' && vistaPorAna.request_id === requestId);
  check('Beto ve a Ana como pending_sent', (await status(beto, ana)) === 'pending_sent');

  // --- Contador y listas ---
  const count1 = await call('GET', '/users/me/friend-requests/count', ana.token);
  check('Ana tiene 1 solicitud sin leer', count1.status === 200 && count1.data.count === 1, JSON.stringify(count1.data));
  const tipoMalo = await call('GET', '/users/me/friend-requests?type=otra', ana.token);
  check('type inválido → 400', tipoMalo.status === 400);
  const recibidas = await call('GET', '/users/me/friend-requests?type=received', ana.token);
  show('GET /users/me/friend-requests?type=received (Ana)', recibidas);
  check(
    'recibidas: la de Beto, todavía marcada como no leída',
    recibidas.data.requests.length === 1 && recibidas.data.requests[0].user.username === beto.username && recibidas.data.requests[0].is_read === false
  );
  const count2 = await call('GET', '/users/me/friend-requests/count', ana.token);
  check('después de verlas, el contador queda en 0', count2.data.count === 0);
  const enviadas = await call('GET', '/users/me/friend-requests?type=sent', beto.token);
  check('enviadas de Beto: la de Ana', enviadas.data.requests.length === 1 && enviadas.data.requests[0].user.username === ana.username);
  const enviadasAna = await call('GET', '/users/me/friend-requests?type=sent', ana.token);
  check('Ana no tiene enviadas', enviadasAna.data.requests.length === 0);

  // --- Solo el receptor acepta ---
  const aceptaEmisor = await call('POST', `/users/friend-requests/${requestId}/accept`, beto.token);
  check('el emisor intenta aceptar → 403', aceptaEmisor.status === 403, aceptaEmisor.data.message);
  const aceptaAjeno = await call('POST', `/users/friend-requests/${requestId}/accept`, carla.token);
  check('alguien ajeno intenta aceptar → 404', aceptaAjeno.status === 404, aceptaAjeno.data.message);
  const borraAjeno = await call('DELETE', `/users/friend-requests/${requestId}`, carla.token);
  check('alguien ajeno intenta rechazar/cancelar → 404', borraAjeno.status === 404);

  // --- Visibilidad ANTES de ser amigos ---
  const post = await call('POST', '/posts', ana.token, { content: 'Solo para mis amigos' }); // Amigos (por defecto)
  const postId = post.data.post?.id;
  check('Ana publica un post de nivel Amigos (cuenta privada)', post.status === 201 && post.data.post.level === 'Amigos');
  const feedBetoAntes = await call('GET', '/posts?limit=30', beto.token);
  check('Beto (solicitud pendiente) NO ve el post en el feed', !postIds(feedBetoAntes).includes(postId));
  const comentarAntes = await call('GET', `/posts/${postId}/comments`, beto.token);
  check('Beto NO puede abrir sus comentarios → 404', comentarAntes.status === 404);

  // --- Aceptar ---
  const aceptada = await call('POST', `/users/friend-requests/${requestId}/accept`, ana.token);
  show('POST /users/friend-requests/:requestId/accept (Ana acepta)', aceptada);
  check('aceptar → friends', aceptada.status === 200 && aceptada.data.friendship_status === 'friends' && aceptada.data.user_id === beto.user.id);
  const otraVez = await call('POST', `/users/friend-requests/${requestId}/accept`, ana.token);
  check('aceptar una solicitud ya aceptada → 404', otraVez.status === 404);
  check('Beto ve a Ana como friends', (await status(beto, ana)) === 'friends');
  const yaAmigos = await call('POST', `/users/${ana.user.id}/friend-request`, beto.token);
  check('enviar solicitud a alguien que ya es tu amigo → 409', yaAmigos.status === 409, yaAmigos.data.message);
  const yaAmigosInversa = await call('POST', `/users/${beto.user.id}/friend-request`, ana.token);
  check('… también en el sentido inverso → 409', yaAmigosInversa.status === 409);
  check('friends_count de Ana = 1', (await profile(carla, ana)).friends_count === 1);

  const amigos = await call('GET', '/users/me/friends', ana.token);
  show('GET /users/me/friends (Ana)', amigos);
  const amigo = amigos.data.friends[0];
  check(
    'lista de amigos de Ana: Beto con id, username, role y avatar_url',
    amigos.data.friends.length === 1 && amigo.username === beto.username && ['id', 'username', 'role', 'avatar_url'].every((k) => k in amigo)
  );
  check('lista de amigos de Beto: Ana', (await call('GET', '/users/me/friends', beto.token)).data.friends[0]?.username === ana.username);

  // --- Visibilidad SIENDO amigos ---
  const feedBeto = await call('GET', '/posts?limit=30', beto.token);
  check('Beto (amigo) SÍ ve el post de Amigos de Ana en el feed', postIds(feedBeto).includes(postId));
  const feedCarla = await call('GET', '/posts?limit=30', carla.token);
  check('Carla (no amiga) NO lo ve', !postIds(feedCarla).includes(postId));
  check('Beto lo ve en el perfil de Ana', postIds(await call('GET', `/users/${ana.username}/posts`, beto.token)).includes(postId));
  check('Carla no lo ve en el perfil de Ana', postIds(await call('GET', `/users/${ana.username}/posts`, carla.token)).length === 0);
  check('posts_count: Beto cuenta 1, Carla 0', (await profile(beto, ana)).posts_count === 1 && (await profile(carla, ana)).posts_count === 0);
  const like = await call('POST', `/posts/${postId}/like`, beto.token);
  check('Beto puede dar like (vista de un solo post)', like.status === 200 && like.data.liked === true);
  const comentario = await call('POST', `/posts/${postId}/comments`, beto.token, { content: '¡Hola!' });
  check('Beto puede comentar', comentario.status === 201);
  const likeCarla = await call('POST', `/posts/${postId}/like`, carla.token);
  check('Carla no puede dar like → 404', likeCarla.status === 404);

  // --- Eliminar amigo ---
  const eliminar = await call('DELETE', `/users/${beto.user.id}/friend`, ana.token);
  show('DELETE /users/:id/friend (Ana elimina a Beto)', eliminar);
  check('eliminar amigo → none', eliminar.status === 200 && eliminar.data.friendship_status === 'none');
  const eliminarOtraVez = await call('DELETE', `/users/${beto.user.id}/friend`, ana.token);
  check('eliminar a alguien que no es tu amigo → 404', eliminarOtraVez.status === 404);
  check('Beto deja de ver el post en el feed', !postIds(await call('GET', '/posts?limit=30', beto.token)).includes(postId));
  check('… y en el perfil de Ana', (await profile(beto, ana)).posts_count === 0);
  const comentarDespues = await call('POST', `/posts/${postId}/comments`, beto.token, { content: 'otra vez' });
  check('… y ya no puede comentar → 404', comentarDespues.status === 404);
  check('friends_count de Ana vuelve a 0 y Beto ve none', (await profile(beto, ana)).friends_count === 0 && (await status(beto, ana)) === 'none');

  // --- Rechazar (Carla → Ana, Ana rechaza) ---
  const deCarla = await call('POST', `/users/${ana.user.id}/friend-request`, carla.token);
  const rechazo = await call('DELETE', `/users/friend-requests/${deCarla.data.request_id}`, ana.token);
  check('rechazar (receptor) → none', rechazo.status === 200 && rechazo.data.friendship_status === 'none' && rechazo.data.user_id === carla.user.id);
  check('Carla ve none (se borró la fila)', (await status(carla, ana)) === 'none');
  const reintento = await call('POST', `/users/${ana.user.id}/friend-request`, carla.token);
  check('después de un rechazo se puede volver a enviar', reintento.status === 200 && reintento.data.friendship_status === 'pending_sent');

  // --- Cancelar (Carla cancela la que acaba de reenviar) ---
  const cancelar = await call('DELETE', `/users/friend-requests/${reintento.data.request_id}`, carla.token);
  check('cancelar (emisor) → none', cancelar.status === 200 && cancelar.data.friendship_status === 'none');
  check('Ana ya no tiene solicitudes recibidas', (await call('GET', '/users/me/friend-requests?type=received', ana.token)).data.requests.length === 0);
  const cancelarOtraVez = await call('DELETE', `/users/friend-requests/${reintento.data.request_id}`, carla.token);
  check('cancelar una solicitud que ya no existe → 404', cancelarOtraVez.status === 404);

  // --- Aceptación automática (Beto → Carla y luego Carla → Beto) ---
  await call('POST', `/users/${carla.user.id}/friend-request`, beto.token);
  const cruzada = await call('POST', `/users/${beto.user.id}/friend-request`, carla.token);
  show('POST /users/:id/friend-request cuando ya existía la inversa', cruzada);
  check('si ya existía la solicitud inversa, se acepta automáticamente', cruzada.status === 200 && cruzada.data.friendship_status === 'friends');
  check('Beto ve a Carla como friends', (await status(beto, carla)) === 'friends');
  const unaFila = await call('GET', '/users/me/friends', carla.token);
  check('queda una sola amistad (no dos filas)', unaFila.data.friends.length === 1 && unaFila.data.friends[0].username === beto.username);

  // --- Paginación de amigos y amigos suspendidos ---
  await call('POST', `/users/${carla.user.id}/friend-request`, ana.token);
  const solicitudAna = (await call('GET', '/users/me/friend-requests?type=received', carla.token)).data.requests[0];
  await call('POST', `/users/friend-requests/${solicitudAna.id}/accept`, carla.token);
  const pag1 = await call('GET', '/users/me/friends?limit=1', carla.token);
  const pag2 = await call('GET', `/users/me/friends?limit=1&cursor=${pag1.data.nextCursor}`, carla.token);
  check(
    'amigos paginados por cursor (Ana más reciente, luego Beto)',
    pag1.data.friends[0]?.username === ana.username && pag1.data.nextCursor && pag2.data.friends[0]?.username === beto.username && pag2.data.nextCursor === null
  );
  await User.update({ is_active: false }, { where: { id: beto.user.id } });
  const sinSuspendido = await call('GET', '/users/me/friends', carla.token);
  check('un amigo suspendido no aparece en la lista ni en friends_count', sinSuspendido.data.friends.length === 1 && (await profile(ana, carla)).friends_count === 1);
}

run(main);
