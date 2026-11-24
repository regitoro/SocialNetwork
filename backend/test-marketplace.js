// Prueba de extremo a extremo del Marketplace: API /api/marketplace (publicar con imágenes, validaciones,
// filtros, orden y paginación, editar, vendido, borrar), contactar al vendedor por el chat, reportes y vendedores
// suspendidos.
// Requisitos: el backend corriendo (npm run dev) y el seed aplicado (npm run seed).
// Uso: npm run test:marketplace
// Crea usuarios temporales y al final los borra (sus productos y conversaciones se borran en cascada).
const { ROLES } = require('./src/libs/roles');
const { REPORT_TARGETS, REPORT_ACTIONS } = require('./src/libs/reports');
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
  const resolved = await call('PATCH', `/admin/reports/${report.data.report.id}`, admin.token, { action: REPORT_ACTIONS.DELETE_CONTENT });
  check('delete_content → revisado', resolved.status === 200, resolved.data?.message);
  check('el producto ya no existe → 404', (await call('GET', `/marketplace/${p3.id}`, buyer.token)).status === 404);
  check('y se borraron sus archivos', !fileExists(p3.images[0].url));

  // --- El Administrador borra cualquier producto ---
  check('un Administrador borra un producto ajeno → 204', (await call('DELETE', `/marketplace/${p4.id}`, admin.token)).status === 204);
  check('y se borraron sus archivos', !fileExists(p4.images[0].url));

  // --- Vendedor suspendido ---
  check('antes de suspenderlo, su producto se ve', (await call('GET', `/marketplace/${p5.id}`, buyer.token)).status === 200);
  await call('PATCH', `/admin/users/${seller2.user.id}/status`, admin.token, { is_active: false });
  check('los productos de un suspendido no aparecen en la lista', !ids(await list(buyer, { include_sold: 'true' })).includes(p5.id));
  check('ni en el detalle → 404', (await call('GET', `/marketplace/${p5.id}`, buyer.token)).status === 404);
  check('ni se puede contactar → 404', (await call('POST', `/marketplace/${p5.id}/contact`, buyer.token)).status === 404);
}

run(main);
