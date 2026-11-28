// Prueba de extremo a extremo de /api/posts (visibilidad, likes, comentarios y permisos).
// Requisitos: el backend corriendo (npm run dev), el seed aplicado (npm run seed)
// y ADMIN_EMAIL / ADMIN_PASSWORD en el .env.
// Uso: npm run test:posts
// Crea dos alumnos temporales y al final los borra (sus posts, likes y comentarios caen en cascada).
const sharp = require('sharp');
const { LEVELS } = require('./src/libs/levels');
const { ROLES } = require('./src/libs/roles');
const { Image, Comment } = require('./src/models');
const { NOTIFICATION_TYPES } = require('./src/libs/notificationTypes');
const {
  call,
  check,
  show,
  createUser,
  loginAdmin,
  multipartForm,
  uploadsCount,
  fileExists,
  fetchImageInfo,
  run,
} = require('./test-helpers');

const ids = (feed) => feed.data.posts.map((p) => p.id);

// FormData para POST /posts. files: [{ name, type, buffer }]
const postForm = ({ content, level_id, files = [] }, field = 'images') =>
  multipartForm({ content, level_id }, files, field);

async function main() {
  const ana = await createUser('ana');
  const beto = await createUser('beto');
  const carla = await createUser('carla', ROLES.ADMINISTRATIVO);
  const admin = await loginAdmin();
  check(
    'login de 2 alumnos, 1 administrativo y el administrador',
    ana.token && beto.token && carla.token && admin.token
  );
  check(
    'las cuentas nuevas empiezan privadas (formatUser incluye is_private)',
    ana.user.profile.is_private === true,
    `is_private = ${ana.user.profile.is_private}`
  );

  // --- Niveles por rol ---
  const levelsAna = await call('GET', '/posts/levels', ana.token);
  show('GET /posts/levels (Alumno)', levelsAna);
  check(
    'Alumno: solo Amigos y Privado, por defecto Amigos',
    JSON.stringify(levelsAna.data.levels.map((l) => l.name)) === JSON.stringify([LEVELS.AMIGOS, LEVELS.PRIVADO]) &&
      levelsAna.data.default_level === LEVELS.AMIGOS
  );
  const levelsCarla = await call('GET', '/posts/levels', carla.token);
  show('GET /posts/levels (Administrativo)', levelsCarla);
  check(
    'Administrativo: los 3 niveles, por defecto Institucional',
    levelsCarla.data.levels.length === 3 && levelsCarla.data.default_level === LEVELS.INSTITUCIONAL
  );
  // Ids de todos los niveles (la lista del Administrativo los trae todos)
  const levelId = Object.fromEntries(levelsCarla.data.levels.map((l) => [l.name, l.id]));

  // --- Crear posts ---
  const general = await call('POST', '/posts', ana.token, { content: 'Hola UVAQ\nprimer post' });
  show(`POST /posts (Alumna Ana, sin nivel → ${LEVELS.AMIGOS})`, general);
  check(
    `Alumno sin nivel → ${LEVELS.AMIGOS}, no oficial, autor privado`,
    general.status === 201 &&
      general.data.post.level === LEVELS.AMIGOS &&
      general.data.post.is_official === false &&
      general.data.post.author.is_private === true
  );

  const anaInst = await call('POST', '/posts', ana.token, {
    content: 'Intento de aviso oficial',
    level_id: levelId[LEVELS.INSTITUCIONAL],
  });
  show('POST /posts (Alumna Ana intenta publicar como Institucional)', anaInst);
  check('Alumno publica como Institucional → 403', anaInst.status === 403);

  const anaEditaInst = await call('PATCH', `/posts/${general.data.post.id}`, ana.token, {
    level_id: levelId[LEVELS.INSTITUCIONAL],
  });
  check('Alumno cambia su post a Institucional al editar → 403', anaEditaInst.status === 403);

  const privado = await call('POST', '/posts', ana.token, {
    content: 'Nota privada de Ana',
    level_id: levelId[LEVELS.PRIVADO],
  });
  check('crear post privado → 201', privado.status === 201 && privado.data.post.level === LEVELS.PRIVADO);

  const inst = await call('POST', '/posts', carla.token, { content: 'Aviso oficial de Servicios Escolares' });
  show('POST /posts (Administrativa Carla, sin nivel → Institucional)', inst);
  check(
    'Administrativo sin nivel → Institucional y is_official true',
    inst.status === 201 && inst.data.post.level === LEVELS.INSTITUCIONAL && inst.data.post.is_official === true
  );

  // --- Validaciones ---
  const vacio = await call('POST', '/posts', ana.token, { content: '   ' });
  show('POST /posts con contenido vacío', vacio);
  check('contenido vacío → 400', vacio.status === 400);
  const largo = await call('POST', '/posts', ana.token, { content: 'x'.repeat(5001) });
  check('contenido de 5001 caracteres → 400', largo.status === 400, largo.data.message);
  const nivelMalo = await call('POST', '/posts', ana.token, { content: 'hola', level_id: 999 });
  check('nivel inexistente → 400', nivelMalo.status === 400, nivelMalo.data.message);
  const sinToken = await call('GET', '/posts', null);
  check('feed sin token → 401', sinToken.status === 401);

  // --- Visibilidad ---
  const privId = privado.data.post.id;
  const generalId = general.data.post.id;
  const instId = inst.data.post.id;

  const feedBeto = ids(await call('GET', '/posts?limit=30', beto.token));
  check('Institucional de un Administrativo: Beto lo ve', feedBeto.includes(instId));
  check('Amigos de una cuenta PRIVADA (Ana): Beto NO lo ve', !feedBeto.includes(generalId));
  check('Privado de Ana: Beto NO lo ve', !feedBeto.includes(privId));
  const feedAdmin = ids(await call('GET', '/posts?limit=30', admin.token));
  check(
    'el Administrador ve el Institucional, pero no Amigos (privada) ni Privado ajenos',
    feedAdmin.includes(instId) && !feedAdmin.includes(generalId) && !feedAdmin.includes(privId)
  );
  const feedAna = ids(await call('GET', '/posts?limit=30', ana.token));
  check('Ana ve sus propios posts y el Institucional', [privId, generalId, instId].every((id) => feedAna.includes(id)));
  const likeAmigosPrivada = await call('POST', `/posts/${generalId}/like`, beto.token);
  check('like a un post Amigos de cuenta privada ajena → 404', likeAmigosPrivada.status === 404);

  // Privacidad de la cuenta
  const privMala = await call('PATCH', '/users/me/privacy', ana.token, { is_private: 'no' });
  check('PATCH /users/me/privacy con valor no booleano → 400', privMala.status === 400, privMala.data.message);
  const anaPublica = await call('PATCH', '/users/me/privacy', ana.token, { is_private: false });
  show('PATCH /users/me/privacy (Ana hace pública su cuenta)', anaPublica);
  check('Ana cambia a cuenta pública → 200 con is_private false', anaPublica.status === 200 && anaPublica.data.user.profile.is_private === false);

  const feedBeto2 = await call('GET', '/posts?limit=30', beto.token);
  const generalVisto = feedBeto2.data.posts.find((p) => p.id === generalId);
  check(
    'su post de Amigos ANTERIOR ahora sí lo ve Beto (author.is_private false)',
    generalVisto && generalVisto.author.is_private === false
  );
  check('el post Privado de Ana sigue oculto', !ids(feedBeto2).includes(privId));

  const betoPublico = await call('PATCH', '/users/me/privacy', beto.token, { is_private: false });
  const amigosBeto = await call('POST', '/posts', beto.token, { content: 'Amigos de cuenta pública' });
  check(
    'Amigos de una cuenta PÚBLICA (Beto): Ana lo ve',
    betoPublico.status === 200 && ids(await call('GET', '/posts?limit=30', ana.token)).includes(amigosBeto.data.post.id)
  );
  await call('PATCH', '/users/me/privacy', beto.token, { is_private: true });
  check(
    'Beto vuelve a privada: Ana deja de ver su post de Amigos',
    !ids(await call('GET', '/posts?limit=30', ana.token)).includes(amigosBeto.data.post.id)
  );

  const likePrivado = await call('POST', `/posts/${privId}/like`, beto.token);
  show('POST /posts/:id/like de Beto sobre el post Privado de Ana', likePrivado);
  check('like a post privado ajeno → 404', likePrivado.status === 404);
  const comentarPrivado = await call('GET', `/posts/${privId}/comments`, beto.token);
  check('ver comentarios de post privado ajeno → 404', comentarPrivado.status === 404);

  // Desde aquí la cuenta de Ana es pública, así que Beto puede interactuar con su post de Amigos
  // Likes
  const pubId = generalId;
  const like1 = await call('POST', `/posts/${pubId}/like`, beto.token);
  show('POST /posts/:id/like (Beto da like)', like1);
  check('like → { liked: true, likes_count: 1 }', like1.data.liked === true && like1.data.likes_count === 1);
  await call('POST', `/posts/${pubId}/like`, ana.token);
  const feedTrasLike = await call('GET', '/posts?limit=30', beto.token);
  const pubVistoPorBeto = feedTrasLike.data.posts.find((p) => p.id === pubId);
  check('feed: likes_count 2 y liked_by_me true', pubVistoPorBeto.likes_count === 2 && pubVistoPorBeto.liked_by_me === true);
  const like2 = await call('POST', `/posts/${pubId}/like`, beto.token);
  check('segundo clic quita el like → { liked: false, likes_count: 1 }', like2.data.liked === false && like2.data.likes_count === 1);

  // Comentarios
  const c1 = await call('POST', `/posts/${pubId}/comments`, beto.token, { content: 'Buen post!' });
  show('POST /posts/:id/comments (Beto)', c1);
  check('comentar → 201 con comments_count 1', c1.status === 201 && c1.data.comments_count === 1);
  const c2 = await call('POST', `/posts/${pubId}/comments`, admin.token, { content: 'Saludos desde administración' });
  const cLargo = await call('POST', `/posts/${pubId}/comments`, beto.token, { content: 'x'.repeat(501) });
  check('comentario de 501 caracteres → 400', cLargo.status === 400, cLargo.data.message);
  let ultimo;
  for (let i = 1; i <= 3; i++) {
    ultimo = await call('POST', `/posts/${pubId}/comments`, ana.token, { content: `Comentario ${i}` });
  }
  check('el quinto comentario devuelve comments_count 5', ultimo.data.comments_count === 5);
  const cVacio = await call('POST', `/posts/${pubId}/comments`, beto.token, { content: '   ' });
  check('comentario solo con espacios → 400', cVacio.status === 400, cVacio.data.message);
  const pag1 = await call('GET', `/posts/${pubId}/comments?limit=2`, ana.token);
  show('GET /posts/:id/comments?limit=2 (página 1)', pag1);
  const pag2 = await call('GET', `/posts/${pubId}/comments?limit=2&cursor=${pag1.data.nextCursor}`, ana.token);
  check(
    'comentarios paginados del más antiguo al más nuevo',
    pag1.data.comments[0].content === 'Buen post!' && pag2.data.comments[0].id > pag1.data.comments[1].id
  );
  const feedConComentarios = await call('GET', '/posts?limit=30', ana.token);
  check('comments_count = 5 también en el feed', feedConComentarios.data.posts.find((p) => p.id === pubId).comments_count === 5);

  // Borrar comentarios
  const anaBorraDeAdmin = await call('DELETE', `/posts/comments/${c2.data.comment.id}`, ana.token);
  show('DELETE /posts/comments/:commentId (Ana, autora del post, borra el comentario del admin)', anaBorraDeAdmin);
  check(
    'el autor del POST borra un comentario ajeno → 200 con comments_count 4',
    anaBorraDeAdmin.status === 200 && anaBorraDeAdmin.data.comments_count === 4
  );
  const c3 = await call('POST', `/posts/${inst.data.post.id}/comments`, ana.token, { content: 'comentario de Ana' });
  const tercero = await call('DELETE', `/posts/comments/${c3.data.comment.id}`, admin.token, { reason_category: 'other' });
  check(
    'Administrador borra un comentario ajeno → 200 con comments_count 0',
    tercero.status === 200 && tercero.data.comments_count === 0
  );
  const c4 = await call('POST', `/posts/${inst.data.post.id}/comments`, beto.token, { content: 'comentario de Beto' });
  const anaBorraDeBeto = await call('DELETE', `/posts/comments/${c4.data.comment.id}`, ana.token);
  check('alguien que no es autor del comentario ni del post → 403', anaBorraDeBeto.status === 403);

  // --- Respuestas y menciones ---
  // En este punto: la cuenta de Ana es pública (su post pubId lo ven todos); Beto es privado y no es amigo de nadie.
  const notifs = async (user) => (await call('GET', '/notifications?limit=30', user.token)).data.notifications;
  const fromActor = (list, actor, type) => list.filter((n) => n.actor?.id === actor.user.id && n.reference_id === pubId && (!type || n.type === type));
  const addReply = (user, content, parentId, postId = pubId) =>
    call('POST', `/posts/${postId}/comments`, user.token, { content, ...(parentId && { parent_id: parentId }) });

  const raiz = await addReply(beto, `Pregunta para @${carla.username}, ¿vienes?`);
  check('un comentario raíz trae parent_id null, replies_count 0 y replies []', raiz.status === 201 && raiz.data.comment.parent_id === null && raiz.data.comment.replies_count === 0 && raiz.data.comment.replies.length === 0);
  check('mentions trae al usuario mencionado { id, username }', raiz.data.comment.mentions.length === 1 && raiz.data.comment.mentions[0].id === carla.user.id && raiz.data.comment.mentions[0].username === carla.username, JSON.stringify(raiz.data.comment.mentions));
  check('la mencionada recibe "mention"', fromActor(await notifs(carla), beto, NOTIFICATION_TYPES.MENTION).length === 1);
  check('la autora del post sigue recibiendo "comment"', fromActor(await notifs(ana), beto, NOTIFICATION_TYPES.COMMENT).length >= 1);
  const raizId = raiz.data.comment.id;

  const resp1 = await addReply(carla, `@${beto.username} claro, ahí estaré`, raizId);
  show('POST /posts/:id/comments con parent_id (Carla responde a Beto)', resp1);
  check('responder → 201 con parent_id = el raíz', resp1.status === 201 && resp1.data.comment.parent_id === raizId);
  const betoDeCarla = fromActor(await notifs(beto), carla);
  check('al respondido le llega SOLO "comment_reply" (aunque también esté mencionado)', betoDeCarla.length === 1 && betoDeCarla[0].type === NOTIFICATION_TYPES.COMMENT_REPLY, JSON.stringify(betoDeCarla.map((n) => n.type)));

  // Ana (dueña del post) responde a la RESPUESTA de Carla y menciona a Carla y a Beto
  const resp2 = await addReply(ana, `@${carla.username} perfecto, y @${beto.username} también`, resp1.data.comment.id);
  check('responder a una respuesta la deja en el mismo hilo (parent_id = raíz)', resp2.status === 201 && resp2.data.comment.parent_id === raizId);
  const carlaDeAna = fromActor(await notifs(carla), ana);
  check('el autor de la respuesta respondida recibe "comment_reply" (una sola)', carlaDeAna.length === 1 && carlaDeAna[0].type === NOTIFICATION_TYPES.COMMENT_REPLY, JSON.stringify(carlaDeAna.map((n) => n.type)));
  const betoDeAna = fromActor(await notifs(beto), ana);
  check('el otro mencionado recibe "mention" (una sola)', betoDeAna.length === 1 && betoDeAna[0].type === NOTIFICATION_TYPES.MENTION, JSON.stringify(betoDeAna.map((n) => n.type)));
  check('nadie se notifica a sí mismo (Ana no recibe avisos de su propio comentario)', fromActor(await notifs(ana), ana).length === 0);

  // Beto responde a Ana (la dueña): recibe comment_reply y NO además comment
  const anaAntes = fromActor(await notifs(ana), beto).length;
  const resp3 = await addReply(beto, `@${ana.username} gracias`, resp2.data.comment.id);
  const anaDeBeto = fromActor(await notifs(ana), beto); // de la más nueva a la más vieja
  const anaNuevas = anaDeBeto.slice(0, anaDeBeto.length - anaAntes);
  check('la dueña del post respondida recibe solo "comment_reply" (no también "comment")', anaNuevas.length === 1 && anaNuevas[0].type === NOTIFICATION_TYPES.COMMENT_REPLY, JSON.stringify(anaNuevas.map((n) => n.type)));
  check('comments_count cuenta comentarios y respuestas (4 + 4 = 8)', resp3.data.comments_count === 8, resp3.data.comments_count);

  const hilo = await call('GET', `/posts/${pubId}/comments?limit=30`, carla.token);
  const raizListado = hilo.data.comments.find((c) => c.id === raizId);
  show('GET /posts/:id/comments (raíz con sus 2 primeras respuestas)', { status: hilo.status, data: raizListado });
  check('GET comments devuelve solo comentarios raíz', hilo.data.comments.every((c) => c.parent_id === null));
  check('el raíz trae replies_count 3 y sus 2 primeras respuestas', raizListado?.replies_count === 3 && raizListado.replies.map((r) => r.id).join() === [resp1, resp2].map((r) => r.data.comment.id).join());
  check('las respuestas traen sus mentions', raizListado?.replies[1].mentions.map((m) => m.username).join() === [carla.username, beto.username].join());
  const masRespuestas = await call('GET', `/posts/comments/${raizId}/replies?cursor=${resp2.data.comment.id}`, carla.token);
  check('GET .../replies?cursor= trae el resto', masRespuestas.status === 200 && masRespuestas.data.replies.length === 1 && masRespuestas.data.replies[0].id === resp3.data.comment.id && masRespuestas.data.nextCursor === null);
  check('GET .../replies de una respuesta (no raíz) → 404', (await call('GET', `/posts/comments/${resp1.data.comment.id}/replies`, carla.token)).status === 404);

  // parent_id de OTRO post → 400
  const otroPost = await call('POST', '/posts', ana.token, { content: 'otro post' });
  check('parent_id de otro post → 400', (await addReply(beto, 'hola', raizId, otroPost.data.post.id)).status === 400);
  check('parent_id inexistente → 400', (await addReply(beto, 'hola', 999999999)).status === 400);
  check('parent_id inválido → 400', (await addReply(beto, 'hola', 'abc')).status === 400);

  // Mencionar a quien NO puede ver el post: el post de Amigos de Beto (privado, sin amigos) solo lo ve él
  const carlaAntes = (await notifs(carla)).length;
  const anaAntesPriv = (await notifs(ana)).length;
  const enPrivado = await addReply(beto, `@${carla.username} @${ana.username} miren esto`, null, amigosBeto.data.post.id);
  check('comentar mencionando a quien no ve el post → 201', enPrivado.status === 201);
  check('quien no puede ver el post no recibe la mención', (await notifs(carla)).length === carlaAntes && (await notifs(ana)).length === anaAntesPriv);
  check('GET .../replies de un comentario en un post que no ves → 404', (await call('GET', `/posts/comments/${enPrivado.data.comment.id}/replies`, carla.token)).status === 404);
  check('mention a un usuario que no existe se ignora', (await addReply(beto, '@nadie_existe_xyz hola')).data.comment.mentions.length === 0);

  // Borrar el raíz borra sus respuestas
  const borrarRaiz = await call('DELETE', `/posts/comments/${raizId}`, beto.token);
  check('borrar el raíz → comments_count baja 4 (él y sus 3 respuestas)', borrarRaiz.status === 200 && borrarRaiz.data.comments_count === 5, borrarRaiz.data.comments_count);
  check('sus respuestas ya no existen', (await call('GET', `/posts/comments/${raizId}/replies`, carla.token)).status === 404 && (await Comment.count({ where: { parent_id: raizId } })) === 0);

  // Editar
  const editado = await call('PATCH', `/posts/${pubId}`, ana.token, { content: 'Hola UVAQ (editado)' });
  show('PATCH /posts/:id (Ana edita su post)', editado);
  check('el autor edita → is_edited true', editado.status === 200 && editado.data.post.is_edited === true);
  const betoEdita = await call('PATCH', `/posts/${pubId}`, beto.token, { content: 'hackeado' });
  check('otro usuario edita → 403', betoEdita.status === 403, betoEdita.data.message);
  const adminEdita = await call('PATCH', `/posts/${pubId}`, admin.token, { content: 'admin' });
  check('Administrador tampoco edita posts ajenos → 403', adminEdita.status === 403);

  // Paginación por cursor del feed
  const p1 = await call('GET', '/posts?limit=2', ana.token);
  const p2 = await call('GET', `/posts?limit=2&cursor=${p1.data.nextCursor}`, ana.token);
  show('GET /posts?limit=2 (página 1 del feed)', { status: p1.status, data: { ids: p1.data.posts.map((p) => p.id), nextCursor: p1.data.nextCursor } });
  check(
    'feed: página 2 empieza con ids menores al cursor',
    p2.data.posts.every((p) => p.id < p1.data.nextCursor) && p1.data.posts[0].id > p1.data.posts[1].id
  );
  const limiteAlto = await call('GET', '/posts?limit=500', ana.token);
  check('limit=500 se recorta a máximo 30', limiteAlto.status === 200 && limiteAlto.data.posts.length <= 30);
  const cursorMalo = await call('GET', '/posts?cursor=abc', ana.token);
  check('cursor inválido → 400', cursorMalo.status === 400);

  // Borrar posts
  const betoBorra = await call('DELETE', `/posts/${pubId}`, beto.token);
  show('DELETE /posts/:id (Alumno Beto borra el post de Ana)', betoBorra);
  check('Alumno borra post ajeno → 403', betoBorra.status === 403);
  const adminBorra = await call('DELETE', `/posts/${pubId}`, admin.token, { reason_category: 'other' });
  show('DELETE /posts/:id (Administrador borra el post de Ana)', adminBorra);
  check('Administrador borra post ajeno → 204', adminBorra.status === 204);
  const yaNoExiste = await call('GET', `/posts/${pubId}/comments`, ana.token);
  check('el post borrado ya no existe → 404', yaNoExiste.status === 404);
  const anaBorraSuyo = await call('DELETE', `/posts/${privId}`, ana.token);
  check('el autor borra su propio post → 204', anaBorraSuyo.status === 204);


  // --- Imágenes ---
  // Foto "de celular": 2400x1200 guardada con orientación EXIF 6 (hay que girarla 90°) y datos EXIF
  const fotoCelular = await sharp({ create: { width: 2400, height: 1200, channels: 3, background: '#3366cc' } })
    .jpeg()
    .withMetadata({ orientation: 6 })
    .toBuffer();
  const pngChico = await sharp({ create: { width: 300, height: 300, channels: 4, background: '#ff000080' } })
    .png()
    .toBuffer();
  const foto = { name: 'foto.jpg', type: 'image/jpeg', buffer: fotoCelular };
  const png = { name: 'logo.png', type: 'image/png', buffer: pngChico };
  const archivosAntes = uploadsCount();

  const conImagenes = await call('POST', '/posts', ana.token, postForm({ content: 'Post con 2 fotos', files: [foto, png] }));
  show('POST /posts multipart con 2 imágenes', conImagenes);
  const imgs = conImagenes.data.post?.images || [];
  check('post con 2 imágenes → 201 con images [{ id, url }]', conImagenes.status === 201 && imgs.length === 2);
  check('se guardaron 2 archivos en uploads/', uploadsCount() === archivosAntes + 2);

  const img1 = await fetchImageInfo(imgs[0].url);
  const img2 = await fetchImageInfo(imgs[1].url);
  check('la URL pública sirve la imagen como image/webp', img1.status === 200 && img1.type === 'image/webp', img1.type);
  check(
    'foto girada según el EXIF y reducida a 1600 px en su lado más largo',
    img1.meta.format === 'webp' && img1.meta.width === 800 && img1.meta.height === 1600,
    `${img1.meta.width}x${img1.meta.height}`
  );
  check('se eliminaron los metadatos EXIF', !img1.meta.exif && !img1.meta.orientation);
  check(
    'las imágenes se devuelven en el orden de subida y no se agrandan las chicas',
    img2.meta.width === 300 && img2.meta.height === 300
  );

  const soloImagen = await call('POST', '/posts', ana.token, postForm({ files: [png] }));
  show('POST /posts solo con imagen (sin texto)', soloImagen);
  check(
    'post solo con imagen → 201 con content null',
    soloImagen.status === 201 && soloImagen.data.post.content === null && soloImagen.data.post.images.length === 1
  );
  const feedImgs = await call('GET', '/posts?limit=30', beto.token);
  const enFeed = feedImgs.data.posts.find((p) => p.id === conImagenes.data.post.id);
  check('el feed devuelve las imágenes de cada post', enFeed && enFeed.images.length === 2 && enFeed.images[0].id === imgs[0].id);

  const vacioMultipart = await call('POST', '/posts', ana.token, postForm({ content: '   ' }));
  show('POST /posts sin texto ni imágenes', vacioMultipart);
  check('post vacío (ni texto ni imágenes) → 400', vacioMultipart.status === 400);

  const cinco = await call('POST', '/posts', ana.token, postForm({ content: 'muchas', files: [png, png, png, png, png] }));
  show('POST /posts con 5 imágenes', cinco);
  check('5 imágenes → 400', cinco.status === 400);

  const texto = { name: 'notas.txt', type: 'text/plain', buffer: Buffer.from('hola, no soy imagen') };
  const noImagen = await call('POST', '/posts', ana.token, postForm({ content: 'archivo', files: [texto] }));
  show('POST /posts con un archivo .txt', noImagen);
  check('archivo que no es imagen → 400', noImagen.status === 400);

  const disfrazado = { name: 'falso.png', type: 'image/png', buffer: Buffer.from('esto no es un PNG de verdad') };
  const archivosAntesDisfrazado = uploadsCount();
  const falso = await call('POST', '/posts', ana.token, postForm({ content: 'trampa', files: [png, disfrazado] }));
  check('archivo que dice ser PNG pero no lo es → 400 (lo detecta sharp)', falso.status === 400, falso.data.message);
  check('al fallar, no quedan archivos huérfanos en uploads/', uploadsCount() === archivosAntesDisfrazado);

  // Límite de multer: 15 MB (respaldo; el frontend comprime antes de subir)
  const enorme = { name: 'enorme.jpg', type: 'image/jpeg', buffer: Buffer.alloc(15 * 1024 * 1024 + 1) };
  const grande = await call('POST', '/posts', ana.token, postForm({ content: 'pesada', files: [enorme] }));
  show('POST /posts con un archivo de más de 15 MB', grande);
  check('archivo de más de 15 MB → 400', grande.status === 400 && grande.data.message.includes('15 MB'), grande.data.message);

  // Una imagen real de más de 5 MB (ruido aleatorio en PNG, casi no se comprime) ya se acepta y sharp la reduce
  const noise = await sharp(require('crypto').randomBytes(2400 * 1000 * 3), { raw: { width: 2400, height: 1000, channels: 3 } }).png().toBuffer();
  const pesada = { name: 'pesada.png', type: 'image/png', buffer: noise };
  const mediana = await call('POST', '/posts', ana.token, postForm({ content: 'pesada pero válida', files: [pesada] }));
  check(`imagen real de ${(noise.length / 1024 / 1024).toFixed(1)} MB (más de 5 MB) → 201`, noise.length > 5 * 1024 * 1024 && mediana.status === 201, mediana.data?.message);

  const campoMalo = await call('POST', '/posts', ana.token, postForm({ content: 'campo', files: [png] }, 'foto'));
  check('imágenes en un campo con otro nombre → 400', campoMalo.status === 400, campoMalo.data.message);

  // Editar: se puede quitar el texto solo si el post tiene imágenes
  const quitarTexto = await call('PATCH', `/posts/${conImagenes.data.post.id}`, ana.token, { content: '' });
  check(
    'quitar el texto de un post con imágenes → 200 con content null',
    quitarTexto.status === 200 && quitarTexto.data.post.content === null && quitarTexto.data.post.images.length === 2
  );
  const soloTexto = await call('POST', '/posts', ana.token, { content: 'solo texto' });
  const quitarTodo = await call('PATCH', `/posts/${soloTexto.data.post.id}`, ana.token, { content: '' });
  check('quitar el texto de un post SIN imágenes → 400', quitarTodo.status === 400, quitarTodo.data.message);

  // Borrar: los archivos desaparecen de uploads/ y las filas de images
  const urls = imgs.map((img) => img.url);
  check('antes de borrar, los archivos existen', urls.every(fileExists));
  const borrarConImagenes = await call('DELETE', `/posts/${conImagenes.data.post.id}`, ana.token);
  check('borrar post con imágenes → 204', borrarConImagenes.status === 204);
  check('sus archivos desaparecieron de uploads/', urls.every((url) => !fileExists(url)));
  check('y sus filas de images también', (await Image.count({ where: { id: imgs.map((img) => img.id) } })) === 0);

  await feedFilters({ ana, carla, instId });
}

// --- Filtros del feed: ?filter=all|friends|official (se suman a la visibilidad) ---
// Desde el punto de vista de Ana: Dani es su amigo (cuenta privada) y Eli tiene cuenta pública pero NO es su amiga.
async function feedFilters({ ana, carla, instId }) {
  const dani = await createUser('dani');
  const eli = await createUser('eli');
  await call('PATCH', '/users/me/privacy', eli.token, { is_private: false });
  const solicitud = await call('POST', `/users/${dani.user.id}/friend-request`, ana.token);
  const aceptada = await call('POST', `/users/friend-requests/${solicitud.data.request_id}/accept`, dani.token);
  check('Ana y Dani ahora son amigos', aceptada.data.friendship_status === 'friends');

  const amigosDani = [];
  for (let i = 1; i <= 3; i++) {
    amigosDani.push((await call('POST', '/posts', dani.token, { content: `Dani para amigos ${i}` })).data.post.id);
  }
  const privadoDani = (await call('POST', '/posts', dani.token, { content: 'Nota privada de Dani', level_id: await levelIdOf(dani, LEVELS.PRIVADO) })).data.post.id;
  const publicoEli = (await call('POST', '/posts', eli.token, { content: 'Eli, cuenta pública' })).data.post.id;
  const propioAna = (await call('POST', '/posts', ana.token, { content: 'Ana en su propio feed' })).data.post.id;
  const inst2 = (await call('POST', '/posts', carla.token, { content: 'Segundo aviso oficial' })).data.post.id;

  const todos = ids(await call('GET', '/posts?limit=30', ana.token));
  const todosExplicito = ids(await call('GET', '/posts?limit=30&filter=all', ana.token));
  check(
    'filter=all (y sin filtro) = el feed de siempre: amigos, públicas, propios y oficiales',
    JSON.stringify(todos) === JSON.stringify(todosExplicito) &&
      [...amigosDani, publicoEli, propioAna, inst2].every((id) => todos.includes(id)) &&
      !todos.includes(privadoDani)
  );

  const amigos = await call('GET', '/posts?limit=30&filter=friends', ana.token);
  show('GET /posts?filter=friends (Ana)', amigos);
  const amigosIds = ids(amigos);
  check(
    'filter=friends: solo posts de amigos aceptados',
    amigos.status === 200 && amigos.data.posts.every((p) => p.author.id === dani.user.id) &&
      amigosDani.every((id) => amigosIds.includes(id)),
    amigosIds.join(', ')
  );
  check('filter=friends: no incluye los propios', !amigosIds.includes(propioAna));
  check('filter=friends: no incluye cuentas públicas que no son amigas', !amigosIds.includes(publicoEli));
  check('filter=friends: no incluye Institucionales de quien no es amigo', !amigosIds.includes(inst2) && !amigosIds.includes(instId));
  check('filter=friends: un post Privado de un amigo NO aparece', !amigosIds.includes(privadoDani));
  const amigosEli = await call('GET', '/posts?limit=30&filter=friends', eli.token);
  check('filter=friends sin amigos → lista vacía', amigosEli.status === 200 && amigosEli.data.posts.length === 0 && amigosEli.data.nextCursor === null);

  const oficial = await call('GET', '/posts?limit=30&filter=official', ana.token);
  show('GET /posts?filter=official (Ana)', oficial);
  const oficialIds = ids(oficial);
  check(
    'filter=official: solo Institucionales (is_official) y sin posts de grupos',
    oficial.status === 200 && oficial.data.posts.length > 0 &&
      oficial.data.posts.every((p) => p.level === LEVELS.INSTITUCIONAL && p.is_official === true && p.group === null) &&
      oficialIds.includes(inst2) && oficialIds.includes(instId)
  );
  check('filter=official: no incluye los de Amigos', ![...amigosDani, publicoEli, propioAna].some((id) => oficialIds.includes(id)));

  // Paginación por cursor dentro de cada filtro
  const pagA1 = await call('GET', '/posts?limit=2&filter=friends', ana.token);
  const pagA2 = await call('GET', `/posts?limit=2&filter=friends&cursor=${pagA1.data.nextCursor}`, ana.token);
  const recorrido = [...ids(pagA1), ...ids(pagA2)];
  check(
    'filter=friends con cursor: 2 + 1 posts, sin repetir, todos de amigos y nextCursor null al final',
    ids(pagA1).length === 2 && pagA1.data.nextCursor !== null && ids(pagA2).length === 1 && pagA2.data.nextCursor === null &&
      new Set(recorrido).size === 3 && amigosDani.every((id) => recorrido.includes(id)) &&
      ids(pagA2).every((id) => id < pagA1.data.nextCursor),
    `${ids(pagA1)} | ${ids(pagA2)}`
  );
  const pagO1 = await call('GET', '/posts?limit=1&filter=official', ana.token);
  const pagO2 = await call('GET', `/posts?limit=1&filter=official&cursor=${pagO1.data.nextCursor}`, ana.token);
  check(
    'filter=official con cursor: la segunda página sigue siendo Institucional y con id menor',
    ids(pagO1)[0] === inst2 && pagO1.data.nextCursor === inst2 && pagO2.data.posts.length === 1 &&
      pagO2.data.posts[0].is_official === true && pagO2.data.posts[0].id < inst2,
    `${ids(pagO1)} | ${ids(pagO2)}`
  );

  // Validación
  const malo = await call('GET', '/posts?filter=amigos', ana.token);
  show('GET /posts?filter=amigos (valor inválido)', malo);
  check('filter con un valor inválido → 400', malo.status === 400, malo.data.message);
  const doble = await call('GET', '/posts?filter=friends&filter=official', ana.token);
  check('filter repetido en la URL → 400', doble.status === 400, doble.data.message);
}

// Id de un nivel por su nombre (de la lista de niveles que puede usar ese usuario)
async function levelIdOf(user, name) {
  const { data } = await call('GET', '/posts/levels', user.token);
  return data.levels.find((l) => l.name === name).id;
}

run(main);
