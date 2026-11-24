const calendarService = require('../service/calendar.service');
const { HttpError, asyncHandler } = require('../libs/errors');
const { readPositiveInt, readOptionalPositiveInt, readBoolean } = require('../libs/validators');
const {
  MIN_TITLE,
  MAX_TITLE,
  MAX_DESCRIPTION,
  MAX_LOCATION,
  MAX_CATEGORY_NAME,
  MAX_RANGE_DAYS,
  DEFAULT_UPCOMING_DAYS,
  MAX_UPCOMING_DAYS,
  TIME_REGEX,
  CATEGORY_COLORS,
  TASK_COLORS,
  isValidDate,
  today,
  addDays,
  daysBetween,
} = require('../libs/calendar');

// --- Validaciones (lanzan 400 con un mensaje claro) ---

function readTitle(value) {
  const title = typeof value === 'string' ? value.trim() : '';
  if (title.length < MIN_TITLE || title.length > MAX_TITLE) {
    throw new HttpError(400, `El título debe tener entre ${MIN_TITLE} y ${MAX_TITLE} caracteres`);
  }
  return title;
}

// Texto opcional con trim; vacío o null → null
function readOptionalText(value, max, label) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw new HttpError(400, `${label} no es válido`);
  const text = value.trim();
  if (text.length > max) throw new HttpError(400, `${label} debe tener máximo ${max} caracteres`);
  return text || null;
}

// Fecha 'YYYY-MM-DD' real. Se queda como TEXTO (nunca new Date()). optional: vacío o null → null.
function readDate(value, label, { optional = false } = {}) {
  if (optional && (value === undefined || value === null || value === '')) return null;
  if (!isValidDate(value)) throw new HttpError(400, `${label} debe tener el formato AAAA-MM-DD`);
  return value;
}

// Hora 'HH:MM' (opcional; vacía o null = todo el día) → 'HH:MM:00' para la columna TIME
function readTime(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !TIME_REGEX.test(value)) {
    throw new HttpError(400, 'La hora debe tener el formato HH:MM (de 00:00 a 23:59)');
  }
  return `${value.slice(0, 5)}:00`;
}

// category_id opcional: vacío o null → sin categoría
function readCategoryId(value) {
  if (value === null || value === '') return null;
  return readOptionalPositiveInt(value, 'La categoría') ?? null;
}

// ?from=&to= obligatorios, from <= to y máximo MAX_RANGE_DAYS días
function readRange(query) {
  const from = readDate(query.from, 'from');
  const to = readDate(query.to, 'to');
  if (to < from) throw new HttpError(400, 'from no puede ser posterior a to');
  if (daysBetween(from, to) > MAX_RANGE_DAYS) {
    throw new HttpError(400, `El rango debe ser de máximo ${MAX_RANGE_DAYS} días`);
  }
  return { from, to };
}

// La fecha de fin (opcional) debe ser >= la de inicio; si es el mismo día, no hace falta (null)
function readEndDate(value, start) {
  const end = readDate(value, 'La fecha de fin', { optional: true });
  if (end && end < start) throw new HttpError(400, 'La fecha de fin no puede ser anterior a la fecha de inicio');
  return end === start ? null : end;
}

function readCategoryName(value) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (name.length < 2 || name.length > MAX_CATEGORY_NAME) {
    throw new HttpError(400, `El nombre debe tener entre 2 y ${MAX_CATEGORY_NAME} caracteres`);
  }
  return name;
}

// Color de una paleta (CATEGORY_COLORS o TASK_COLORS; las paletas no comparten colores). Se compara y se guarda en
// mayúsculas. label: para el mensaje ("las categorías", "las tareas").
function readPaletteColor(value, palette, label) {
  const color = typeof value === 'string' ? value.toUpperCase() : '';
  if (!palette.includes(color)) throw new HttpError(400, `El color no es válido para ${label}`);
  return color;
}

const readCategoryColor = (value) => readPaletteColor(value, CATEGORY_COLORS, 'las categorías');
const readTaskColor = (value) => readPaletteColor(value, TASK_COLORS, 'las tareas');

const readId = (req) => readPositiveInt(req.params.id, 'El id');

// --- Calendario personal ---

// GET /calendar?from=&to= → { items }
const getCalendar = asyncHandler(async (req, res) => {
  res.json(await calendarService.getCalendar(req.user, readRange(req.query)));
});

// GET /calendar/upcoming?days=7 → { items }
const getUpcoming = asyncHandler(async (req, res) => {
  const days = readOptionalPositiveInt(req.query.days, 'days') ?? DEFAULT_UPCOMING_DAYS;
  if (days > MAX_UPCOMING_DAYS) throw new HttpError(400, `days debe ser de máximo ${MAX_UPCOMING_DAYS}`);
  res.json(await calendarService.getUpcoming(req.user, days));
});

// --- Eventos ---

// GET /calendar/events?from=&to=&category_id=&group_id= → { events }
// Sin from y to: desde hoy y los siguientes MAX_RANGE_DAYS días (para explorar los próximos eventos escolares).
const listEvents = asyncHandler(async (req, res) => {
  const { query } = req;
  const range =
    query.from === undefined && query.to === undefined
      ? { from: today(), to: addDays(today(), MAX_RANGE_DAYS) }
      : readRange(query);
  res.json(
    await calendarService.listEvents(req.user, {
      ...range,
      categoryId: readOptionalPositiveInt(query.category_id, 'La categoría'),
      groupId: readOptionalPositiveInt(query.group_id, 'El grupo'),
    })
  );
});

// GET /calendar/events/:id → { event }
const getEvent = asyncHandler(async (req, res) => {
  res.json({ event: await calendarService.getEvent(req.user, readId(req)) });
});

// POST /calendar/events { title, description?, event_date, end_date?, event_time?, location?, category_id?, group_id? }
// → 201 { event }
const createEvent = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const eventDate = readDate(body.event_date, 'La fecha');
  const event = await calendarService.createEvent(req.user, {
    title: readTitle(body.title),
    description: readOptionalText(body.description, MAX_DESCRIPTION, 'La descripción'),
    event_date: eventDate,
    end_date: readEndDate(body.end_date, eventDate),
    event_time: readTime(body.event_time),
    location: readOptionalText(body.location, MAX_LOCATION, 'El lugar'),
    category_id: readCategoryId(body.category_id),
    group_id: readOptionalPositiveInt(body.group_id, 'El grupo') ?? null,
  });
  res.status(201).json({ event });
});

// PATCH /calendar/events/:id (solo lo que cambió; el grupo no se puede cambiar) → { event }
const updateEvent = asyncHandler(async (req, res) => {
  const id = readId(req);
  const body = req.body || {};
  if (body.group_id !== undefined) throw new HttpError(400, 'El grupo de un evento no se puede cambiar');
  const changes = {};
  if (body.title !== undefined) changes.title = readTitle(body.title);
  if (body.description !== undefined) changes.description = readOptionalText(body.description, MAX_DESCRIPTION, 'La descripción');
  if (body.event_date !== undefined) changes.event_date = readDate(body.event_date, 'La fecha');
  // La fecha de fin se compara con la de inicio final en el service (puede que solo cambie una de las dos)
  if (body.end_date !== undefined) changes.end_date = readDate(body.end_date, 'La fecha de fin', { optional: true });
  if (body.event_time !== undefined) changes.event_time = readTime(body.event_time);
  if (body.location !== undefined) changes.location = readOptionalText(body.location, MAX_LOCATION, 'El lugar');
  if (body.category_id !== undefined) changes.category_id = readCategoryId(body.category_id);
  if (Object.keys(changes).length === 0) throw new HttpError(400, 'No hay cambios que guardar');
  res.json({ event: await calendarService.updateEvent(req.user, id, changes) });
});

// DELETE /calendar/events/:id → 204
const deleteEvent = asyncHandler(async (req, res) => {
  await calendarService.deleteEvent(req.user, readId(req));
  res.status(204).end();
});

// POST /calendar/events/:id/add → 201 { added: true }
const addToCalendar = asyncHandler(async (req, res) => {
  res.status(201).json(await calendarService.addToCalendar(req.user, readId(req)));
});

// DELETE /calendar/events/:id/add → { added: false }
const removeFromCalendar = asyncHandler(async (req, res) => {
  res.json(await calendarService.removeFromCalendar(req.user, readId(req)));
});

// --- Tareas ---

// POST /calendar/tasks { title, event_date, color? } → 201 { task }  (sin color: DEFAULT_TASK_COLOR)
const createTask = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const task = await calendarService.createTask(req.user, {
    title: readTitle(body.title),
    event_date: readDate(body.event_date, 'La fecha'),
    color: body.color === undefined ? undefined : readTaskColor(body.color),
  });
  res.status(201).json({ task });
});

// PATCH /calendar/tasks/:id { title?, event_date?, color?, is_completed? } → { task }
const updateTask = asyncHandler(async (req, res) => {
  const id = readId(req);
  const body = req.body || {};
  const changes = {};
  if (body.title !== undefined) changes.title = readTitle(body.title);
  if (body.event_date !== undefined) changes.event_date = readDate(body.event_date, 'La fecha');
  if (body.color !== undefined) changes.color = readTaskColor(body.color);
  if (body.is_completed !== undefined) changes.is_completed = readBoolean(body.is_completed, 'is_completed');
  if (Object.keys(changes).length === 0) throw new HttpError(400, 'No hay cambios que guardar');
  res.json({ task: await calendarService.updateTask(req.user, id, changes) });
});

// DELETE /calendar/tasks/:id → 204
const deleteTask = asyncHandler(async (req, res) => {
  await calendarService.deleteTask(req.user, readId(req));
  res.status(204).end();
});

// --- Colores ---

// GET /calendar/colors → { category_colors, default_category_color, task_colors, default_task_color,
//                          group_event_color, names }
const getColors = (req, res) => {
  res.json(calendarService.getColors());
};

// --- Categorías ---

// GET /calendar/categories → { categories }
const listCategories = asyncHandler(async (req, res) => {
  res.json({ categories: await calendarService.listCategories() });
});

// POST /calendar/categories { name, color? } → 201 { category }  (color: uno de CATEGORY_COLORS)
const createCategory = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const category = await calendarService.createCategory(req.user, {
    name: readCategoryName(body.name),
    color: body.color === undefined ? undefined : readCategoryColor(body.color),
  });
  res.status(201).json({ category });
});

// PATCH /calendar/categories/:id { name?, color? } → { category }
const updateCategory = asyncHandler(async (req, res) => {
  const id = readId(req);
  const body = req.body || {};
  const changes = {};
  if (body.name !== undefined) changes.name = readCategoryName(body.name);
  if (body.color !== undefined) changes.color = readCategoryColor(body.color);
  if (Object.keys(changes).length === 0) throw new HttpError(400, 'No hay cambios que guardar');
  res.json({ category: await calendarService.updateCategory(req.user, id, changes) });
});

// DELETE /calendar/categories/:id → 204 (sus eventos quedan sin categoría)
const deleteCategory = asyncHandler(async (req, res) => {
  await calendarService.deleteCategory(req.user, readId(req));
  res.status(204).end();
});

module.exports = {
  getCalendar,
  getUpcoming,
  listEvents,
  getEvent,
  createEvent,
  updateEvent,
  deleteEvent,
  addToCalendar,
  removeFromCalendar,
  createTask,
  updateTask,
  deleteTask,
  getColors,
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
};
