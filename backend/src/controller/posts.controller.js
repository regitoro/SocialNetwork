const postsService = require('../service/posts.service');
const { HttpError, asyncHandler } = require('../libs/errors');
const { readPositiveInt, readOptionalPositiveInt, readPagination } = require('../libs/validators');
const { readModeration } = require('../libs/moderation');

const { MAX_POST_CONTENT, MAX_COMMENT_CONTENT, FEED_FILTERS } = postsService;
const FEED_FILTER_VALUES = Object.values(FEED_FILTERS);

// --- Validaciones reutilizables (lanzan 400 si algo está mal) ---

function readContent(value, max) {
  const content = typeof value === 'string' ? value.trim() : '';
  if (!content) {
    throw new HttpError(400, 'El contenido es obligatorio');
  }
  if (content.length > max) {
    throw new HttpError(400, `El contenido debe tener máximo ${max} caracteres`);
  }
  return content;
}

// Texto opcional de un post: vacío o solo espacios → null (el service exige texto o imágenes)
function readOptionalContent(value, max) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') {
    throw new HttpError(400, 'El contenido debe ser texto');
  }
  const content = value.trim();
  if (!content) return null;
  if (content.length > max) {
    throw new HttpError(400, `El contenido debe tener máximo ${max} caracteres`);
  }
  return content;
}

// ?filter= del feed: all (por defecto), friends u official. Otro valor → 400.
function readFeedFilter(value) {
  if (value === undefined || value === '') return FEED_FILTERS.ALL;
  if (!FEED_FILTER_VALUES.includes(value)) {
    throw new HttpError(400, `El filtro debe ser uno de: ${FEED_FILTER_VALUES.join(', ')}`);
  }
  return value;
}

// --- Handlers ---

// Solo los niveles que puede usar el rol del usuario → { levels, default_level }
const getLevels = asyncHandler(async (req, res) => {
  const result = await postsService.getLevels(req.user);
  res.json(result);
});

// GET /posts?cursor=&limit=&filter=all|friends|official → { posts, nextCursor }
const getFeed = asyncHandler(async (req, res) => {
  const filter = readFeedFilter(req.query.filter);
  const result = await postsService.getPosts(req.user, { ...readPagination(req.query), filter });
  res.json(result);
});

// Una publicación (404 si no existe o no se puede ver) → { post }
const getPost = asyncHandler(async (req, res) => {
  const post = await postsService.getPost(req.user, readPositiveInt(req.params.id, 'El id'));
  res.json({ post });
});

// multipart/form-data: content, level_id e images (los archivos ya los validó uploadImages → req.files)
const createPost = asyncHandler(async (req, res) => {
  const body = req.body || {};
  // Se pasa el usuario completo: el service revisa si su rol puede usar el nivel
  const post = await postsService.createPost(req.user, {
    content: readOptionalContent(body.content, MAX_POST_CONTENT),
    level_id: readOptionalPositiveInt(body.level_id, 'El nivel'),
    files: req.files || [],
  });
  res.status(201).json({ post });
});

// --- Publicaciones de grupo (rutas en groups.router: /groups/:id/posts) ---
// Reutilizan getPosts y createPost con groupId; los permisos del grupo los revisa posts.service.

// GET /groups/:id/posts?cursor=&limit= → { posts, nextCursor }
const getGroupPosts = asyncHandler(async (req, res) => {
  const groupId = readPositiveInt(req.params.id, 'El id del grupo');
  res.json(await postsService.getPosts(req.user, { ...readPagination(req.query), groupId }));
});

// POST /groups/:id/posts (multipart: content e images; el nivel no se usa) → 201 { post }
const createGroupPost = asyncHandler(async (req, res) => {
  const groupId = readPositiveInt(req.params.id, 'El id del grupo');
  const post = await postsService.createPost(req.user, {
    content: readOptionalContent((req.body || {}).content, MAX_POST_CONTENT),
    groupId,
    files: req.files || [],
  });
  res.status(201).json({ post });
});

const updatePost = asyncHandler(async (req, res) => {
  const body = req.body || {};
  if (body.content === undefined && body.level_id === undefined) {
    throw new HttpError(400, 'No hay cambios que guardar');
  }
  const post = await postsService.updatePost(req.user, readPositiveInt(req.params.id, 'El id'), {
    // "" o null = quitar el texto (el service lo permite solo si el post tiene imágenes)
    content: body.content === undefined ? undefined : readOptionalContent(body.content, MAX_POST_CONTENT),
    level_id: readOptionalPositiveInt(body.level_id, 'El nivel'),
  });
  res.json({ post });
});

// Body opcional { reason_category, message }: obligatorio el motivo si lo borra un moderador que no es el autor
// (Administrador o admin del grupo); el autor recibe el aviso content_removed.
const deletePost = asyncHandler(async (req, res) => {
  await postsService.deletePost(req.user, readPositiveInt(req.params.id, 'El id'), readModeration(req.body));
  res.status(204).end();
});

const toggleLike = asyncHandler(async (req, res) => {
  const result = await postsService.toggleLike(req.user, readPositiveInt(req.params.id, 'El id'));
  res.json(result);
});

const getComments = asyncHandler(async (req, res) => {
  const result = await postsService.getComments(
    req.user,
    readPositiveInt(req.params.id, 'El id'),
    readPagination(req.query)
  );
  res.json(result);
});

const addComment = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const result = await postsService.addComment(
    req.user,
    readPositiveInt(req.params.id, 'El id'),
    readContent(body.content, MAX_COMMENT_CONTENT),
    readOptionalPositiveInt(body.parent_id, 'parent_id') // responder a un comentario (opcional)
  );
  res.status(201).json(result); // { comment, comments_count }
});

// GET /posts/comments/:commentId/replies?cursor=&limit= → { replies, nextCursor }
const getReplies = asyncHandler(async (req, res) => {
  const result = await postsService.getReplies(
    req.user,
    readPositiveInt(req.params.commentId, 'El id'),
    readPagination(req.query)
  );
  res.json(result);
});

// 200 con el contador real (no 204) para que el frontend lo actualice, igual que toggleLike
// Body opcional { reason_category, message }: obligatorio el motivo si lo borra un moderador que no es el autor
// (Administrador; no el autor del post).
const deleteComment = asyncHandler(async (req, res) => {
  const result = await postsService.deleteComment(
    req.user,
    readPositiveInt(req.params.commentId, 'El id'),
    readModeration(req.body)
  );
  res.json(result); // { comments_count }
});

module.exports = {
  getLevels,
  getFeed,
  getPost,
  createPost,
  updatePost,
  deletePost,
  toggleLike,
  getComments,
  getReplies,
  addComment,
  deleteComment,
  getGroupPosts,
  createGroupPost,
};
