// Prueba de extremo a extremo del Marketplace: API /api/marketplace (publicar con imágenes, validaciones,
// filtros, orden y paginación, editar, vendido, borrar), contactar al vendedor por el chat, "Me interesa" y
// preguntas al vendedor (con sus notificaciones), reportes y vendedores suspendidos.
// Requisitos: el backend corriendo (npm run dev) y el seed aplicado (npm run seed).
// Uso: npm run test:marketplace
// Crea usuarios temporales y al final los borra (sus productos y conversaciones se borran en cascada).
const { ROLES } = require('./src/libs/roles');
const { REPORT_TARGETS, REPORT_ACTIONS } = require('./src/libs/reports');
const { NOTIFICATION_TYPES } = require('./src/libs/notificationTypes');
const { DEFAULT_MARKETPLACE_CATEGORIES } = require('./src/libs/marketplace');
const { call, check, show, createUser, loginAdmin, multipartForm, makeImage, fileExists, suffix, run } = require('./test-helpers');

// Aparece en el título de todos los productos de esta corrida: así los filtros no ven los de otras pruebas
const TOKEN = `mk${suffix}`;

async function images(count) {
  const colors = ['#1e3a8a', '#b91c1c', '#15803d', '#a16207', '#6d28d9'];
  return Promise.all(Array.from({ length: count }, (_, i) => makeImage({ color: colors[i % colors.length] })));
}

async function publish(user, fields, imageCount = 1) {
  return call('POST', '/marketplace', user.token, multipartForm(fields, await images(imageCount)));
}

const list = (user, query = {}) => call('GET', `/marketplace?${new URLSearchParams({ q: TOKEN, ...query })}`, user.token);
const ids = (response) => (response.data?.products ?? []).map((p) => p.id);
const send = (user, conversationId, content) =>
  call('POST', `/chat/conversations/${conversationId}/messages`, user.token, { content });

async function main() {
  const seller = await createUser('m_vende'); // cuenta privada (por defecto)
  const buyer = await createUser('m_compra'); // privada y NO es amiga del vendedor
  const other = await createUser('m_otro');
  const seller2 = await createUser('m_vende2');
  const admin = await loginAdmin();
  check('el administrador del seed inicia sesión', Boolean(admin.token) && admin.user.role === ROLES.ADMINISTRADOR);

  // --- Categorías ---
  const categories = (await call('GET', '/marketplace/categories', buyer.token)).data.categories;
  check('el seed creó las categorías del marketplace', DEFAULT_MARKETPLACE_CATEGORIES.every((name) => categories.some((c) => c.name === name)));
  const byName = (name) => categories.find((c) => c.name === name).id;
  const LIBROS = byName('Libros y apuntes');
  const ELECTRONICA = byName('Electrónica');
  const ROPA = byName('Ropa y accesorios');

  // --- Validaciones al publicar ---
  const base = { title: `Libro de cálculo ${TOKEN}`, description: 'Edición 2024\nComo nuevo', price: '150.50', category_id: LIBROS };
  check('publicar sin imágenes → 400', (await publish(seller, base, 0)).status === 400);
  const five = await publish(seller, base, 5);
  check('publicar con 5 imágenes → 400', five.status === 400, five.data?.message);
  check('precio negativo → 400', (await publish(seller, { ...base, price: '-1' })).status === 400);
  check('precio con 3 decimales → 400', (await publish(seller, { ...base, price: '10.123' })).status === 400);
  check('precio mayor a 999,999.99 → 400', (await publish(seller, { ...base, price: '1000000' })).status === 400);
  check('título de 2 caracteres → 400', (await publish(seller, { ...base, title: 'ab' })).status === 400);
  check('categoría que no existe → 400', (await publish(seller, { ...base, category_id: 999999 })).status === 400);
  check('sin categoría → 400', (await publish(seller, { ...base, category_id: undefined })).status === 400);

  // --- Publicar ---
  const created = await publish(seller, base, 2);
  show('POST /marketplace', created);
  const p1 = created.data.product;
  check('publicar con 2 imágenes → 201', created.status === 201 && p1.images.length === 2);
  check('price se devuelve como número', p1.price === 150.5 && p1.is_free === false);
  check('trae categoría, vendedor y estado', p1.category.id === LIBROS && p1.seller.id === seller.user.id && p1.is_available === true && p1.is_edited === false);
  check('la descripción conserva los saltos de línea', p1.description === 'Edición 2024\nComo nuevo');

  const p2 = (await publish(seller, { title: `Calculadora científica ${TOKEN}`, price: '500', category_id: ELECTRONICA })).data.product;
  const p3 = (await publish(seller, { title: `Apuntes de física ${TOKEN}`, price: '0', category_id: LIBROS })).data.product;
  const p4 = (await publish(other, { title: `Mochila ${TOKEN}`, description: `Ideal para la escuela desc${TOKEN}`, price: '80', category_id: ROPA })).data.product;
  check('precio 0 → is_free', p3.price === 0 && p3.is_free === true);

  // --- Filtros, búsqueda, orden y paginación ---
  const all = await list(buyer);
  check('búsqueda por título → 4 productos', all.data.total === 4, `total ${all.data.total}`);
  check('por defecto, del más reciente al más antiguo', JSON.stringify(ids(all)) === JSON.stringify([p4.id, p3.id, p2.id, p1.id]));
  check('filtro por categoría', JSON.stringify(ids(await list(buyer, { category_id: LIBROS })).sort()) === JSON.stringify([p1.id, p3.id].sort()));
  const range = await list(buyer, { min_price: '50', max_price: '200' });
  check('filtro por rango de precio', JSON.stringify(ids(range).sort()) === JSON.stringify([p1.id, p4.id].sort()));
  check('min_price mayor que max_price → 400', (await list(buyer, { min_price: '10', max_price: '5' })).status === 400);
  const inDescription = await call('GET', `/marketplace?${new URLSearchParams({ q: `desc${TOKEN}` })}`, buyer.token);
  check('la búsqueda también revisa la descripción', JSON.stringify(ids(inDescription)) === JSON.stringify([p4.id]));
  const asc = await list(buyer, { sort: 'price_asc' });
  check('orden por precio ascendente', JSON.stringify(asc.data.products.map((p) => p.price)) === JSON.stringify([0, 80, 150.5, 500]));
  const desc = await list(buyer, { sort: 'price_desc' });
  check('orden por precio descendente', JSON.stringify(desc.data.products.map((p) => p.price)) === JSON.stringify([500, 150.5, 80, 0]));
  check('orden inválido → 400', (await list(buyer, { sort: 'barato' })).status === 400);
  const page1 = await list(buyer, { limit: '3', page: '1' });
  const page2 = await list(buyer, { limit: '3', page: '2' });
  check('paginación: página 1 con 3 de 4', page1.data.products.length === 3 && page1.data.total === 4 && page1.data.total_pages === 2 && page1.data.page === 1);
  check('paginación: página 2 con el que falta', page2.data.products.length === 1 && page2.data.total === 4);
  check('el listado trae las imágenes de cada producto', all.data.products.every((p) => p.images.length >= 1));

  // --- Editar y borrar: permisos ---
  check('otro usuario intenta editar → 403', (await call('PATCH', `/marketplace/${p1.id}`, other.token, { price: 1 })).status === 403);
  check('editar sin cambios → 400', (await call('PATCH', `/marketplace/${p1.id}`, seller.token, {})).status === 400);
  check('editar con precio inválido → 400', (await call('PATCH', `/marketplace/${p1.id}`, seller.token, { price: 1.555 })).status === 400);
  const edited = await call('PATCH', `/marketplace/${p1.id}`, seller.token, { price: 140, title: `Libro de cálculo ${TOKEN} (rebajado)` });
  check('el vendedor edita precio y título', edited.data?.product?.price === 140 && edited.data.product.is_edited === true);
  check('otro usuario intenta borrar → 403', (await call('DELETE', `/marketplace/${p4.id}`, buyer.token)).status === 403);

  // --- Vendido ---
  const sold = await call('PATCH', `/marketplace/${p2.id}`, seller.token, { is_available: false });
  check('marcar como vendido', sold.data?.product?.is_available === false);
  check('un vendido no aparece por defecto', !ids(await list(buyer)).includes(p2.id));
  check('sí aparece con include_sold=true', ids(await list(buyer, { include_sold: 'true' })).includes(p2.id));
  const mine = await call('GET', '/marketplace?seller=me', seller.token);
  check('seller=me trae los míos, incluidos los vendidos', JSON.stringify(ids(mine).sort()) === JSON.stringify([p1.id, p2.id, p3.id].sort()));

  // --- Contactar al vendedor ---
  check('sin el Marketplace, no puede iniciar un chat con una cuenta privada que no es su amiga → 403', (await call('POST', '/chat/conversations', buyer.token, { user_id: seller.user.id })).status === 403);
  const contact = await call('POST', `/marketplace/${p1.id}/contact`, buyer.token);
  check('contactar al vendedor → conversation_id', contact.status === 200 && Number.isInteger(contact.data.conversation_id), JSON.stringify(contact.data));
  const conversationId = contact.data.conversation_id;
  check('el comprador envía un mensaje → 201', (await send(buyer, conversationId, 'Hola, me interesa tu producto')).status === 201);
  check('el vendedor (privado) le responde → 201', (await send(seller, conversationId, '¡Claro! Sigue disponible')).status === 201);
  check('contactar otra vez reutiliza la conversación', (await call('POST', `/marketplace/${p1.id}/contact`, buyer.token)).data?.conversation_id === conversationId);
  let conversation = (await call('GET', `/chat/conversations/${conversationId}`, buyer.token)).data.conversation;
  check(
    'la conversación trae marketplace_post',
    conversation.marketplace_post?.id === p1.id && conversation.marketplace_post.price === 140 && conversation.marketplace_post.is_available === true && Boolean(conversation.marketplace_post.image_url),
    JSON.stringify(conversation.marketplace_post)
  );
  check('y can_message: true', conversation.can_message === true);
  const inbox = (await call('GET', '/chat/conversations', seller.token)).data.conversations;
  check('la bandeja también trae marketplace_post', inbox.find((c) => c.id === conversationId)?.marketplace_post?.id === p1.id);
  check('contactarte a ti mismo → 400', (await call('POST', `/marketplace/${p1.id}/contact`, seller.token)).status === 400);
  check('contactar por un producto vendido → 400', (await call('POST', `/marketplace/${p2.id}/contact`, buyer.token)).status === 400);
  check('contactar por un producto que no existe → 404', (await call('POST', '/marketplace/999999999/contact', buyer.token)).status === 404);

  // Vendido después de iniciar la conversación: sigue funcionando
  await call('PATCH', `/marketplace/${p1.id}`, seller.token, { is_available: false });
  check('con el producto vendido, la conversación sigue funcionando', (await send(buyer, conversationId, '¿Todavía lo tienes?')).status === 201);
  conversation = (await call('GET', `/chat/conversations/${conversationId}`, buyer.token)).data.conversation;
  check('la barra del chat lo muestra vendido', conversation.marketplace_post?.is_available === false);
  // Borrado: también sigue funcionando (from_marketplace no depende del producto)
  check('el vendedor borra el producto → 204', (await call('DELETE', `/marketplace/${p1.id}`, seller.token)).status === 204);
  // Sin aviso de moderación nadie conserva las imágenes: se borran (filas y archivos)
  check('al borrar su propio producto, sus archivos se borran', p1.images.every((image) => !fileExists(image.url)));
  check('con el producto borrado, la conversación sigue funcionando', (await send(seller, conversationId, 'Ya lo vendí, lo siento')).status === 201);
  conversation = (await call('GET', `/chat/conversations/${conversationId}`, buyer.token)).data.conversation;
  check('y marketplace_post queda en null', conversation.marketplace_post === null);

  // Una conversación que ya existía (sin producto) se reutiliza y se le asigna el producto
  await call('PATCH', '/users/me/privacy', seller2.token, { is_private: false });
  const plain = await call('POST', '/chat/conversations', buyer.token, { user_id: seller2.user.id });
  const p5 = (await publish(seller2, { title: `Bicicleta ${TOKEN}`, price: '1200', category_id: byName('Otros') })).data.product;
  const reused = await call('POST', `/marketplace/${p5.id}/contact`, buyer.token);
  check('si ya existía una conversación, se reutiliza', reused.data?.conversation_id === plain.data.conversation.id);
  const reusedConversation = (await call('GET', `/chat/conversations/${plain.data.conversation.id}`, buyer.token)).data.conversation;
  check('y se le asigna el producto', reusedConversation.marketplace_post?.id === p5.id);

  // --- Reportes ---
  const report = await call('POST', '/reports', buyer.token, { target_type: REPORT_TARGETS.MARKETPLACE_POST, target_id: p3.id, category: 'spam' });
  check('reportar un producto → 201', report.status === 201, report.data?.message);
  check('reportar tu propio producto → 400', (await call('POST', '/reports', seller.token, { target_type: REPORT_TARGETS.MARKETPLACE_POST, target_id: p3.id, category: 'spam' })).status === 400);
  check('reportar un producto que no existe → 404', (await call('POST', '/reports', buyer.token, { target_type: REPORT_TARGETS.MARKETPLACE_POST, target_id: 999999999, category: 'spam' })).status === 404);
  const reports = (await call('GET', '/admin/reports?type=marketplace_post', admin.token)).data.reports;
  const listed = reports.find((r) => r.id === report.data.report.id);
  check('el administrador lo ve con target_link /marketplace/:id', listed?.target_link === `/marketplace/${p3.id}` && listed.target_exists === true);
  check('el snapshot trae título y precio', listed?.target_snapshot.includes(`Apuntes de física ${TOKEN}`) && listed.target_snapshot.includes('Gratis'), listed?.target_snapshot);
  const resolved = await call('PATCH', `/admin/reports/${report.data.report.id}`, admin.token, { action: REPORT_ACTIONS.DELETE_CONTENT, reason_category: 'other' });
  check('delete_content → revisado', resolved.status === 200, resolved.data?.message);
  check('el producto ya no existe → 404', (await call('GET', `/marketplace/${p3.id}`, buyer.token)).status === 404);
  // El aviso content_removed del vendedor conserva las imágenes (moderation_action_images): los archivos se quedan
  check('sus archivos se conservan para el aviso del vendedor', fileExists(p3.images[0].url));

  // --- El Administrador borra cualquier producto ---
  check('un Administrador borra un producto ajeno → 204', (await call('DELETE', `/marketplace/${p4.id}`, admin.token, { reason_category: 'other' })).status === 204);
  check('sus archivos se conservan para el aviso del vendedor', fileExists(p4.images[0].url));

  await engagementTests({ seller, buyer, other, admin, byName });

  // --- Vendedor suspendido ---
  check('antes de suspenderlo, su producto se ve', (await call('GET', `/marketplace/${p5.id}`, buyer.token)).status === 200);
  await call('PATCH', `/admin/users/${seller2.user.id}/status`, admin.token, { is_active: false });
  check('los productos de un suspendido no aparecen en la lista', !ids(await list(buyer, { include_sold: 'true' })).includes(p5.id));
  check('ni en el detalle → 404', (await call('GET', `/marketplace/${p5.id}`, buyer.token)).status === 404);
  check('ni se puede contactar → 404', (await call('POST', `/marketplace/${p5.id}/contact`, buyer.token)).status === 404);
}

// "Me interesa" (likes) y preguntas al vendedor (comentarios), con sus notificaciones, conteos y reportes
async function engagementTests({ seller, buyer, other, admin, byName }) {
  const title = `Lámpara de escritorio ${TOKEN}`;
  const product = (await publish(seller, { title, price: '300', category_id: byName('Otros') })).data.product;
  check('un producto nuevo empieza con 0 likes y 0 preguntas', product.likes_count === 0 && product.comments_count === 0 && product.liked_by_me === false);
  const like = (user) => call('POST', `/marketplace/${product.id}/like`, user.token);
  const comment = (user, content) => call('POST', `/marketplace/${product.id}/comments`, user.token, { content });
  const comments = async (user) => (await call('GET', `/marketplace/${product.id}/comments`, user.token)).data?.comments ?? [];
  const sellerNotifications = async (type) =>
    (await call('GET', '/notifications?limit=30', seller.token)).data.notifications.filter((n) => n.type === type && n.reference_id === product.id);

  // --- Me interesa ---
  const first = await like(buyer);
  check('dar "Me interesa" → { liked: true, likes_count: 1 }', first.data?.liked === true && first.data.likes_count === 1, JSON.stringify(first.data));
  check('quitarlo → { liked: false, likes_count: 0 }', (await like(buyer)).data?.liked === false);
  const again = await like(buyer);
  check('darlo otra vez → liked', again.data?.liked === true && again.data.likes_count === 1);
  const likeNotifications = await sellerNotifications(NOTIFICATION_TYPES.MARKETPLACE_LIKE);
  check('like, quitar y like de nuevo → UNA sola notificación al vendedor', likeNotifications.length === 1, `hay ${likeNotifications.length}`);
  check('la notificación trae el título del producto como preview', likeNotifications[0]?.preview === title, likeNotifications[0]?.preview);
  check('el vendedor no puede darse "Me interesa" → 400', (await like(seller)).status === 400);
  check('"Me interesa" de un producto que no existe → 404', (await call('POST', '/marketplace/999999999/like', buyer.token)).status === 404);
  await like(other);

  // --- Preguntas ---
  const c1 = await comment(buyer, '  ¿Todavía funciona bien?  ');
  check('preguntar → 201 con trim y comments_count', c1.status === 201 && c1.data.comment.content === '¿Todavía funciona bien?' && c1.data.comments_count === 1);
  check('la pregunta trae su autor', c1.data.comment.author?.id === buyer.user.id);
  const c2 = await comment(seller, 'Sí, como nueva');
  const c3 = await comment(other, '¿Aceptas cambio?');
  const c4 = await comment(buyer, '¿Dónde la entregas?');
  check('el vendedor también responde → comments_count 4', c4.data?.comments_count === 4 && c2.status === 201 && c3.status === 201);
  check('pregunta vacía → 400', (await comment(buyer, '   ')).status === 400);
  check('pregunta de más de 500 caracteres → 400', (await comment(buyer, 'x'.repeat(501))).status === 400);
  const commentNotifications = await sellerNotifications(NOTIFICATION_TYPES.MARKETPLACE_COMMENT);
  check('el vendedor recibe marketplace_comment por las preguntas ajenas (no por las suyas)', commentNotifications.length === 3, `hay ${commentNotifications.length}`);
  const listed = await comments(buyer);
  check('GET comments: del más antiguo al más nuevo', JSON.stringify(listed.map((c) => c.id)) === JSON.stringify([c1, c2, c3, c4].map((r) => r.data.comment.id)));

  // --- Conteos en el listado y en el detalle ---
  const inList = (await call('GET', `/marketplace?${new URLSearchParams({ q: title })}`, buyer.token)).data.products[0];
  check('el listado trae likes_count, comments_count y liked_by_me', inList?.likes_count === 2 && inList.comments_count === 4 && inList.liked_by_me === true, JSON.stringify(inList && { l: inList.likes_count, c: inList.comments_count, m: inList.liked_by_me }));
  const forSeller = (await call('GET', `/marketplace/${product.id}`, seller.token)).data.product;
  check('el detalle trae los conteos (liked_by_me false para el vendedor)', forSeller.likes_count === 2 && forSeller.comments_count === 4 && forSeller.liked_by_me === false);

  // --- Borrar preguntas: el autor, el vendedor o un Administrador ---
  const idOf = (response) => response.data.comment.id;
  check('otro usuario borra una pregunta ajena → 403', (await call('DELETE', `/marketplace/comments/${idOf(c1)}`, other.token)).status === 403);
  const byAuthor = await call('DELETE', `/marketplace/comments/${idOf(c4)}`, buyer.token);
  check('su autor la borra → 200 { comments_count: 3 }', byAuthor.status === 200 && byAuthor.data.comments_count === 3);
  check('el vendedor borra una pregunta ajena → 200', (await call('DELETE', `/marketplace/comments/${idOf(c3)}`, seller.token)).data?.comments_count === 2);
  check('un Administrador borra cualquiera → 200', (await call('DELETE', `/marketplace/comments/${idOf(c2)}`, admin.token, { reason_category: 'other' })).data?.comments_count === 1);

  // --- Respuestas y menciones (misma lógica que los posts: libs/engagement.js) ---
  // Todos los usuarios con sesión ven un producto disponible, así que aquí no hay "mencionado que no lo ve"
  // (ese caso está en test-posts.js)
  const reply = (user, content, parentId) =>
    call('POST', `/marketplace/${product.id}/comments`, user.token, { content, parent_id: parentId });
  const received = async (user, actor) =>
    (await call('GET', '/notifications?limit=30', user.token)).data.notifications.filter(
      (n) => n.actor?.id === actor.user.id && n.reference_id === product.id
    );
  const root = await comment(other, `¿La lámpara trae foco, @${buyer.username}?`);
  check('una pregunta con @usuario trae mentions', root.data.comment.mentions?.[0]?.id === buyer.user.id, JSON.stringify(root.data.comment.mentions));
  check('el mencionado recibe marketplace_mention', (await received(buyer, other)).map((n) => n.type).join() === NOTIFICATION_TYPES.MARKETPLACE_MENTION);
  const r1 = await reply(seller, `@${other.username} sí, incluye foco LED`, idOf(root));
  check('el vendedor responde → parent_id = la pregunta', r1.status === 201 && r1.data.comment.parent_id === idOf(root));
  const otherFromSeller = await received(other, seller);
  check('al autor de la pregunta le llega SOLO marketplace_comment_reply', otherFromSeller.length === 1 && otherFromSeller[0].type === NOTIFICATION_TYPES.MARKETPLACE_COMMENT_REPLY, JSON.stringify(otherFromSeller.map((n) => n.type)));
  check('el aviso de respuesta trae el título como preview', otherFromSeller[0]?.preview === title);

  // Responder a la respuesta del vendedor: queda en el mismo hilo; el vendedor recibe reply y NO marketplace_comment
  const sellerBefore = (await received(seller, buyer)).length;
  const r2 = await reply(buyer, `@${seller.username} gracias, @${other.username} ya te respondió`, idOf(r1));
  check('responder a una respuesta → parent_id = la pregunta raíz', r2.status === 201 && r2.data.comment.parent_id === idOf(root));
  const sellerFromBuyer = await received(seller, buyer);
  const newForSeller = sellerFromBuyer.slice(0, sellerFromBuyer.length - sellerBefore);
  check('el vendedor respondido recibe solo marketplace_comment_reply (sin duplicar)', newForSeller.length === 1 && newForSeller[0].type === NOTIFICATION_TYPES.MARKETPLACE_COMMENT_REPLY, JSON.stringify(newForSeller.map((n) => n.type)));
  const otherFromBuyer = await received(other, buyer);
  check('el otro mencionado recibe marketplace_mention', otherFromBuyer.length === 1 && otherFromBuyer[0].type === NOTIFICATION_TYPES.MARKETPLACE_MENTION);
  const r3 = await reply(other, 'Perfecto', idOf(root));
  check('comments_count cuenta preguntas y respuestas (1 + 1 + 3 = 5)', r3.data?.comments_count === 5, r3.data?.comments_count);

  const thread = (await comments(buyer)).find((c) => c.id === idOf(root));
  check('GET comments: la pregunta trae replies_count 3 y sus 2 primeras respuestas', thread?.replies_count === 3 && thread.replies.map((r) => r.id).join() === [idOf(r1), idOf(r2)].join());
  check('GET comments: solo preguntas raíz', (await comments(buyer)).every((c) => c.parent_id === null));
  const rest = await call('GET', `/marketplace/comments/${idOf(root)}/replies?cursor=${idOf(r2)}`, buyer.token);
  check('GET .../replies?cursor= trae el resto', rest.status === 200 && rest.data.replies.map((r) => r.id).join() === String(idOf(r3)));
  check('parent_id de otra publicación → 400', (await call('POST', `/marketplace/${product.id}/comments`, buyer.token, { content: 'x', parent_id: 999999999 })).status === 400);

  const removedRoot = await call('DELETE', `/marketplace/comments/${idOf(root)}`, other.token);
  check('borrar la pregunta raíz borra sus respuestas (comments_count 1)', removedRoot.data?.comments_count === 1, removedRoot.data?.comments_count);
  check('sus respuestas ya no existen', (await call('GET', `/marketplace/comments/${idOf(root)}/replies`, buyer.token)).status === 404);

  // --- Guardados (liked=me) ---
  let saved = await call('GET', '/marketplace?liked=me', buyer.token);
  check('liked=me devuelve los guardados', JSON.stringify(ids(saved)) === JSON.stringify([product.id]));
  check('liked inválido → 400', (await call('GET', '/marketplace?liked=todos', buyer.token)).status === 400);

  // --- Vendido: ya no se pregunta, pero lo anterior se sigue viendo ---
  await call('PATCH', `/marketplace/${product.id}`, seller.token, { is_available: false });
  const closed = await comment(buyer, '¿Me la apartas?');
  check('preguntar en un producto vendido → 400', closed.status === 400 && closed.data.message === 'Este producto ya no está disponible', closed.data?.message);
  check('las preguntas anteriores se siguen viendo', (await comments(buyer)).length === 1);
  saved = await call('GET', '/marketplace?liked=me', buyer.token);
  check('liked=me incluye los vendidos (marcados como tal)', saved.data.products[0]?.id === product.id && saved.data.products[0].is_available === false);
  check('a un vendido se le puede seguir quitando o dando "Me interesa"', (await like(buyer)).status === 200 && (await like(buyer)).data?.liked === true);

  // --- Reportar una pregunta ---
  const report = await call('POST', '/reports', other.token, { target_type: REPORT_TARGETS.MARKETPLACE_COMMENT, target_id: idOf(c1), category: 'spam' });
  check('reportar una pregunta del Marketplace → 201', report.status === 201, report.data?.message);
  check('reportar tu propia pregunta → 400', (await call('POST', '/reports', buyer.token, { target_type: REPORT_TARGETS.MARKETPLACE_COMMENT, target_id: idOf(c1), category: 'spam' })).status === 400);
  const pending = (await call('GET', '/admin/reports?type=marketplace_comment', admin.token)).data.reports.find((r) => r.id === report.data.report.id);
  check('el reporte lleva a /marketplace/:id y guarda el texto', pending?.target_link === `/marketplace/${product.id}` && pending.target_snapshot === '¿Todavía funciona bien?');
  const resolved = await call('PATCH', `/admin/reports/${report.data.report.id}`, admin.token, { action: REPORT_ACTIONS.DELETE_CONTENT, reason_category: 'other' });
  check('delete_content borra la pregunta', resolved.status === 200 && (await comments(buyer)).length === 0);

  // --- Likes y preguntas de una cuenta suspendida no se ven ---
  await call('PATCH', `/marketplace/${product.id}`, seller.token, { is_available: true });
  await comment(other, 'Pregunta de una cuenta que se va a suspender');
  await call('PATCH', `/admin/users/${other.user.id}/status`, admin.token, { is_active: false });
  const afterSuspension = (await call('GET', `/marketplace/${product.id}`, buyer.token)).data.product;
  check('no se cuentan sus likes ni sus preguntas', afterSuspension.likes_count === 1 && afterSuspension.comments_count === 0, JSON.stringify({ l: afterSuspension.likes_count, c: afterSuspension.comments_count }));
  check('ni aparecen sus preguntas', (await comments(buyer)).length === 0);

  // Borrar el producto borra sus notificaciones (reference_id no es FK)
  await call('DELETE', `/marketplace/${product.id}`, seller.token);
  check('borrar el producto borra sus notificaciones', (await sellerNotifications(NOTIFICATION_TYPES.MARKETPLACE_LIKE)).length === 0 && (await sellerNotifications(NOTIFICATION_TYPES.MARKETPLACE_COMMENT)).length === 0);
}

run(main);
