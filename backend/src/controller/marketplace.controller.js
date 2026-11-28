const marketplaceService = require('../service/marketplace.service');
const { HttpError, asyncHandler } = require('../libs/errors');
const { readPositiveInt, readOptionalPositiveInt, readPagination } = require('../libs/validators');
const { MIN_TITLE, MAX_TITLE, MAX_DESCRIPTION, MAX_PRICE, MAX_COMMENT, PRODUCT_SORTS } = require('../libs/marketplace');
const { readModeration } = require('../libs/moderation');

// --- Validaciones (lanzan 400 con un mensaje claro) ---
// POST /marketplace llega como multipart/form-data: todos los campos vienen como TEXTO ('150.50', 'true').

function readTitle(value) {
  const title = typeof value === 'string' ? value.trim() : '';
  if (title.length < MIN_TITLE || title.length > MAX_TITLE) {
    throw new HttpError(400, `El título debe tener entre ${MIN_TITLE} y ${MAX_TITLE} caracteres`);
  }
  return title;
}

// Opcional, con trim; vacío o null → null. Los saltos de línea se guardan como \n (en multipart/form-data el
// navegador los manda como \r\n).
function readDescription(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw new HttpError(400, 'La descripción no es válida');
  const description = value.replace(/\r\n?/g, '\n').trim();
  if (description.length > MAX_DESCRIPTION) {
    throw new HttpError(400, `La descripción debe tener máximo ${MAX_DESCRIPTION} caracteres`);
  }
  return description || null;
}

// Número (o texto con un número) de 0 a MAX_PRICE, con máximo 2 decimales. label: para el mensaje.
function readPrice(value, label = 'El precio') {
  const text = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : '';
  if (!/^\d+(\.\d{1,2})?$/.test(text)) {
    throw new HttpError(400, `${label} debe ser un número de 0 en adelante, con máximo 2 decimales`);
  }
  const price = Number(text);
  if (price > MAX_PRICE) throw new HttpError(400, `${label} debe ser de máximo ${MAX_PRICE.toLocaleString('es-MX')}`);
  return price;
}

const readOptionalPrice = (value, label) => (value === undefined || value === '' ? undefined : readPrice(value, label));

// true/false como booleano (JSON) o como texto (query string)
function readFlag(value, label) {
  if (value === undefined || value === '') return false;
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  throw new HttpError(400, `${label} debe ser true o false`);
}

// Pregunta al vendedor: con trim, de 1 a MAX_COMMENT caracteres
function readComment(value) {
  const content = typeof value === 'string' ? value.trim() : '';
  if (!content) throw new HttpError(400, 'El comentario no puede estar vacío');
  if (content.length > MAX_COMMENT) throw new HttpError(400, `El comentario debe tener máximo ${MAX_COMMENT} caracteres`);
  return content;
}

const readCategoryId = (value) => readPositiveInt(value, 'La categoría');
const readId = (req) => readPositiveInt(req.params.id, 'El id');

// --- Handlers ---

// GET /marketplace/categories → { categories }
const listCategories = asyncHandler(async (req, res) => {
  res.json({ categories: await marketplaceService.listCategories() });
});

// GET /marketplace?q=&category_id=&min_price=&max_price=&sort=&include_sold=&seller=me&liked=me&page=&limit=
// → { products, total, page, total_pages }
const listProducts = asyncHandler(async (req, res) => {
  const { query } = req;
  const sort = query.sort || PRODUCT_SORTS.RECENT;
  if (!Object.values(PRODUCT_SORTS).includes(sort)) throw new HttpError(400, 'El orden no es válido');
  if (query.seller !== undefined && query.seller !== 'me') throw new HttpError(400, 'seller solo acepta "me"');
  if (query.liked !== undefined && query.liked !== 'me') throw new HttpError(400, 'liked solo acepta "me"');
  const minPrice = readOptionalPrice(query.min_price, 'El precio mínimo');
  const maxPrice = readOptionalPrice(query.max_price, 'El precio máximo');
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    throw new HttpError(400, 'El precio mínimo no puede ser mayor que el máximo');
  }
  const q = typeof query.q === 'string' ? query.q.trim().slice(0, MAX_TITLE) : '';

  res.json(
    await marketplaceService.listProducts(req.user, {
      q: q || undefined,
      categoryId: readOptionalPositiveInt(query.category_id, 'La categoría'),
      minPrice,
      maxPrice,
      sort,
      includeSold: readFlag(query.include_sold, 'include_sold'),
      sellerMe: query.seller === 'me',
      likedMe: query.liked === 'me',
      page: readOptionalPositiveInt(query.page, 'La página') ?? 1,
      limit: readOptionalPositiveInt(query.limit, 'El límite'),
    })
  );
});

// GET /marketplace/:id → { product }
const getProduct = asyncHandler(async (req, res) => {
  res.json({ product: await marketplaceService.getProduct(req.user, readId(req)) });
});

// POST /marketplace (multipart/form-data): title, description?, price, category_id e images (1 a 4, ya validadas
// por uploadImages → req.files) → 201 { product }
const createProduct = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const product = await marketplaceService.createProduct(req.user, {
    title: readTitle(body.title),
    description: readDescription(body.description),
    price: readPrice(body.price),
    category_id: readCategoryId(body.category_id),
    files: req.files || [],
  });
  res.status(201).json({ product });
});

// PATCH /marketplace/:id { title?, description?, price?, category_id?, is_available? } (solo lo que cambió)
// → { product }
const updateProduct = asyncHandler(async (req, res) => {
  const id = readId(req);
  const body = req.body || {};
  const changes = {};
  if (body.title !== undefined) changes.title = readTitle(body.title);
  if (body.description !== undefined) changes.description = readDescription(body.description);
  if (body.price !== undefined) changes.price = readPrice(body.price);
  if (body.category_id !== undefined) changes.category_id = readCategoryId(body.category_id);
  if (body.is_available !== undefined) {
    if (typeof body.is_available !== 'boolean') throw new HttpError(400, 'is_available debe ser true o false');
    changes.is_available = body.is_available;
  }
  if (Object.keys(changes).length === 0) throw new HttpError(400, 'No hay cambios que guardar');
  res.json({ product: await marketplaceService.updateProduct(req.user, id, changes) });
});

// DELETE /marketplace/:id → 204
// Body opcional { reason_category, message }: obligatorio el motivo si lo borra un moderador que no es el autor
const deleteProduct = asyncHandler(async (req, res) => {
  await marketplaceService.deleteProduct(req.user, readId(req), readModeration(req.body));
  res.status(204).end();
});

// POST /marketplace/:id/contact → { conversation_id } (crea o reutiliza la conversación con el vendedor)
const contactSeller = asyncHandler(async (req, res) => {
  res.json(await marketplaceService.contactSeller(req.user, readId(req)));
});

// --- "Me interesa" y preguntas al vendedor ---

// POST /marketplace/:id/like → { liked, likes_count } (da o quita el "Me interesa")
const toggleLike = asyncHandler(async (req, res) => {
  res.json(await marketplaceService.toggleLike(req.user, readId(req)));
});

// GET /marketplace/:id/comments?cursor=&limit= → { comments, nextCursor } (del más antiguo al más nuevo)
const getComments = asyncHandler(async (req, res) => {
  res.json(await marketplaceService.getComments(req.user, readId(req), readPagination(req.query)));
});

// POST /marketplace/:id/comments { content, parent_id? } → 201 { comment, comments_count }
const addComment = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const parentId = readOptionalPositiveInt(body.parent_id, 'parent_id'); // responder a una pregunta (opcional)
  res.status(201).json(await marketplaceService.addComment(req.user, readId(req), readComment(body.content), parentId));
});

// GET /marketplace/comments/:commentId/replies?cursor=&limit= → { replies, nextCursor }
const getReplies = asyncHandler(async (req, res) => {
  const commentId = readPositiveInt(req.params.commentId, 'El id del comentario');
  res.json(await marketplaceService.getReplies(req.user, commentId, readPagination(req.query)));
});

// DELETE /marketplace/comments/:commentId → { comments_count }
// Body opcional { reason_category, message }: obligatorio el motivo si lo borra un moderador que no es el autor
// (Administrador; no el vendedor).
const deleteComment = asyncHandler(async (req, res) => {
  const commentId = readPositiveInt(req.params.commentId, 'El id del comentario');
  res.json(await marketplaceService.deleteComment(req.user, commentId, readModeration(req.body)));
});

module.exports = {
  listCategories,
  listProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
  contactSeller,
  toggleLike,
  getComments,
  getReplies,
  addComment,
  deleteComment,
};
