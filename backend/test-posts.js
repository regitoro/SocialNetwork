// Prueba de extremo a extremo de /api/posts (visibilidad, likes, comentarios y permisos).
// Requisitos: el backend corriendo (npm run dev), el seed aplicado (npm run seed)
// y ADMIN_EMAIL / ADMIN_PASSWORD en el .env.
// Uso: npm run test:posts
// Crea dos alumnos temporales y al final los borra (sus posts, likes y comentarios caen en cascada).
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });
const { LEVELS } = require('./src/libs/levels');
const { ROLES } = require('./src/libs/roles');
const sequelize = require('./src/libs/sequelize');
const { User, Role, Image } = require('./src/models');
const storage = require('./src/libs/storage');

// Ids de los usuarios de prueba (se borran al final aunque la prueba falle)
const createdUsers = [];

const API = `http://localhost:${(process.env.PORT || '3001').trim()}/api`;
const suffix = Date.now().toString(36);
let passed = 0;
let failed = 0;

async function call(method, url, token, body) {
  const res = await fetch(API + url, {
    method,
    headers: {
      ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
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

// Registra un usuario (siempre nace Alumno). Si se pide otro rol, se cambia directo en la BD.
async function createUser(name, role) {
  const email = `${name}_${suffix}@prueba.test`;
  const password = 'password123';
  const reg = await call('POST', '/auth/register', null, { username: `${name}_${suffix}`, email, password });
  if (role) {
    const roleRow = await Role.findOne({ where: { name: role } });
    await User.update({ role_id: roleRow.id }, { where: { id: reg.data.user.id } });
  }
  const { data } = await call('POST', '/auth/login', null, { email, password });
  return { token: data.token, user: data.user };
}

const ids = (feed) => feed.data.posts.map((p) => p.id);

// FormData para POST /posts. files: [{ name, type, buffer }]
function postForm({ content, level_id, files = [] }, field = 'images') {
  const form = new FormData();
  if (content !== undefined) form.append('content', content);
  if (level_id !== undefined) form.append('level_id', String(level_id));
  files.forEach((file) => form.append(field, new Blob([file.buffer], { type: file.type }), file.name));
  return form;
}

// Archivos que hay ahora en uploads/
const uploadsCount = () =>
  fs.existsSync(storage.UPLOADS_DIR) ? fs.readdirSync(storage.UPLOADS_DIR).length : 0;
const fileExists = (url) => fs.existsSync(path.join(storage.UPLOADS_DIR, path.basename(url)));

// Descarga una imagen publicada y devuelve sus metadatos (formato, tamaño, EXIF)
async function fetchImageInfo(url) {
  const res = await fetch(url);
  const buffer = Buffer.from(await res.arrayBuffer());
  return { status: res.status, type: res.headers.get('content-type'), meta: await sharp(buffer).metadata() };
}

async function main() {
  const ana = await createUser('ana');
  const beto = await createUser('beto');
  const carla = await createUser('carla', ROLES.ADMINISTRATIVO);
  createdUsers.push(ana.user.id, beto.user.id, carla.user.id);
  const adminLogin = await call('POST', '/auth/login', null, {
    email: process.env.ADMIN_EMAIL.trim(),
    password: process.env.ADMIN_PASSWORD.trim(),
  });
  const admin = { token: adminLogin.data.token, user: adminLogin.data.user };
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

  const enorme = { name: 'enorme.jpg', type: 'image/jpeg', buffer: Buffer.alloc(5 * 1024 * 1024 + 1) };
  const grande = await call('POST', '/posts', ana.token, postForm({ content: 'pesada', files: [enorme] }));
  show('POST /posts con un archivo de más de 5 MB', grande);
  check('archivo de más de 5 MB → 400', grande.status === 400);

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

  console.log(`\nResultado: ${passed} OK, ${failed} fallas`);

  process.exitCode = failed ? 1 : 0;
}

// Limpieza: se borran los usuarios de prueba (sus posts, likes y comentarios caen en cascada)
async function cleanup() {
  if (createdUsers.length) {
    const images = await Image.findAll({ where: { user_id: createdUsers }, attributes: ['image_path'] });
    await Promise.all(images.map((image) => storage.deleteImage(image.image_path)));
    const deleted = await User.destroy({ where: { id: createdUsers } });
    console.log(`Limpieza: ${deleted} usuarios de prueba borrados`);
  }
  await sequelize.close();
}

main()
  .catch((error) => {
    console.error('Error en la prueba:', error);
    process.exitCode = 1;
  })
  .finally(cleanup);
