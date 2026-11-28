const noticesService = require('../service/notices.service');
const { HttpError, asyncHandler } = require('../libs/errors');
const { readPositiveInt, readPagination } = require('../libs/validators');
const { readModeration } = require('../libs/moderation');
const {
  NOTICE_PRIORITIES,
  NOTICE_PRIORITY_LABELS,
  MIN_NOTICE_TITLE,
  MAX_NOTICE_TITLE,
  MAX_NOTICE_CONTENT,
  MAX_NOTICE_SEARCH,
} = require('../libs/notices');

const PRIORITY_VALUES = Object.values(NOTICE_PRIORITIES);

// --- Validaciones ---

function readTitle(value) {
  if (typeof value !== 'string') {
    throw new HttpError(400, 'El título es obligatorio');
  }
  const title = value.trim();
  if (title.length < MIN_NOTICE_TITLE || title.length > MAX_NOTICE_TITLE) {
    throw new HttpError(400, `El título debe tener entre ${MIN_NOTICE_TITLE} y ${MAX_NOTICE_TITLE} caracteres`);
  }
  return title;
}

function readContent(value) {
  const content = typeof value === 'string' ? value.trim() : '';
  if (!content) {
    throw new HttpError(400, 'El contenido es obligatorio');
  }
  if (content.length > MAX_NOTICE_CONTENT) {
    throw new HttpError(400, `El contenido debe tener máximo ${MAX_NOTICE_CONTENT} caracteres`);
  }
  return content;
}

// optional: vacío → undefined (filtro de la lista)
function readPriority(value, { optional = false } = {}) {
  if (optional && (value === undefined || value === '')) return undefined;
  if (!PRIORITY_VALUES.includes(value)) {
    throw new HttpError(400, `La prioridad debe ser ${Object.values(NOTICE_PRIORITY_LABELS).join(', ')} (${PRIORITY_VALUES.join(', ')})`);
  }
  return value;
}

// Búsqueda opcional: con trim; vacía → undefined
function readSearch(value) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    throw new HttpError(400, 'La búsqueda no es válida');
  }
  const q = value.trim();
  if (q.length > MAX_NOTICE_SEARCH) {
    throw new HttpError(400, `La búsqueda debe tener máximo ${MAX_NOTICE_SEARCH} caracteres`);
  }
  return q || undefined;
}

const readId = (req) => readPositiveInt(req.params.id, 'El id');

// --- Handlers ---

// GET /notices?cursor=&limit=&priority=&q= → { notices, nextCursor }
const getNotices = asyncHandler(async (req, res) => {
  res.json(
    await noticesService.getNotices({
      ...readPagination(req.query),
      priority: readPriority(req.query.priority, { optional: true }),
      q: readSearch(req.query.q),
    })
  );
});

// GET /notices/highlighted → { notice } (null si no hay una de prioridad alta reciente)
const getHighlighted = asyncHandler(async (req, res) => {
  res.json({ notice: await noticesService.getHighlighted() });
});

// GET /notices/:id → { notice }
const getNotice = asyncHandler(async (req, res) => {
  res.json({ notice: await noticesService.getNotice(readId(req)) });
});

// POST /notices { title, content, priority? } → 201 { notice }
const createNotice = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const notice = await noticesService.createNotice(req.user, {
    title: readTitle(body.title),
    content: readContent(body.content),
    priority: body.priority === undefined ? NOTICE_PRIORITIES.MEDIUM : readPriority(body.priority),
  });
  res.status(201).json({ notice });
});

// PATCH /notices/:id { title?, content?, priority? } → { notice }
const updateNotice = asyncHandler(async (req, res) => {
  const id = readId(req);
  const body = req.body || {};
  const changes = {};
  if (body.title !== undefined) changes.title = readTitle(body.title);
  if (body.content !== undefined) changes.content = readContent(body.content);
  if (body.priority !== undefined) changes.priority = readPriority(body.priority);
  if (Object.keys(changes).length === 0) {
    throw new HttpError(400, 'No hay cambios: envía title, content o priority');
  }
  res.json({ notice: await noticesService.updateNotice(req.user, id, changes) });
});

// DELETE /notices/:id → 204
// Body opcional { reason_category, message }: obligatorio el motivo si lo borra un moderador que no es el autor
const deleteNotice = asyncHandler(async (req, res) => {
  await noticesService.deleteNotice(req.user, readId(req), readModeration(req.body));
  res.status(204).end();
});

module.exports = { getNotices, getHighlighted, getNotice, createNotice, updateNotice, deleteNotice };
