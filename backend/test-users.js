// Prueba de extremo a extremo de /api/users (búsqueda, perfil público, posts del perfil, editar perfil y avatar).
// Requisitos: el backend corriendo (npm run dev) y el seed aplicado (npm run seed).
// Uso: npm run test:users
// Crea usuarios temporales y al final los borra junto con sus archivos.
const { ROLES } = require('./src/libs/roles');
const { User, Image } = require('./src/models');
const {
  suffix,
  call,
  check,
  show,
  createUser,
  loginAdmin,
  multipartForm,
  makeImage,
  fileExists,
  fetchImageInfo,
  run,
} = require('./test-helpers');

const ids = (res) => res.data.posts.map((p) => p.id);
const avatarForm = (files) => multipartForm({}, files, 'avatar');

async function main() {
  const ana = await createUser('ana');
  const beto = await createUser('beto');
  const carla = await createUser('carla', ROLES.ADMINISTRATIVO);
  const abeto = await createUser('abeto'); // para probar que los que EMPIEZAN con el texto salen primero
  const dani = await createUser('dani'); // se suspenderá
  for (let i = 1; i <= 7; i++) await createUser(`lote${i}`); // para probar el máximo de 10 resultados
  await User.update({ is_active: false }, { where: { id: dani.user.id } });

  // --- Correos que darían un username reservado o muy corto ---
  const reservado = await call('POST', '/auth/register', null, { full_name: 'Prueba Search', email: 'search@uvaq.edu.mx', password: 'password123' });
  check('search@... → 400 (el username "search" chocaría con la ruta)', reservado.status === 400, reservado.data.message);
  const corto = await call('POST', '/auth/register', null, { full_name: 'Prueba Corto', email: 'ab@uvaq.edu.mx', password: 'password123' });
  check('un correo con menos de 3 caracteres antes de la @ → 400', corto.status === 400, corto.data.message);

  // --- Búsqueda por nombre completo sin acentos, por correo y por usuario ---
  const gomez = await createUser('gomez_busca');
  await User.update({ full_name: `Ramón Gómez Ñúñez ${suffix.replace(/[^a-z]/g, '')}` }, { where: { id: gomez.user.id } });
  const byAccent = await call('GET', `/users/search?q=${encodeURIComponent('ramon gomez')}`, ana.token);
  check('buscar "ramon gomez" encuentra "Ramón Gómez" (sin acentos ni mayúsculas)', byAccent.data.users.some((u) => u.id === gomez.user.id), byAccent.data?.message);
  check('cada resultado trae full_name', byAccent.data.users.find((u) => u.id === gomez.user.id)?.full_name?.startsWith('Ramón Gómez'));
  const byEnye = await call('GET', `/users/search?q=${encodeURIComponent('NUNEZ')}`, ana.token);
  check('buscar "NUNEZ" encuentra "Ñúñez"', byEnye.data.users.some((u) => u.id === gomez.user.id));
  const byEmail = await call('GET', `/users/search?q=${encodeURIComponent(`${gomez.username}@uvaq`)}`, ana.token);
  check('busca también por correo', byEmail.data.users.some((u) => u.id === gomez.user.id));
  const byUsername = await call('GET', `/users/search?q=${encodeURIComponent(gomez.username)}`, ana.token);
  check('busca también por usuario', byUsername.data.users[0]?.id === gomez.user.id);
  const panelSearch = await call('GET', `/admin/users?q=${encodeURIComponent('ramon gomez')}`, (await loginAdmin()).token);
  check('la búsqueda del panel tampoco distingue acentos', panelSearch.data.users.some((u) => u.id === gomez.user.id && u.full_name.startsWith('Ramón')));

  // --- Búsqueda ---
  const corta = await call('GET', '/users/search?q=a', ana.token);
  check('búsqueda de 1 carácter → 400', corta.status === 400, corta.data.message);
  const sinQ = await call('GET', '/users/search', ana.token);
  check('búsqueda sin q → 400', sinQ.status === 400);

  const todos = await call('GET', `/users/search?q=${suffix}`, ana.token);
  show(`GET /users/search?q=${suffix} (12 usuarios de prueba coinciden)`, {
    status: todos.status,
    data: { cantidad: todos.data.users.length, primero: todos.data.users[0] },
  });
  check('devuelve máximo 10 resultados', todos.status === 200 && todos.data.users.length === 10);
  const keys = Object.keys(todos.data.users[0]).sort().join(',');
  check('cada resultado trae solo id, username, full_name, role y avatar_url (sin email)', keys === 'avatar_url,full_name,id,role,username', keys);

  const mayus = await call('GET', `/users/search?q=${encodeURIComponent(`ANA_${suffix.toUpperCase()}`)}`, beto.token);
  check('no distingue mayúsculas', mayus.data.users.some((u) => u.username === ana.username));

  const orden = await call('GET', `/users/search?q=${encodeURIComponent(`beto_${suffix}`)}`, ana.token);
  check(
    'los que EMPIEZAN con el texto van primero ("beto_" antes que "abeto_")',
    orden.data.users[0]?.username === beto.username && orden.data.users[1]?.username === abeto.username,
    orden.data.users.map((u) => u.username).join(', ')
  );

  const comodines = await call('GET', `/users/search?q=${encodeURIComponent('__')}`, ana.token);
  check('"_" y "%" se buscan literalmente (no como comodines)', comodines.data.users.length === 0, `${comodines.data.users.length} resultados`);

  const suspendido = await call('GET', `/users/search?q=${encodeURIComponent(dani.username)}`, ana.token);
  check('un usuario suspendido no aparece en la búsqueda', suspendido.data.users.length === 0);

  // --- Perfil público ---
  const noExiste = await call('GET', '/users/no_existe_nadie_asi', ana.token);
  check('perfil inexistente → 404', noExiste.status === 404);
  const perfilSuspendido = await call('GET', `/users/${dani.username}`, ana.token);
  check('perfil de un usuario suspendido → 404', perfilSuspendido.status === 404);
  const postsSuspendido = await call('GET', `/users/${dani.username}/posts`, ana.token);
  check('posts de un usuario suspendido → 404', postsSuspendido.status === 404);

  // Ana (Alumna, cuenta privada): 2 posts de Amigos (su nivel por defecto) y 1 Privado
  const levels = await call('GET', '/posts/levels', ana.token);
  const privadoId = levels.data.levels.find((l) => l.name === 'Privado').id;
  await call('POST', '/posts', ana.token, { content: 'Amigos 1' });
  await call('POST', '/posts', ana.token, { content: 'Amigos 2' });
  await call('POST', '/posts', ana.token, { content: 'Solo para mí', level_id: privadoId });
  await call('POST', '/posts', carla.token, { content: 'Aviso oficial' });

  const anaVistaPorBeto = await call('GET', `/users/${ana.username}`, beto.token);
  show('GET /users/:username (Beto ve el perfil de Ana, cuenta privada)', anaVistaPorBeto);
  const pb = anaVistaPorBeto.data.user;
  check(
    'perfil ajeno: username, full_name, email, role, avatar_url, bio, is_private, created_at y posts_count',
    ['username', 'full_name', 'email', 'role', 'avatar_url', 'bio', 'is_private', 'created_at', 'posts_count'].every((k) => k in pb)
  );
  check('perfil ajeno: el correo es el de Ana y NO incluye birthdate', pb.email === `${ana.username}@uvaq.edu.mx` && !('birthdate' in pb));
  check('cuenta privada: Beto cuenta 0 posts visibles de Ana', pb.posts_count === 0 && pb.is_private === true);

  const anaPropio = await call('GET', `/users/${ana.username}`, ana.token);
  check('mi perfil: cuento mis 3 posts e incluye birthdate', anaPropio.data.user.posts_count === 3 && 'birthdate' in anaPropio.data.user && anaPropio.data.user.is_me === true);

  check('posts de Ana vistos por Beto (cuenta privada) → ninguno', ids(await call('GET', `/users/${ana.username}/posts`, beto.token)).length === 0);
  check('posts de Ana vistos por ella misma → 3', ids(await call('GET', `/users/${ana.username}/posts`, ana.token)).length === 3);

  await call('PATCH', '/users/me/privacy', ana.token, { is_private: false });
  const trasPublica = await call('GET', `/users/${ana.username}`, beto.token);
  const postsTrasPublica = await call('GET', `/users/${ana.username}/posts`, beto.token);
  check(
    'Ana pública: Beto cuenta y ve 2 (los de Amigos, no el Privado)',
    trasPublica.data.user.posts_count === 2 && postsTrasPublica.data.posts.length === 2 &&
      postsTrasPublica.data.posts.every((p) => p.level === 'Amigos')
  );
  check(
    'los posts del perfil son solo de ese autor',
    postsTrasPublica.data.posts.every((p) => p.author.username === ana.username)
  );

  const carlaPosts = await call('GET', `/users/${carla.username}/posts`, beto.token);
  check(
    'posts de Carla (Administrativa): su Institucional con is_official',
    carlaPosts.data.posts.length === 1 && carlaPosts.data.posts[0].is_official === true
  );

  const pag1 = await call('GET', `/users/${ana.username}/posts?limit=2`, ana.token);
  const pag2 = await call('GET', `/users/${ana.username}/posts?limit=2&cursor=${pag1.data.nextCursor}`, ana.token);
  check(
    'posts del perfil paginados por cursor',
    pag1.data.posts.length === 2 && pag1.data.nextCursor && pag2.data.posts.length === 1 && pag2.data.nextCursor === null
  );
  const feed = await call('GET', '/posts?limit=30', beto.token);
  check('el feed general sigue funcionando con getPosts', feed.status === 200 && feed.data.posts.length > 0);

  // --- Editar perfil ---
  const sinCambios = await call('PATCH', '/users/me', ana.token, {});
  check('PATCH /users/me sin datos → 400', sinCambios.status === 400, sinCambios.data.message);
  for (const field of ['full_name', 'username', 'email']) {
    const locked = await call('PATCH', '/users/me', ana.token, { [field]: 'cambio', bio: 'hola' });
    check(`PATCH /users/me con ${field} → 400 (no se puede cambiar)`, locked.status === 400, locked.data.message);
  }
  check('y el nombre no cambió', (await User.findByPk(ana.user.id)).full_name === ana.user.full_name);

  // --- Menciones: usernames con punto y puntuación al final ---
  const luis = await createUser('luis.mtz');
  await call('PATCH', '/users/me/privacy', ana.token, { is_private: false });
  const mentionPost = await call('POST', '/posts', ana.token, { content: 'Post para mencionar' });
  const mentioned = await call('POST', `/posts/${mentionPost.data.post.id}/comments`, beto.token, { content: `gracias @${luis.username}. y @${luis.username.toUpperCase()}!` });
  const mentions = mentioned.data.comment?.mentions ?? [];
  check(
    `mención con punto y puntuación final ("gracias @${luis.username}.") → ${luis.username}`,
    mentions.length === 1 && mentions[0].username === luis.username && mentions[0].full_name === luis.user.full_name,
    JSON.stringify(mentions)
  );
  const bioLarga = await call('PATCH', '/users/me', ana.token, { bio: 'x'.repeat(301) });
  check('bio de 301 caracteres → 400', bioLarga.status === 400, bioLarga.data.message);
  const fechaFalsa = await call('PATCH', '/users/me', ana.token, { birthdate: '2004-02-31' });
  check('fecha que no existe (31 de febrero) → 400', fechaFalsa.status === 400, fechaFalsa.data.message);
  const fechaFutura = await call('PATCH', '/users/me', ana.token, { birthdate: '2999-01-01' });
  check('fecha en el futuro → 400', fechaFutura.status === 400, fechaFutura.data.message);

  const editado = await call('PATCH', '/users/me', ana.token, { bio: '  Estudiante de Ingeniería  ', birthdate: '2004-05-10' });
  show('PATCH /users/me (bio y fecha de nacimiento)', editado);
  check(
    'guarda la bio (sin espacios sobrantes) y la fecha',
    editado.status === 200 && editado.data.user.profile.bio === 'Estudiante de Ingeniería' && editado.data.user.profile.birthdate === '2004-05-10'
  );
  const bioVistaPorBeto = await call('GET', `/users/${ana.username}`, beto.token);
  check('Beto ve la bio pero no la fecha de nacimiento', bioVistaPorBeto.data.user.bio === 'Estudiante de Ingeniería' && !('birthdate' in bioVistaPorBeto.data.user));
  const bioBorrada = await call('PATCH', '/users/me', ana.token, { bio: '' });
  check('bio vacía → se borra (null)', bioBorrada.data.user.profile.bio === null && bioBorrada.data.user.profile.birthdate === '2004-05-10');

  // --- Avatar ---
  const sinArchivo = await call('PUT', '/users/me/avatar', ana.token, avatarForm([]));
  check('PUT avatar sin imagen → 400', sinArchivo.status === 400, sinArchivo.data.message);
  const img1 = await makeImage({ width: 500, height: 500, color: '#c9a227' });
  const img2 = await makeImage({ width: 400, height: 400, color: '#16a34a', format: 'jpeg' });
  const dos = await call('PUT', '/users/me/avatar', ana.token, avatarForm([img1, img2]));
  check('PUT avatar con 2 imágenes → 400', dos.status === 400, dos.data.message);
  const txt = { name: 'a.txt', type: 'text/plain', buffer: Buffer.from('hola') };
  const noImagen = await call('PUT', '/users/me/avatar', ana.token, avatarForm([txt]));
  check('PUT avatar con un .txt → 400', noImagen.status === 400);

  const avatar1 = await call('PUT', '/users/me/avatar', ana.token, avatarForm([img1]));
  show('PUT /users/me/avatar', avatar1);
  const url1 = avatar1.data.user?.avatar_url;
  check('PUT avatar → 200 con avatar_url', avatar1.status === 200 && Boolean(url1));
  const info1 = await fetchImageInfo(url1);
  check('el avatar se sirve como image/webp', info1.status === 200 && info1.type === 'image/webp');

  const me = await call('GET', '/auth/me', ana.token);
  check('/auth/me (formatUser) incluye avatar_url', me.data.user.avatar_url === url1);
  const perfilConAvatar = await call('GET', `/users/${ana.username}`, beto.token);
  check('el perfil público muestra el avatar', perfilConAvatar.data.user.avatar_url === url1);
  const busquedaConAvatar = await call('GET', `/users/search?q=${encodeURIComponent(ana.username)}`, beto.token);
  check('la búsqueda muestra el avatar', busquedaConAvatar.data.users[0]?.avatar_url === url1);
  const postsConAvatar = await call('GET', `/users/${ana.username}/posts`, beto.token);
  check('el autor de cada post trae avatar_url', postsConAvatar.data.posts.every((p) => p.author.avatar_url === url1));
  const feedConAvatar = await call('GET', '/posts?limit=30', beto.token);
  const postDeAna = feedConAvatar.data.posts.find((p) => p.author.username === ana.username);
  check('también en el feed general', postDeAna?.author.avatar_url === url1);

  const imagenesAntes = await Image.findAll({ where: { user_id: ana.user.id } });
  const avatar2 = await call('PUT', '/users/me/avatar', ana.token, avatarForm([img2]));
  const url2 = avatar2.data.user?.avatar_url;
  check('cambiar el avatar → URL nueva', avatar2.status === 200 && url2 && url2 !== url1);
  check('el archivo del avatar anterior se borró', !fileExists(url1) && fileExists(url2));
  check(
    'y su fila en images también (solo queda la nueva)',
    (await Image.count({ where: { id: imagenesAntes.map((i) => i.id) } })) === 0 &&
      (await Image.count({ where: { user_id: ana.user.id } })) === 1
  );

  const quitar = await call('DELETE', '/users/me/avatar', ana.token);
  show('DELETE /users/me/avatar', quitar);
  check('quitar avatar → avatar_url null', quitar.status === 200 && quitar.data.user.avatar_url === null);
  check('el archivo se borró y no quedan imágenes de Ana', !fileExists(url2) && (await Image.count({ where: { user_id: ana.user.id } })) === 0);
  const quitarOtraVez = await call('DELETE', '/users/me/avatar', ana.token);
  check('quitar el avatar cuando no hay → 200 sin error', quitarOtraVez.status === 200);
}

run(main);
