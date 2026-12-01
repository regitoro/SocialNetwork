const { Op } = require('sequelize');
const sequelize = require('../libs/sequelize');
const {
  MarketplacePost,
  MarketplaceCategory,
  MarketplaceImage,
  MarketplaceLike,
  MarketplaceComment,
  Image,
  User,
} = require('../models');
const { HttpError } = require('../libs/errors');
const { ROLES } = require('../libs/roles');
const { getImageUrl } = require('../libs/storage');
const { createEngagement } = require('../libs/engagement');
const { NOTIFICATION_TYPES, MARKETPLACE_NOTIFICATION_TYPES } = require('../libs/notificationTypes');
const {
  MIN_IMAGES,
  MAX_IMAGES,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  PRODUCT_SORTS,
  toPrice,
  formatPriceText,
} = require('../libs/marketplace');
const mediaService = require('./media.service');
const usersService = require('./users.service');
const chatService = require('./chat.service');
const notificationsService = require('./notifications.service');
const moderationService = require('./moderation.service');
const { MODERATION_CONTENT_TYPES } = require('../libs/moderation');

// Marketplace: productos (y servicios) que publica cualquier rol, con de 1 a 4 imágenes.
// - Ver: todos los usuarios con sesión; los productos de vendedores suspendidos no los ve nadie (quedan en la BD).
// - Editar: solo el vendedor. Borrar: el vendedor o un Administrador. Reglas SOLO en assertCanManageProduct.
// - Contactar al vendedor: reutiliza el chat (getOrCreateConversation con marketplacePostId).
// - "Me interesa" (likes) y preguntas al vendedor (comentarios): la lógica es la de los posts (libs/engagement.js);
//   aquí solo van las reglas del Marketplace (el vendedor no se da like; solo se pregunta si está disponible).

const PRODUCT_ACTIONS = Object.freeze({ EDIT: 'edit', DELETE: 'delete' });
const DEFAULT_COMMENTS_PAGE_SIZE = 10;
const MAX_COMMENTS_PAGE_SIZE = 30;

// --- Permisos (las reglas viven solo aquí) ---

// ¿user puede hacer action (PRODUCT_ACTIONS) sobre product? Editar: el vendedor. Borrar: el vendedor o un
// Administrador. Si no → 403.
function assertCanManageProduct(user, product, action) {
  const isSeller = product.user_id === user.id;
  const allowed = action === PRODUCT_ACTIONS.DELETE ? isSeller || user.role === ROLES.ADMINISTRADOR : isSeller;
  if (!allowed) {
    throw new HttpError(
      403,
      action === PRODUCT_ACTIONS.DELETE
        ? 'No tienes permiso para eliminar este producto'
        : 'Solo el vendedor puede editar este producto'
    );
  }
}

// --- Consultas reutilizables ---

// Vendedor con rol y avatar. required + is_active: los productos de cuentas suspendidas no se ven.
// visibleOnly false: también los de suspendidos (el Administrador borra cualquiera).
const sellerInclude = ({ visibleOnly = true } = {}) => ({
  model: User,
  as: 'seller',
  attributes: ['id', 'username', 'full_name', 'is_active'],
  ...(visibleOnly ? { where: { is_active: true }, required: true } : {}),
  include: usersService.userIncludes(),
});
const categoryInclude = () => ({ model: MarketplaceCategory, as: 'category', attributes: ['id', 'name'] });
// Autor de una pregunta (con rol y avatar; is_active: los de cuentas suspendidas no se ven)
const commentAuthorInclude = () => ({
  model: User,
  as: 'author',
  attributes: ['id', 'username', 'full_name', 'is_active'],
  include: usersService.userIncludes(),
});

// likes_count, comments_count y liked_by_me en la MISMA consulta (subconsultas de libs/engagement.js)
const productAttributes = (userId) => ({ include: engagement.countAttributes(userId) });

const ORDERS = {
  [PRODUCT_SORTS.RECENT]: [['createdAt', 'DESC'], ['id', 'DESC']],
  [PRODUCT_SORTS.PRICE_ASC]: [['price', 'ASC'], ['id', 'DESC']],
  [PRODUCT_SORTS.PRICE_DESC]: [['price', 'DESC'], ['id', 'DESC']],
};

// Imágenes de VARIOS productos con UNA sola consulta → Map(productId → [{ id, url }]) en orden de subida
// (incluirlas en la consulta de la lista duplicaría filas y rompería el LIMIT de la paginación).
async function loadImagesByProduct(productIds) {
  const byProduct = new Map(productIds.map((id) => [id, []]));
  if (productIds.length === 0) return byProduct;
  const rows = await MarketplaceImage.findAll({
    where: { marketplace_post_id: productIds },
    attributes: ['marketplace_post_id'],
    include: [{ model: Image, as: 'image', attributes: ['id', 'image_path'] }],
    order: [['id', 'ASC']],
  });
  rows.forEach((row) => {
    byProduct.get(row.marketplace_post_id).push({ id: row.image.id, url: getImageUrl(row.image.image_path) });
  });
  return byProduct;
}

// --- Formato de respuesta (único) ---

// images: [{ id, url }] ya cargadas con loadImagesByProduct. price como NÚMERO (Sequelize lo da como texto).
// Los conteos requieren productAttributes en la consulta.
function formatProduct(p, images = []) {
  const price = toPrice(p.price);
  return {
    id: p.id,
    title: p.title,
    description: p.description,
    price,
    is_free: price === 0,
    is_available: p.is_available,
    category: p.category ? { id: p.category.id, name: p.category.name } : null,
    images,
    seller: usersService.formatUserSummary(p.seller),
    likes_count: p.get('likes_count'),
    comments_count: p.get('comments_count'),
    liked_by_me: p.get('liked_by_me'),
    is_edited: p.updatedAt.getTime() !== p.createdAt.getTime(),
    created_at: p.createdAt,
  };
}

// Una pregunta al vendedor (requiere commentAuthorInclude). Misma forma que los comentarios de los posts.
function formatComment(c) {
  return {
    id: c.id,
    marketplace_post_id: c.marketplace_post_id,
    content: c.content,
    author: usersService.formatUserSummary(c.author),
    created_at: c.createdAt,
  };
}

// --- Leer ---

// En el orden del seed (id) → [{ id, name }]
async function listCategories() {
  const rows = await MarketplaceCategory.findAll({ attributes: ['id', 'name'], order: [['id', 'ASC']] });
  return rows.map((c) => ({ id: c.id, name: c.name }));
}

// Producto (modelo, con vendedor y categoría) que user puede ver, o 404. withCounts: con los conteos para
// formatProduct (para revisar permisos no hacen falta).
async function getViewableProduct(user, id, { withCounts = false } = {}) {
  const product = await MarketplacePost.findByPk(id, {
    attributes: withCounts ? productAttributes(user.id) : undefined,
    include: [sellerInclude(), categoryInclude()],
  });
  if (!product) throw new HttpError(404, 'Producto no encontrado');
  return product;
}

// GET /marketplace/:id (con conteos e imágenes)
async function getProduct(user, id) {
  const product = await getViewableProduct(user, id, { withCounts: true });
  const images = await loadImagesByProduct([product.id]);
  return formatProduct(product, images.get(product.id));
}

// GET /marketplace: filtros ya validados por el controller. Paginación por PÁGINA.
// - Por defecto solo los disponibles; includeSold también los vendidos.
// - sellerMe: los de user, incluidos los vendidos. likedMe: los que user guardó ("Me interesa"), incluidos los
//   vendidos (el frontend los marca).
// likes_count, comments_count y liked_by_me van en la misma consulta de la página.
// - q: busca en título y descripción (ILIKE, con los comodines escapados).
// Tres consultas: COUNT, la página (vendedor y categoría por join, 1 a 1) y las imágenes de la página.
// → { products, total, page, total_pages }
async function listProducts(user, { q, categoryId, minPrice, maxPrice, sort = PRODUCT_SORTS.RECENT, includeSold = false, sellerMe = false, likedMe = false, page = 1, limit } = {}) {
  const size = Math.min(limit || DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
  const where = {};
  if (sellerMe) where.user_id = user.id;
  else if (likedMe) {
    where[Op.and] = [
      sequelize.literal(
        `EXISTS (SELECT 1 FROM marketplace_likes AS ml WHERE ml.marketplace_post_id = "MarketplacePost"."id" AND ml.user_id = ${sequelize.escape(user.id)})`
      ),
    ];
  } else if (!includeSold) where.is_available = true;
  if (categoryId) where.category_id = categoryId;
  if (minPrice !== undefined || maxPrice !== undefined) {
    where.price = {
      ...(minPrice !== undefined ? { [Op.gte]: minPrice } : {}),
      ...(maxPrice !== undefined ? { [Op.lte]: maxPrice } : {}),
    };
  }
  if (q) {
    const pattern = `%${usersService.escapeLike(q)}%`;
    where[Op.or] = [{ title: { [Op.iLike]: pattern } }, { description: { [Op.iLike]: pattern } }];
  }

  const [total, rows] = await Promise.all([
    MarketplacePost.count({ where, include: [{ ...sellerInclude(), include: [], attributes: [] }] }),
    MarketplacePost.findAll({
      where,
      attributes: productAttributes(user.id),
      include: [sellerInclude(), categoryInclude()],
      order: ORDERS[sort],
      limit: size,
      offset: (page - 1) * size,
    }),
  ]);
  const images = await loadImagesByProduct(rows.map((p) => p.id));
  return {
    products: rows.map((p) => formatProduct(p, images.get(p.id))),
    total,
    page,
    total_pages: Math.ceil(total / size),
  };
}

// --- Crear, editar y borrar ---

async function assertCategoryExists(categoryId) {
  if (!(await MarketplaceCategory.findByPk(categoryId, { attributes: ['id'] }))) {
    throw new HttpError(400, 'La categoría no existe');
  }
}

// data ya validada por el controller: { title, description, price, category_id }. files: imágenes de multer
// (uploadImages ya limitó a MAX_IMAGES). Producto + imágenes + marketplace_images en UNA transacción.
async function createProduct(user, { title, description, price, category_id, files = [] }) {
  if (files.length < MIN_IMAGES || files.length > MAX_IMAGES) {
    throw new HttpError(400, `El producto debe tener de ${MIN_IMAGES} a ${MAX_IMAGES} imágenes`);
  }
  await assertCategoryExists(category_id);

  let images = [];
  let productId;
  try {
    productId = await sequelize.transaction(async (transaction) => {
      const product = await MarketplacePost.create(
        { user_id: user.id, title, description, price, category_id },
        { transaction }
      );
      images = await mediaService.createImages(user.id, files, transaction);
      await MarketplaceImage.bulkCreate(
        images.map((image) => ({ marketplace_post_id: product.id, image_id: image.id })),
        { transaction }
      );
      return product.id;
    });
  } catch (error) {
    // La transacción deshizo las filas, pero los archivos ya estaban en disco: se borran
    await mediaService.discardImageFiles(images);
    throw error;
  }
  return getProduct(user, productId);
}

// changes ya validados (al menos uno): { title?, description?, price?, category_id?, is_available? }.
// Las imágenes no se editan.
async function updateProduct(user, id, changes) {
  const product = await getViewableProduct(user, id);
  assertCanManageProduct(user, product, PRODUCT_ACTIONS.EDIT);
  if (changes.category_id !== undefined) await assertCategoryExists(changes.category_id);
  await product.update(changes);
  return getProduct(user, id);
}

// El vendedor lo borra si lo ve; un Administrador, cualquiera (aunque el vendedor esté suspendido: ej. uno
// reportado). Después se limpian sus imágenes si ya nadie las usa.
// Copia de un producto para los reportes y los avisos de moderación: título, precio, descripción e imágenes
function productSnapshot(product, imagesCount) {
  return [
    `Producto: ${product.title}`,
    `Precio: ${formatPriceText(toPrice(product.price))}`,
    product.description,
    `[${imagesCount} ${imagesCount === 1 ? 'imagen' : 'imágenes'}]`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

// Ids de las imágenes de un producto, en su orden (también para la advertencia de un reporte, reports.service)
async function productImageIds(productId) {
  const rows = await MarketplaceImage.findAll({
    where: { marketplace_post_id: productId },
    attributes: ['image_id'],
    order: [['id', 'ASC']],
  });
  return rows.map((row) => row.image_id);
}

// moderation: { reasonCategory, message, reportId }. Si lo borra un Administrador que no es el vendedor, el motivo
// es obligatorio y el vendedor recibe el aviso content_removed.
async function deleteProduct(user, id, moderation = {}) {
  const product = await MarketplacePost.findByPk(id, { include: [sellerInclude({ visibleOnly: false })] });
  const isAdmin = user.role === ROLES.ADMINISTRADOR;
  if (!product || (!isAdmin && !product.seller.is_active)) throw new HttpError(404, 'Producto no encontrado');
  assertCanManageProduct(user, product, PRODUCT_ACTIONS.DELETE);

  const imageIds = await productImageIds(product.id);
  // Orden: aviso con sus imágenes → borrar el producto → (después del commit) deleteImagesIfUnused
  await sequelize.transaction(async (transaction) => {
    await moderationService.recordContentRemoval(
      user,
      // imageIds: el aviso conserva las imágenes (deleteImagesIfUnused, abajo, ya no las borra)
      { authorId: product.user_id, contentType: MODERATION_CONTENT_TYPES.MARKETPLACE_POST, snapshot: productSnapshot(product, imageIds.length), imageIds },
      moderation,
      { transaction }
    );
    // marketplace_images, likes y preguntas en cascada; conversations.marketplace_post_id → null
    await product.destroy({ transaction });
    // reference_id no es FK (no hay cascada): se quitan a mano los avisos que apuntaban a este producto
    await notificationsService.removeNotificationsByReference(
      { types: MARKETPLACE_NOTIFICATION_TYPES, referenceId: product.id },
      { transaction }
    );
  });

  // Ya se borró: si limpiar las imágenes falla, se registra pero la respuesta sigue siendo éxito
  try {
    await mediaService.deleteImagesIfUnused(imageIds);
  } catch (error) {
    console.error(`No se pudieron limpiar las imágenes del producto ${id}:`, error);
  }
}

// --- Contactar al vendedor ---

// Crea (o reutiliza) la conversación con el vendedor. El producto debe verse y estar disponible, y no puede ser
// tuyo. El vendedor está activo (si no, el producto no se ve). → { conversation_id }
async function contactSeller(user, id) {
  const product = await getViewableProduct(user, id);
  if (product.user_id === user.id) throw new HttpError(400, 'No puedes contactarte a ti mismo');
  if (!product.is_available) throw new HttpError(400, 'Este producto ya no está disponible');
  const { conversation } = await chatService.getOrCreateConversation(user.id, product.user_id, {
    marketplacePostId: product.id,
  });
  return { conversation_id: conversation.id };
}

// --- "Me interesa" y preguntas al vendedor (lógica compartida con los posts en libs/engagement.js) ---

// Pregunta que user puede ver: su autor está activo y su producto se ve (vendedor activo). Si no, 404.
async function getViewableComment(user, commentId) {
  const comment = await MarketplaceComment.findByPk(commentId, {
    include: [
      { model: MarketplacePost, as: 'product', attributes: ['id', 'user_id'], include: [{ ...sellerInclude(), include: [] }] },
      { model: User, as: 'author', attributes: ['id', 'is_active'] },
    ],
  });
  if (!comment || !comment.author.is_active || !comment.product) throw new HttpError(404, 'Comentario no encontrado');
  return comment;
}

// Un Administrador borra cualquier pregunta (aunque ya no la vea, ej. una reportada); los demás, solo las que ven
async function findCommentToDelete(user, commentId) {
  if (user.role !== ROLES.ADMINISTRADOR) return getViewableComment(user, commentId);
  const comment = await MarketplaceComment.findByPk(commentId, {
    include: [{ model: MarketplacePost, as: 'product', attributes: ['id', 'user_id'] }],
  });
  if (!comment) throw new HttpError(404, 'Comentario no encontrado');
  return comment;
}

const engagement = createEngagement({
  Like: MarketplaceLike,
  Comment: MarketplaceComment,
  foreignKey: 'marketplace_post_id',
  likesTable: 'marketplace_likes',
  commentsTable: 'marketplace_comments',
  modelAlias: 'MarketplacePost',
  types: {
    like: NOTIFICATION_TYPES.MARKETPLACE_LIKE,
    comment: NOTIFICATION_TYPES.MARKETPLACE_COMMENT,
    reply: NOTIFICATION_TYPES.MARKETPLACE_COMMENT_REPLY,
    mention: NOTIFICATION_TYPES.MARKETPLACE_MENTION,
  },
  notifications: notificationsService,
  authorInclude: commentAuthorInclude,
  formatComment,
  getTarget: getViewableProduct,
  ownerIdOf: (product) => product.user_id,
  // "Me interesa": cualquiera que lo vea, menos el vendedor (aunque esté vendido: sirve para guardarlo)
  assertCanLike: (user, product) => {
    if (product.user_id === user.id) throw new HttpError(400, 'No puedes guardar tu propio producto');
  },
  // Preguntar: solo mientras está disponible (las anteriores se siguen viendo)
  assertCanComment: (user, product) => {
    if (!product.is_available) throw new HttpError(400, 'Este producto ya no está disponible');
  },
  findCommentToDelete,
  commentOwnerIdOf: (comment) => comment.product.user_id,
  moderation: moderationService,
  commentContentType: MODERATION_CONTENT_TYPES.MARKETPLACE_COMMENT,
  pageSize: (limit) => Math.min(limit || DEFAULT_COMMENTS_PAGE_SIZE, MAX_COMMENTS_PAGE_SIZE),
});

// → { liked, likes_count }
const toggleLike = (user, id) => engagement.toggleLike(user, id);
// Preguntas raíz del más antiguo al más nuevo, cada una con replies_count y sus 2 primeras respuestas
// → { comments, nextCursor }
const getComments = (user, id, pagination) => engagement.getComments(user, id, pagination);
// Más respuestas de una pregunta raíz → { replies, nextCursor }
const getReplies = (user, commentId, pagination) => engagement.getReplies(user, commentId, pagination);
// content ya validado (1 a MAX_COMMENT); parentId opcional (responder) → { comment, comments_count }
const addComment = (user, id, content, parentId) => engagement.addComment(user, id, content, parentId);
// Su autor, el vendedor o un Administrador → { comments_count }
const deleteComment = (user, commentId, moderation) => engagement.deleteComment(user, commentId, moderation);

// --- Reportes ---

// Para reports.service: el producto que user puede ver → { reportedUserId, snapshot } (título, precio,
// descripción y cuántas imágenes tiene)
async function getReportTarget(user, id) {
  const product = await getViewableProduct(user, id);
  const imagesCount = await MarketplaceImage.count({ where: { marketplace_post_id: product.id } });
  return { reportedUserId: product.user_id, snapshot: productSnapshot(product, imagesCount) };
}

// --- Vista de moderación (solo para reports.service: GET /admin/reports/:id/content) ---
// Sin las reglas de visibilidad (también si el vendedor está suspendido). Solo lectura. Si ya no existe → null.

async function findProductForModeration(moderator, id) {
  const product = await MarketplacePost.findByPk(id, {
    attributes: productAttributes(moderator.id),
    include: [sellerInclude({ visibleOnly: false }), categoryInclude()],
  });
  if (!product) return null;
  const images = await loadImagesByProduct([product.id]);
  return { ...formatProduct(product, images.get(product.id)), can_interact: false, seller_is_active: product.seller.is_active };
}

// → { comment, product } (el producto como contexto) o null
async function findCommentForModeration(moderator, commentId) {
  const comment = await MarketplaceComment.findByPk(commentId, { include: [commentAuthorInclude()] });
  if (!comment) return null;
  const product = await findProductForModeration(moderator, comment.marketplace_post_id);
  return { comment: { ...formatComment(comment), parent_id: comment.parent_id ?? null, mentions: [] }, product };
}

// Para reports.service: la pregunta que user puede ver → { reportedUserId, snapshot }
async function getCommentReportTarget(user, commentId) {
  const comment = await getViewableComment(user, commentId);
  return { reportedUserId: comment.user_id, snapshot: comment.content };
}

module.exports = {
  PRODUCT_ACTIONS,
  assertCanManageProduct,
  formatProduct,
  listCategories,
  listProducts,
  getProduct,
  getViewableProduct,
  createProduct,
  updateProduct,
  deleteProduct,
  contactSeller,
  toggleLike,
  getComments,
  getReplies,
  addComment,
  deleteComment,
  getReportTarget,
  getCommentReportTarget,
  productImageIds,
  findProductForModeration,
  findCommentForModeration,
};
