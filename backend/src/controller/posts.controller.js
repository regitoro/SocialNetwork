const postsService = require('../service/posts.service');
const { HttpError, asyncHandler } = require('../libs/errors');

const { MAX_POST_CONTENT, MAX_COMMENT_CONTENT } = postsService;

// --- Validaciones reutilizables (lanzan 400 si algo está mal) ---

// Entero positivo (ids de la URL, cursor, limit, level_id)
function readPositiveInt(value, label) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1) {
    throw new HttpError(400, `${label} no es válido`);
  }
  return number;
}

// Igual que readPositiveInt, pero si no viene devuelve undefined
function readOptionalPositiveInt(value, label) {
  if (value === undefined || value === null || value === '') return undefined;
  return readPositiveInt(value, label);
}

// ?cursor=&limit= (el service aplica el límite por defecto y el máximo)
function readPagination(query) {
  return {
    cursor: readOptionalPositiveInt(query.cursor, 'El cursor'),
    limit: readOptionalPositiveInt(query.limit, 'El límite'),
  };
}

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

// --- Handlers ---

// Solo los niveles que puede usar el rol del usuario → { levels, default_level }
const getLevels = asyncHandler(async (req, res) => {
  const result = await postsService.getLevels(req.user);
  res.json(result);
});

const getFeed = asyncHandler(async (req, res) => {
  const result = await postsService.getFeed(req.user.id, readPagination(req.query));
  res.json(result);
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

const deletePost = asyncHandler(async (req, res) => {
  await postsService.deletePost(req.user, readPositiveInt(req.params.id, 'El id'));
  res.status(204).end();
});

const toggleLike = asyncHandler(async (req, res) => {
  const result = await postsService.toggleLike(req.user.id, readPositiveInt(req.params.id, 'El id'));
  res.json(result);
});

const getComments = asyncHandler(async (req, res) => {
  const result = await postsService.getComments(
    req.user.id,
    readPositiveInt(req.params.id, 'El id'),
    readPagination(req.query)
  );
  res.json(result);
});

const addComment = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const result = await postsService.addComment(
    req.user.id,
    readPositiveInt(req.params.id, 'El id'),
    readContent(body.content, MAX_COMMENT_CONTENT)
  );
  res.status(201).json(result); // { comment, comments_count }
});

// 200 con el contador real (no 204) para que el frontend lo actualice, igual que toggleLike
const deleteComment = asyncHandler(async (req, res) => {
  const result = await postsService.deleteComment(
    req.user,
    readPositiveInt(req.params.commentId, 'El id')
  );
  res.json(result); // { comments_count }
});

module.exports = {
  getLevels,
  getFeed,
  createPost,
  updatePost,
  deletePost,
  toggleLike,
  getComments,
  addComment,
  deleteComment,
};
