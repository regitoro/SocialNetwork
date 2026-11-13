// Prueba de extremo a extremo de /api/posts (visibilidad, likes, comentarios y permisos).
// Requisitos: el backend corriendo (npm run dev), el seed aplicado (npm run seed)
// y ADMIN_EMAIL / ADMIN_PASSWORD en el .env.
// Uso: npm run test:posts
// Crea dos alumnos temporales y al final los borra (sus posts, likes y comentarios caen en cascada).
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });
const { LEVELS } = require('./src/libs/levels');

const API = `http://localhost:${(process.env.PORT || '3001').trim()}/api`;
const suffix = Date.now().toString(36);
let passed = 0;
let failed = 0;

async function call(method, url, token, body) {
  const res = await fetch(API + url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
}

function check(label, condition, detail) {
  if (condition) passed++;
  else failed++;
  console.log(`${condition ? 'OK  ' : 'FALLA'} ${label}${detail ? `  → ${detail}` : ''}`);
}

function show(title, response) {
  console.log(`\n--- ${title} (HTTP ${response.status})`);
  console.log(JSON.stringify(response.data, null, 2));
}

async function createStudent(name) {
  const email = `${name}_${suffix}@prueba.test`;
  const password = 'password123';
  await call('POST', '/auth/register', null, { username: `${name}_${suffix}`, email, password });
  const { data } = await call('POST', '/auth/login', null, { email, password });
  return { token: data.token, user: data.user };
}

async function main() {
  const ana = await createStudent('ana');
  const beto = await createStudent('beto');
  const adminLogin = await call('POST', '/auth/login', null, {
    email: process.env.ADMIN_EMAIL.trim(),
    password: process.env.ADMIN_PASSWORD.trim(),
  });
  const admin = { token: adminLogin.data.token, user: adminLogin.data.user };
  check('login de alumnos y administrador', ana.token && beto.token && admin.token);

  // Niveles
  const levels = await call('GET', '/posts/levels', ana.token);
  show('GET /posts/levels', levels);
  const levelNames = levels.data.levels.map((l) => l.name);
  check(
    'solo existen los 3 niveles, en orden',
    JSON.stringify(levelNames) === JSON.stringify([LEVELS.INSTITUCIONAL, LEVELS.AMIGOS, LEVELS.PRIVADO]),
    levelNames.join(', ')
  );
  const levelId = Object.fromEntries(levels.data.levels.map((l) => [l.name, l.id]));

  // Crear posts
  const general = await call('POST', '/posts', ana.token, { content: 'Hola UVAQ\nprimer post' });
  show(`POST /posts (Ana, sin nivel → ${LEVELS.INSTITUCIONAL})`, general);
  check(
    `post sin nivel queda como ${LEVELS.INSTITUCIONAL} → 201`,
    general.status === 201 && general.data.post.level === LEVELS.INSTITUCIONAL
  );

  const privado = await call('POST', '/posts', ana.token, {
    content: 'Nota privada de Ana',
    level_id: levelId[LEVELS.PRIVADO],
  });
  check('crear post privado → 201', privado.status === 201 && privado.data.post.level === LEVELS.PRIVADO);

  const amigos = await call('POST', '/posts', ana.token, { content: 'Solo amigos', level_id: levelId[LEVELS.AMIGOS] });
  const inst = await call('POST', '/posts', beto.token, {
    content: 'Aviso institucional',
    level_id: levelId[LEVELS.INSTITUCIONAL],
  });
  check(
    'crear posts Amigos e Institucional (explícito)',
    amigos.status === 201 && amigos.data.post.level === LEVELS.AMIGOS && inst.status === 201
  );

  // Validaciones
  const vacio = await call('POST', '/posts', ana.token, { content: '   ' });
  show('POST /posts con contenido vacío', vacio);
  check('contenido vacío → 400', vacio.status === 400);
  const largo = await call('POST', '/posts', ana.token, { content: 'x'.repeat(5001) });
  check('contenido de 5001 caracteres → 400', largo.status === 400, largo.data.message);
  const nivelMalo = await call('POST', '/posts', ana.token, { content: 'hola', level_id: 999 });
  check('nivel inexistente → 400', nivelMalo.status === 400, nivelMalo.data.message);
  const sinToken = await call('GET', '/posts', null);
  check('feed sin token → 401', sinToken.status === 401);

  // Visibilidad
  const privId = privado.data.post.id;
  const amigosId = amigos.data.post.id;
  const feedBeto = await call('GET', '/posts?limit=30', beto.token);
  const idsBeto = feedBeto.data.posts.map((p) => p.id);
  check('Beto NO ve el post Privado de Ana en su feed', !idsBeto.includes(privId));
  check('Beto NO ve el post Amigos de Ana en su feed', !idsBeto.includes(amigosId));
  check(
    'Beto SÍ ve el institucional de Ana y el suyo',
    idsBeto.includes(general.data.post.id) && idsBeto.includes(inst.data.post.id)
  );
  const feedAdmin = await call('GET', '/posts?limit=30', admin.token);
  const idsAdmin = feedAdmin.data.posts.map((p) => p.id);
  check(
    'el Administrador tampoco ve Privado ni Amigos ajenos en el feed',
    !idsAdmin.includes(privId) && !idsAdmin.includes(amigosId) && idsAdmin.includes(general.data.post.id)
  );
  const feedAna = await call('GET', '/posts?limit=30', ana.token);
  check('Ana SÍ ve su propio post Privado', feedAna.data.posts.some((p) => p.id === privId));

  const likePrivado = await call('POST', `/posts/${privId}/like`, beto.token);
  show('POST /posts/:id/like de Beto sobre el post Privado de Ana', likePrivado);
  check('like a post privado ajeno → 404', likePrivado.status === 404);
  const comentarPrivado = await call('GET', `/posts/${privId}/comments`, beto.token);
  check('ver comentarios de post privado ajeno → 404', comentarPrivado.status === 404);

  // Likes
  const pubId = general.data.post.id;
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
  const tercero = await call('DELETE', `/posts/comments/${c3.data.comment.id}`, admin.token);
  check(
    'Administrador borra un comentario ajeno → 200 con comments_count 0',
    tercero.status === 200 && tercero.data.comments_count === 0
  );
  const c4 = await call('POST', `/posts/${inst.data.post.id}/comments`, beto.token, { content: 'comentario de Beto' });
  const anaBorraDeBeto = await call('DELETE', `/posts/comments/${c4.data.comment.id}`, ana.token);
  check('alguien que no es autor del comentario ni del post → 403', anaBorraDeBeto.status === 403);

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
  const adminBorra = await call('DELETE', `/posts/${pubId}`, admin.token);
  show('DELETE /posts/:id (Administrador borra el post de Ana)', adminBorra);
  check('Administrador borra post ajeno → 204', adminBorra.status === 204);
  const yaNoExiste = await call('GET', `/posts/${pubId}/comments`, ana.token);
  check('el post borrado ya no existe → 404', yaNoExiste.status === 404);
  const anaBorraSuyo = await call('DELETE', `/posts/${privId}`, ana.token);
  check('el autor borra su propio post → 204', anaBorraSuyo.status === 204);

  console.log(`\nResultado: ${passed} OK, ${failed} fallas`);

  // Limpieza: se borran los alumnos de prueba (sus posts, likes y comentarios caen en cascada)
  const sequelize = require('./src/libs/sequelize');
  const { User } = require('./src/models');
  const deleted = await User.destroy({ where: { id: [ana.user.id, beto.user.id] } });
  console.log(`Limpieza: ${deleted} usuarios de prueba borrados`);
  await sequelize.close();
  process.exitCode = failed ? 1 : 0;
}

main().catch((error) => {
  console.error('Error en la prueba:', error);
  process.exitCode = 1;
});
