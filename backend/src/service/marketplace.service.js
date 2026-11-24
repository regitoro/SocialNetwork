const { Op } = require('sequelize');
const sequelize = require('../libs/sequelize');
const { MarketplacePost, MarketplaceCategory, MarketplaceImage, Image, User } = require('../models');
const { HttpError } = require('../libs/errors');
const { ROLES } = require('../libs/roles');
const { getImageUrl } = require('../libs/storage');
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

// Marketplace: productos (y servicios) que publica cualquier rol, con de 1 a 4 imágenes.
// - Ver: todos los usuarios con sesión; los productos de vendedores suspendidos no los ve nadie (quedan en la BD).
// - Editar: solo el vendedor. Borrar: el vendedor o un Administrador. Reglas SOLO en assertCanManageProduct.
// - Contactar al vendedor: reutiliza el chat (getOrCreateConversation con marketplacePostId).

const PRODUCT_ACTIONS = Object.freeze({ EDIT: 'edit', DELETE: 'delete' });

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
  attributes: ['id', 'username', 'is_active'],
  ...(visibleOnly ? { where: { is_active: true }, required: true } : {}),
  include: usersService.userIncludes(),
});
const categoryInclude = () => ({ model: MarketplaceCategory, as: 'category', attributes: ['id', 'name'] });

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
    is_edited: p.updatedAt.getTime() !== p.createdAt.getTime(),
    created_at: p.createdAt,
  };
}

// --- Leer ---

// En el orden del seed (id) → [{ id, name }]
async function listCategories() {
  const rows = await MarketplaceCategory.findAll({ attributes: ['id', 'name'], order: [['id', 'ASC']] });
  return rows.map((c) => ({ id: c.id, name: c.name }));
}

// Producto (modelo, con vendedor y categoría) que user puede ver, o 404
async function getViewableProduct(user, id, { transaction } = {}) {
  const product = await MarketplacePost.findByPk(id, { include: [sellerInclude(), categoryInclude()], transaction });
  if (!product) throw new HttpError(404, 'Producto no encontrado');
  return product;
}

async function formatOne(product) {
  const images = await loadImagesByProduct([product.id]);
  return formatProduct(product, images.get(product.id));
}

// GET /marketplace/:id
async function getProduct(user, id) {
  return formatOne(await getViewableProduct(user, id));
}

// GET /marketplace: filtros ya validados por el controller. Paginación por PÁGINA.
// - Por defecto solo los disponibles; includeSold también los vendidos.
// - sellerMe: los de user, incluidos los vendidos.
// - q: busca en título y descripción (ILIKE, con los comodines escapados).
// Tres consultas: COUNT, la página (vendedor y categoría por join, 1 a 1) y las imágenes de la página.
// → { products, total, page, total_pages }
async function listProducts(user, { q, categoryId, minPrice, maxPrice, sort = PRODUCT_SORTS.RECENT, includeSold = false, sellerMe = false, page = 1, limit } = {}) {
  const size = Math.min(limit || DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
  const where = {};
  if (sellerMe) where.user_id = user.id;
  else if (!includeSold) where.is_available = true;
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
async function deleteProduct(user, id) {
  const product = await MarketplacePost.findByPk(id, { include: [sellerInclude({ visibleOnly: false })] });
  const isAdmin = user.role === ROLES.ADMINISTRADOR;
  if (!product || (!isAdmin && !product.seller.is_active)) throw new HttpError(404, 'Producto no encontrado');
  assertCanManageProduct(user, product, PRODUCT_ACTIONS.DELETE);

  const imageIds = (
    await MarketplaceImage.findAll({ where: { marketplace_post_id: product.id }, attributes: ['image_id'] })
  ).map((row) => row.image_id);
  await product.destroy(); // marketplace_images en cascada; conversations.marketplace_post_id → null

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

// --- Reportes ---

// Para reports.service: el producto que user puede ver → { reportedUserId, snapshot } (título, precio,
// descripción y cuántas imágenes tiene)
async function getReportTarget(user, id) {
  const product = await getViewableProduct(user, id);
  const imagesCount = await MarketplaceImage.count({ where: { marketplace_post_id: product.id } });
  const snapshot = [
    `Producto: ${product.title}`,
    `Precio: ${formatPriceText(toPrice(product.price))}`,
    product.description,
    `[${imagesCount} ${imagesCount === 1 ? 'imagen' : 'imágenes'}]`,
  ]
    .filter(Boolean)
    .join('\n\n');
  return { reportedUserId: product.user_id, snapshot };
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
  getReportTarget,
};
