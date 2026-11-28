// Prueba de extremo a extremo de Grupos / Equipos: API /api/groups (grupos, miembros, publicaciones y chat),
// permisos (getGroupPermissions), notificaciones de grupo, eventos de Socket.IO (group:removed, group:message:new,
// group:unread-count) y reportes de mensajes de grupo.
// Requisitos: el backend corriendo (npm run dev) y el seed aplicado (npm run seed).
// Uso: npm run test:groups
// Crea usuarios temporales y al final los borra. user_groups.created_by es RESTRICT: antes se borran sus grupos.
const { io } = require('socket.io-client');
const { UserGroup, GroupMessage, Post } = require('./src/models');
const { ROLES } = require('./src/libs/roles');
const { GROUP_EVENTS } = require('./src/libs/groups');
const { NOTIFICATION_TYPES } = require('./src/libs/notificationTypes');
const { call, check, show, createUser, loginAdmin, multipartForm, makeImage, fileExists, run } = require('./test-helpers');

const SOCKET_URL = `http://localhost:${(process.env.PORT || '3001').trim()}`;
const WAIT_MS = 2000;
const openSockets = [];
const testUserIds = [];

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

const createGroup = (user, body) => call('POST', '/groups', user.token, body);
const getGroup = (user, id) => call('GET', `/groups/${id}`, user.token);
const permissionsOf = async (user, id) => (await getGroup(user, id)).data.permissions;
const join = (user, id) => call('POST', `/groups/${id}/join`, user.token);
const notificationsOf = async (user) => (await call('GET', '/notifications', user.token)).data.notifications;
const sendMessage = (user, id, content, clientId) =>
  call('POST', `/groups/${id}/messages`, user.token, { content, client_id: clientId });
const groupPost = (user, id, fields, files) => call('POST', `/groups/${id}/posts`, user.token, multipartForm(fields, files));

async function main() {
  try {
    await tests();
  } finally {
    openSockets.forEach((socket) => socket.disconnect()); // si no, el proceso no termina
    // RESTRICT: hay que borrar los grupos antes de que run() borre a los usuarios (sus posts, mensajes y
    // miembros se borran en cascada; los archivos de imágenes los borra run())
    if (testUserIds.length) await UserGroup.destroy({ where: { created_by: testUserIds } });
  }
}

async function tests() {
  const alumno = await newUser('g_alumno');
  const alumno2 = await newUser('g_alumno2');
  const alumno3 = await newUser('g_alumno3');
  const docente = await newUser('g_docente', ROLES.DOCENTE);
  const admvo = await newUser('g_admvo', ROLES.ADMINISTRATIVO);
  const admin = await loginAdmin(); // Administrador de la plataforma (del seed)

  // --- Crear: tipo y privacidad por defecto ---
  const classByAlumno = await createGroup(alumno, { name: 'Clase de prueba', type: 'class' });
  check('Alumno crea grupo de Clase → 403', classByAlumno.status === 403, classByAlumno.data?.message);
  const work = await createGroup(alumno, { name: '  Equipo de prueba  ', description: '  Proyecto final  ' });
  show('POST /groups (Alumno, Trabajo)', work);
  check('Alumno crea grupo de Trabajo → 201', work.status === 201);
  check('Trabajo → público por defecto', work.data.group.is_private === false);
  check('nombre y descripción con trim', work.data.group.name === 'Equipo de prueba' && work.data.group.description === 'Proyecto final');
  check('el creador es admin principal', work.data.permissions.is_owner && work.data.permissions.is_admin && work.data.group.my_role === 'admin');
  const workId = work.data.group.id;

  const cls = await createGroup(docente, { name: 'Matemáticas 1A', type: 'class' });
  check('Docente crea grupo de Clase → privado por defecto', cls.status === 201 && cls.data.group.is_private === true);
  const classId = cls.data.group.id;
  const publicClass = await createGroup(docente, { name: 'Clase abierta', type: 'class', is_private: false });
  check('el creador puede elegir la privacidad', publicClass.data.group.is_private === false);
  check('nombre de 2 caracteres → 400', (await createGroup(alumno, { name: 'ab' })).status === 400);
  check('tipo inválido → 400', (await createGroup(alumno, { name: 'Grupo', type: 'otro' })).status === 400);

  // --- Unirse ---
  const joinedPublic = await join(alumno2, workId);
  check('unirse a un grupo público → activo', joinedPublic.status === 200 && joinedPublic.data.group.my_status === 'active');
  check('unirse dos veces → 409', (await join(alumno2, workId)).status === 409);

  const docenteSocket = await connect(docente);
  const requestEvent = nextEvent(docenteSocket, 'notification:new');
  const pending = await join(alumno, classId);
  check('unirse a un grupo privado → pendiente', pending.data.group.my_status === 'pending');
  const requestNotif = (await requestEvent)?.notification;
  check(
    'el admin recibe group_join_request (con el nombre del grupo)',
    requestNotif?.type === NOTIFICATION_TYPES.GROUP_JOIN_REQUEST && requestNotif.preview === 'Matemáticas 1A' && requestNotif.reference_id === classId,
    JSON.stringify(requestNotif)
  );
  check('un pendiente no ve el contenido', (await call('GET', `/groups/${classId}/posts`, alumno.token)).status === 404);
  check('las solicitudes solo las ve quien gestiona → 403', (await call('GET', `/groups/${classId}/members?status=pending`, alumno.token)).status === 403);
  const requests = await call('GET', `/groups/${classId}/members?status=pending`, docente.token);
  check('el admin ve la solicitud', requests.data.members.length === 1 && requests.data.members[0].user.id === alumno.user.id);

  const alumnoSocket = await connect(alumno);
  const acceptedEvent = nextEvent(alumnoSocket, 'notification:new');
  const approved = await call('POST', `/groups/${classId}/members/${alumno.user.id}/approve`, docente.token);
  check('aprobar → activo', approved.status === 200 && approved.data.member.status === 'active');
  check('el usuario recibe group_join_accepted', (await acceptedEvent)?.notification?.type === NOTIFICATION_TYPES.GROUP_JOIN_ACCEPTED);
  check('se quita el aviso de la solicitud al admin', !(await notificationsOf(docente)).some((n) => n.type === NOTIFICATION_TYPES.GROUP_JOIN_REQUEST));

  await join(alumno3, classId);
  const cancelled = await call('DELETE', `/groups/${classId}/join`, alumno3.token);
  check('cancelar mi solicitud', cancelled.status === 200 && cancelled.data.group.my_status === null);

  // --- Agregar directamente ---
  const added = await call('POST', `/groups/${classId}/members`, docente.token, { user_id: admvo.user.id });
  check('un admin agrega directamente → 201', added.status === 201 && added.data.member.status === 'active');
  check('se notifica con group_invite', (await notificationsOf(admvo)).some((n) => n.type === NOTIFICATION_TYPES.GROUP_INVITE && n.reference_id === classId));
  check('agregar a alguien que ya es miembro → 409', (await call('POST', `/groups/${classId}/members`, docente.token, { user_id: admvo.user.id })).status === 409);
  check('un miembro normal no agrega → 403', (await call('POST', `/groups/${classId}/members`, alumno.token, { user_id: alumno3.user.id })).status === 403);
  await call('POST', `/groups/${classId}/members`, docente.token, { user_id: alumno2.user.id });

  // --- Admins: solo el principal (o el Administrador) los nombra ---
  const promote = (actor, userId, role) => call('PATCH', `/groups/${classId}/members/${userId}/role`, actor.token, { role });
  check('el admin principal nombra admin', (await promote(docente, alumno.user.id, 'admin')).data?.member?.role === 'admin');
  check('el admin principal nombra admin al Administrativo', (await promote(docente, admvo.user.id, 'admin')).status === 200);
  check('un admin normal no nombra admins → 403', (await promote(alumno, alumno2.user.id, 'admin')).status === 403);
  check('al admin principal no se le cambia el rol → 400', (await promote(admin, docente.user.id, 'member')).status === 400);

  // --- can_create_events ---
  check('Docente admin → can_create_events true', (await permissionsOf(docente, classId)).can_create_events === true);
  check('Alumno admin → can_create_events true', (await permissionsOf(alumno, classId)).can_create_events === true);
  check('miembro normal → can_create_events false', (await permissionsOf(alumno2, classId)).can_create_events === false);
  check('Administrativo admin → can_create_events true', (await permissionsOf(admvo, classId)).can_create_events === true);
  check('Administrador (no miembro) → can_create_events true', (await permissionsOf(admin, classId)).can_create_events === true);

  // --- Editar el grupo ---
  check('un admin normal no edita el grupo → 403', (await call('PATCH', `/groups/${classId}`, alumno.token, { name: 'Otro' })).status === 403);
  check('el tipo no se puede cambiar → 400', (await call('PATCH', `/groups/${classId}`, docente.token, { type: 'work' })).status === 400);
  const edited = await call('PATCH', `/groups/${classId}`, docente.token, { description: 'Grupo 1A' });
  check('el admin principal edita', edited.status === 200 && edited.data.group.description === 'Grupo 1A');
  check('el Administrador edita cualquier grupo', (await call('PATCH', `/groups/${workId}`, admin.token, { description: 'Moderado' })).status === 200);

  // --- Publicaciones del grupo ---
  const image = await makeImage();
  const post = await groupPost(alumno, workId, { content: 'Post del equipo', level_id: 1 }, [image]);
  show('POST /groups/:id/posts', post);
  check('un miembro publica → 201', post.status === 201);
  check('el post de grupo trae group y no es oficial', post.data.post.group?.id === workId && post.data.post.is_official === false);
  check('el nivel se ignora (se guarda Amigos)', post.data.post.level === 'Amigos');
  const postId = post.data.post.id;
  const imageUrl = post.data.post.images[0].url;

  check('un no miembro no ve las publicaciones → 404', (await call('GET', `/groups/${workId}/posts`, alumno3.token)).status === 404);
  check('un no miembro no ve el post por /posts/:id → 404', (await call('GET', `/posts/${postId}`, alumno3.token)).status === 404);
  check('un no miembro no publica → 403', (await groupPost(alumno3, workId, { content: 'hola' })).status === 403);
  const adminPosts = await call('GET', `/groups/${workId}/posts`, admin.token);
  check('el Administrador ve las publicaciones de un grupo ajeno', adminPosts.status === 200 && adminPosts.data.posts.some((p) => p.id === postId));
  check('el Administrador no publica en un grupo ajeno → 403', (await groupPost(admin, workId, { content: 'hola' })).status === 403);
  // Solo los admins del grupo publican (en los dos tipos); los miembros normales dan like, comentan y chatean
  check('miembro normal → can_post false', (await permissionsOf(alumno2, workId)).can_post === false);
  check('admin (no principal) → can_post true', (await permissionsOf(alumno, classId)).can_post === true);
  const memberPost = await groupPost(alumno2, workId, { content: 'hola' });
  check('un miembro normal no publica en un grupo de Trabajo → 403', memberPost.status === 403, memberPost.data?.message);
  check('un miembro normal no publica en un grupo de Clase → 403', (await groupPost(alumno2, classId, { content: 'hola' })).status === 403);
  check('un admin (no principal) publica en el grupo → 201', (await groupPost(admvo, classId, { content: 'Aviso del admin' })).status === 201);
  const adminView = await call('GET', `/posts/${postId}`, admin.token)
  check('can_interact: false para el Administrador no miembro (en /posts/:id)', adminView.data?.post?.can_interact === false)
  check('can_interact: true para un miembro', (await call('GET', `/posts/${postId}`, alumno2.token)).data?.post?.can_interact === true)
  check('can_interact: true en el feed general', (await call('GET', '/posts?limit=5', alumno.token)).data.posts.every((p) => p.can_interact === true))
  check('el Administrador no da like en un grupo ajeno → 403', (await call('POST', `/posts/${postId}/like`, admin.token)).status === 403);
  check('el Administrador no comenta en un grupo ajeno → 403', (await call('POST', `/posts/${postId}/comments`, admin.token, { content: 'x' })).status === 403);
  check('un miembro da like', (await call('POST', `/posts/${postId}/like`, alumno2.token)).data?.liked === true);
  check('un miembro comenta', (await call('POST', `/posts/${postId}/comments`, alumno2.token, { content: 'Bien' })).status === 201);

  const feed = await call('GET', '/posts?limit=30', alumno.token);
  check('los posts del grupo no aparecen en el feed general', !feed.data.posts.some((p) => p.id === postId));
  const profile = await call('GET', `/users/${alumno.username}/posts`, alumno.token);
  check('ni en el perfil del autor', !profile.data.posts.some((p) => p.id === postId));

  // Borrar posts del grupo: autor, admins del grupo o Administrador; no un miembro normal
  const classPost = await groupPost(docente, classId, { content: 'Post en la clase' });
  const otherPost = await groupPost(admvo, classId, { content: 'Otro post' });
  check('un miembro normal no borra posts ajenos → 403', (await call('DELETE', `/posts/${otherPost.data.post.id}`, alumno2.token)).status === 403);
  check('un admin del grupo borra un post ajeno → 204', (await call('DELETE', `/posts/${classPost.data.post.id}`, alumno.token, { reason_category: 'other' })).status === 204);
  check('el autor edita su post de grupo', (await call('PATCH', `/posts/${otherPost.data.post.id}`, admvo.token, { content: 'Editado' })).data?.post?.content === 'Editado');

  // --- Chat del grupo ---
  const alumno2Socket = await connect(alumno2);
  const messageEvent = nextEvent(alumnoSocket, GROUP_EVENTS.MESSAGE_NEW);
  const unreadEvent = nextEvent(alumnoSocket, GROUP_EVENTS.UNREAD_COUNT);
  const sent = await sendMessage(alumno2, workId, '  Hola equipo  ', 'tmp-1');
  check('un miembro envía un mensaje → 201', sent.status === 201 && sent.data.message.content === 'Hola equipo' && sent.data.client_id === 'tmp-1');
  check('el mensaje trae el remitente con username y avatar_url', sent.data.message.sender?.username === alumno2.username && 'avatar_url' in sent.data.message.sender);
  const received = await messageEvent;
  check('los miembros reciben group:message:new con el client_id', received?.message?.id === sent.data.message.id && received.client_id === 'tmp-1' && received.group_id === workId);
  check('y su contador group:unread-count', (await unreadEvent)?.unread_count === 1);
  const mine = await call('GET', '/groups?scope=mine', alumno.token);
  check('unread_count en "Mis grupos"', mine.data.groups.find((g) => g.id === workId)?.unread_count === 1);
  check('GET /groups/unread-count', (await call('GET', '/groups/unread-count', alumno.token)).data.unread_count === 1);
  const read = await call('PATCH', `/groups/${workId}/read`, alumno.token);
  check('marcar como leído → 0', read.data.unread_count === 0);
  check('mensaje vacío → 400', (await sendMessage(alumno2, workId, '   ')).status === 400);
  const history = await call('GET', `/groups/${workId}/messages`, alumno.token);
  check('historial del chat', history.status === 200 && history.data.messages[0].id === sent.data.message.id);
  check('los mensajes no crean notificaciones', !(await notificationsOf(alumno)).some((n) => n.reference_id === sent.data.message.id && n.type === 'message'));
  check('un no miembro no ve el chat → 404', (await call('GET', `/groups/${workId}/messages`, alumno3.token)).status === 404);
  check('el Administrador no ve el chat de un grupo ajeno → 404', (await call('GET', `/groups/${workId}/messages`, admin.token)).status === 404);
  check('el Administrador no escribe en un grupo ajeno → 404', (await sendMessage(admin, workId, 'hola')).status === 404);

  // --- Reportes de mensajes y posts de grupo ---
  const report = (user, body) => call('POST', '/reports', user.token, { category: 'spam', ...body });
  check('un miembro reporta un mensaje del grupo → 201', (await report(alumno, { target_type: 'group_message', target_id: sent.data.message.id })).status === 201);
  check('un no miembro no puede reportarlo → 404', (await report(alumno3, { target_type: 'group_message', target_id: sent.data.message.id })).status === 404);
  check('un no miembro no reporta un post del grupo → 404', (await report(alumno3, { target_type: 'post', target_id: postId })).status === 404);
  check('un miembro reporta un post del grupo → 201', (await report(alumno2, { target_type: 'post', target_id: postId })).status === 201);
  const adminList = await call('GET', '/admin/reports?type=group_message', admin.token);
  const groupReport = adminList.data.reports?.find((r) => r.target_id === sent.data.message.id);
  check('el Administrador ve solo el mensaje reportado (sin enlace)', groupReport?.target_snapshot === 'Hola equipo' && groupReport.target_link === null, JSON.stringify(groupReport));
  const deletedEvent = nextEvent(alumno2Socket, GROUP_EVENTS.MESSAGE_DELETED);
  const resolved = await call('PATCH', `/admin/reports/${groupReport.id}`, admin.token, { action: 'delete_content', reason_category: 'other' });
  check('delete_content borra el mensaje de grupo', resolved.status === 200 && (await GroupMessage.findByPk(sent.data.message.id)) === null);
  check('y emite group:message:deleted', (await deletedEvent)?.message_id === sent.data.message.id);

  // --- Expulsar y salir ---
  const remove = (actor, groupId, userId) => call('DELETE', `/groups/${groupId}/members/${userId}`, actor.token);
  check('un admin normal expulsa a un miembro → 204', (await remove(alumno, classId, alumno2.user.id)).status === 204);
  check('un admin normal no expulsa a otro admin → 403', (await remove(alumno, classId, admvo.user.id)).status === 403);
  check('el admin principal expulsa a un admin → 204', (await remove(docente, classId, admvo.user.id)).status === 204);
  check('nadie expulsa al admin principal (ni el Administrador) → 403', (await remove(admin, classId, docente.user.id)).status === 403);
  check('el admin principal no puede salir → 400', (await call('POST', `/groups/${classId}/leave`, docente.token)).status === 400);
  const left = await call('POST', `/groups/${classId}/leave`, alumno.token);
  check('un miembro sale del grupo', left.status === 200 && left.data.group.my_status === null);

  // Al expulsar a alguien recibe group:removed y deja de recibir los mensajes del grupo
  const removedEvent = nextEvent(alumno2Socket, GROUP_EVENTS.REMOVED);
  await remove(alumno, workId, alumno2.user.id);
  const removed = await removedEvent;
  check('el expulsado recibe group:removed', removed?.group_id === workId && removed.reason === 'removed', JSON.stringify(removed));
  const notReceived = nextEvent(alumno2Socket, GROUP_EVENTS.MESSAGE_NEW, 800);
  await sendMessage(alumno, workId, 'Ya no lo ves');
  check('y deja de recibir group:message:new', (await notReceived) === null);

  // --- Privado → público aprueba las solicitudes pendientes ---
  await join(alumno3, classId);
  const toPublic = await call('PATCH', `/groups/${classId}`, docente.token, { is_private: false });
  check('privado → público', toPublic.data.group.is_private === false);
  check('la solicitud pendiente se aprueba sola', (await getGroup(alumno3, classId)).data.group.my_status === 'active');

  // --- Listas ---
  const discover = await call('GET', '/groups?scope=discover&type=class', alumno.token);
  check('"Descubrir" incluye grupos privados y filtra por tipo', discover.data.groups.every((g) => g.type === 'class') && discover.data.groups.some((g) => g.id === classId));
  const search = await call('GET', `/groups?scope=discover&q=${encodeURIComponent('Matemáticas')}`, alumno.token);
  check('búsqueda por nombre', search.data.groups.some((g) => g.id === classId));

  // --- Borrar el grupo ---
  await join(alumno3, workId);
  check('un miembro normal no borra el grupo → 403', (await call('DELETE', `/groups/${workId}`, alumno3.token)).status === 403);
  check('el archivo de la imagen existe antes de borrar', fileExists(imageUrl));
  const deletedGroupEvent = nextEvent(alumnoSocket, GROUP_EVENTS.REMOVED);
  const deletedGroup = await call('DELETE', `/groups/${workId}`, alumno.token);
  check('el admin principal borra el grupo → 204', deletedGroup.status === 204);
  check('los miembros reciben group:removed (deleted)', (await deletedGroupEvent)?.reason === 'deleted');
  check('se borraron sus posts', (await Post.count({ where: { group_id: workId } })) === 0);
  check('se borraron sus mensajes', (await GroupMessage.count({ where: { group_id: workId } })) === 0);
  check('el grupo ya no existe → 404', (await getGroup(alumno, workId)).status === 404);
  check('se borró el archivo de la imagen', !fileExists(imageUrl));

}

run(main);
