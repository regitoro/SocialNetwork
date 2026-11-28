const sportsService = require('../service/sports.service');
const { HttpError, asyncHandler } = require('../libs/errors');
const { readPositiveInt, readOptionalPositiveInt, readBoolean } = require('../libs/validators');
const { TIME_REGEX, isValidDate, daysBetween } = require('../libs/calendar');
const {
  SPORT_TYPES,
  VENUE_TYPE_VALUES,
  GAME_STATUS,
  RESERVATION_STATUS,
  GAME_WHEN,
  MAX_SCHEDULE_DAYS,
  MIN_TITLE,
  MAX_TITLE,
  MAX_TEAM,
  MAX_LOCATION,
  MAX_DESCRIPTION,
  MAX_SCORE,
  MIN_COURT_NAME,
  MAX_COURT_NAME,
  MIN_PURPOSE,
  MAX_PURPOSE,
  MIN_REASON,
  MAX_REASON,
} = require('../libs/sports');

// Recibe req, valida el FORMATO de la entrada y llama al service. Las reglas de negocio (permisos, horario de las
// canchas, choques, límites de solicitudes) viven en sports.service.

const GAME_STATUS_VALUES = Object.values(GAME_STATUS);
const RESERVATION_STATUS_VALUES = Object.values(RESERVATION_STATUS);
const GAME_WHEN_VALUES = Object.values(GAME_WHEN);

// --- Validaciones (lanzan 400 con un mensaje claro) ---

function readOneOf(value, values, label, { optional = false } = {}) {
  if (optional && (value === undefined || value === '')) return undefined;
  if (!values.includes(value)) throw new HttpError(400, `${label} debe ser uno de: ${values.join(', ')}`);
  return value;
}

const readSport = (value, options) => readOneOf(value, SPORT_TYPES, 'El deporte', options);

// Texto obligatorio con trim y longitud entre min y max
function readText(value, min, max, label) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length < min || text.length > max) {
    throw new HttpError(400, `${label} debe tener entre ${min} y ${max} caracteres`);
  }
  return text;
}

// Texto opcional con trim; vacío o null → null
function readOptionalText(value, max, label) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw new HttpError(400, `${label} no es válido`);
  const text = value.trim();
  if (text.length > max) throw new HttpError(400, `${label} debe tener máximo ${max} caracteres`);
  return text || null;
}

// Fecha 'YYYY-MM-DD' real. Se queda como TEXTO (nunca new Date()).
function readDate(value, label) {
  if (!isValidDate(value)) throw new HttpError(400, `${label} debe tener el formato AAAA-MM-DD`);
  return value;
}

// Hora 'HH:MM' → 'HH:MM' (la regla de horas exactas y del horario de las canchas la revisa el service)
function readTime(value, label) {
  if (typeof value !== 'string' || !TIME_REGEX.test(value)) {
    throw new HttpError(400, `${label} debe tener el formato HH:MM`);
  }
  return value.slice(0, 5);
}

// Hora de inicio de un partido (obligatoria) → 'HH:MM:00' para la columna TIME
function readGameTime(value) {
  if (value === undefined || value === null || value === '') {
    throw new HttpError(400, 'La hora de inicio del partido es obligatoria');
  }
  return `${readTime(value, 'La hora de inicio')}:00`;
}

// Hora de fin de un partido (solo en cancha; el service decide si es obligatoria): vacía o null → null
function readOptionalGameEndTime(value) {
  if (value === null || value === '') return null;
  return `${readTime(value, 'La hora de fin')}:00`;
}

// Marcador: entero de 0 a MAX_SCORE; vacío o null → null
function readScore(value, label) {
  if (value === undefined || value === null || value === '') return null;
  const score = Number(value);
  if (!Number.isInteger(score) || score < 0 || score > MAX_SCORE) {
    throw new HttpError(400, `${label} debe ser un número entero de 0 a ${MAX_SCORE}`);
  }
  return score;
}

// court_id opcional de un partido: vacío o null → sin cancha
function readOptionalCourtId(value) {
  if (value === null || value === '') return null;
  return readOptionalPositiveInt(value, 'La cancha') ?? null;
}

const readId = (req) => readPositiveInt(req.params.id, 'El id');

// Cómo se lee cada campo de un partido
const GAME_READERS = {
  sport: (v) => readSport(v),
  title: (v) => readText(v, MIN_TITLE, MAX_TITLE, 'El título'),
  home_team: (v) => readText(v, 1, MAX_TEAM, 'El equipo local'),
  away_team: (v) => readText(v, 1, MAX_TEAM, 'El equipo visitante'),
  game_date: (v) => readDate(v, 'La fecha'),
  game_time: (v) => readGameTime(v),
  end_time: (v) => readOptionalGameEndTime(v),
  venue_type: (v) => readOneOf(v, VENUE_TYPE_VALUES, 'El lugar (venue_type)'),
  location: (v) => readOptionalText(v, MAX_LOCATION, 'El lugar'),
  court_id: (v) => readOptionalCourtId(v),
  status: (v) => readOneOf(v, GAME_STATUS_VALUES, 'El estado'),
  home_score: (v) => readScore(v, 'El marcador local'),
  away_score: (v) => readScore(v, 'El marcador visitante'),
  description: (v) => readOptionalText(v, MAX_DESCRIPTION, 'La descripción'),
};
const REQUIRED_GAME_FIELDS = ['sport', 'title', 'home_team', 'away_team', 'game_date', 'game_time'];

// Campos de un partido. El cliente manda la fecha como "date" y la hora como "time" (igual que en las respuestas).
// partial: en PATCH solo se leen los que vienen.
function readGame(body, { partial = false } = {}) {
  const input = { ...body, game_date: body.date, game_time: body.time };
  const data = {};
  for (const [field, read] of Object.entries(GAME_READERS)) {
    if (input[field] === undefined) {
      if (!partial && REQUIRED_GAME_FIELDS.includes(field)) data[field] = read(undefined); // lanza el 400 del campo
      continue;
    }
    data[field] = read(input[field]);
  }
  if (partial && Object.keys(data).length === 0) throw new HttpError(400, 'No hay cambios');
  return data;
}

// ?from=&to= obligatorios, from <= to y máximo MAX_SCHEDULE_DAYS días (contando los dos)
function readScheduleRange(query) {
  const from = readDate(query.from, 'from');
  const to = readDate(query.to, 'to');
  if (to < from) throw new HttpError(400, 'from no puede ser posterior a to');
  if (daysBetween(from, to) + 1 > MAX_SCHEDULE_DAYS) {
    throw new HttpError(400, `El rango debe ser de máximo ${MAX_SCHEDULE_DAYS} días`);
  }
  return { from, to };
}

const readPage = (query) => ({
  page: readOptionalPositiveInt(query.page, 'La página') ?? 1,
  limit: readOptionalPositiveInt(query.limit, 'El límite'),
});

// --- Partidos ---

// GET /sports/games?sport=&when=upcoming|results&page=&limit= → { games, total, page, total_pages }
const listGames = asyncHandler(async (req, res) => {
  const { query } = req;
  res.json(
    await sportsService.listGames(req.user, {
      sport: readSport(query.sport, { optional: true }),
      when: readOneOf(query.when, GAME_WHEN_VALUES, 'when', { optional: true }),
      ...readPage(query),
    })
  );
});

// GET /sports/games/:id → { game }
const getGame = asyncHandler(async (req, res) => {
  res.json({ game: await sportsService.getGame(req.user, readId(req)) });
});

// POST /sports/games { sport, title, home_team, away_team, date, time, venue_type?, court_id?, end_time?, location?,
// status?, home_score?, away_score?, description? } → 201 { game }. venue_type por defecto: court (con court_id y
// end_time obligatorios); las reglas de cada lugar las revisa el service (normalizeVenue).
const createGame = asyncHandler(async (req, res) => {
  res.status(201).json({ game: await sportsService.createGame(req.user, readGame(req.body || {})) });
});

// PATCH /sports/games/:id (solo lo que cambió; cargar resultado = { status: 'finished', home_score, away_score })
const updateGame = asyncHandler(async (req, res) => {
  const changes = readGame(req.body || {}, { partial: true });
  res.json({ game: await sportsService.updateGame(req.user, readId(req), changes) });
});

const deleteGame = asyncHandler(async (req, res) => {
  await sportsService.deleteGame(req.user, readId(req));
  res.status(204).end();
});

// --- Canchas ---

// GET /sports/courts?include_inactive=true (las inactivas, solo para los responsables) → { courts }
const listCourts = asyncHandler(async (req, res) => {
  const includeInactive = ['true', '1'].includes(req.query.include_inactive);
  res.json(await sportsService.listCourts(req.user, { includeInactive }));
});

// POST /sports/courts { name, sport } → 201 { court }
const createCourt = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const court = await sportsService.createCourt(req.user, {
    name: readText(body.name, MIN_COURT_NAME, MAX_COURT_NAME, 'El nombre'),
    sport: readSport(body.sport),
  });
  res.status(201).json({ court });
});

// PATCH /sports/courts/:id { name?, sport?, is_active? } → { court }
const updateCourt = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const changes = {};
  if (body.name !== undefined) changes.name = readText(body.name, MIN_COURT_NAME, MAX_COURT_NAME, 'El nombre');
  if (body.sport !== undefined) changes.sport = readSport(body.sport);
  if (body.is_active !== undefined) changes.is_active = readBoolean(body.is_active, 'is_active');
  if (Object.keys(changes).length === 0) throw new HttpError(400, 'No hay cambios');
  res.json({ court: await sportsService.updateCourt(req.user, readId(req), changes) });
});

const deleteCourt = asyncHandler(async (req, res) => {
  await sportsService.deleteCourt(req.user, readId(req));
  res.status(204).end();
});

// GET /sports/courts/:id/schedule?from=&to= (máximo 14 días) → { court, from, to, approved, my_pending }
const getCourtSchedule = asyncHandler(async (req, res) => {
  res.json(await sportsService.getCourtSchedule(req.user, readId(req), readScheduleRange(req.query)));
});

// --- Apartados ---

// POST /sports/reservations { court_id, date, start_time, end_time, purpose } → 201 { reservation }
const createReservation = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const reservation = await sportsService.createReservation(req.user, {
    court_id: readPositiveInt(body.court_id, 'La cancha'),
    date: readDate(body.date, 'La fecha'),
    start: readTime(body.start_time, 'La hora de inicio'),
    end: readTime(body.end_time, 'La hora de fin'),
    purpose: readText(body.purpose, MIN_PURPOSE, MAX_PURPOSE, 'El propósito'),
  });
  res.status(201).json({ reservation });
});

// GET /sports/reservations/mine?status= → { reservations }
const listMyReservations = asyncHandler(async (req, res) => {
  const status = readOneOf(req.query.status, RESERVATION_STATUS_VALUES, 'El estado', { optional: true });
  res.json(await sportsService.listMyReservations(req.user, { status }));
});

// GET /sports/reservations?status=pending&court_id=&page=&limit= (responsables) → { reservations, total, page, total_pages }
const listReservations = asyncHandler(async (req, res) => {
  const { query } = req;
  res.json(
    await sportsService.listReservations(req.user, {
      status: readOneOf(query.status, RESERVATION_STATUS_VALUES, 'El estado', { optional: true }),
      courtId: readOptionalPositiveInt(query.court_id, 'La cancha'),
      ...readPage(query),
    })
  );
});

// GET /sports/reservations/:id (el solicitante o un responsable; si no, 404) → { reservation } con el detalle
const getReservation = asyncHandler(async (req, res) => {
  res.json({ reservation: await sportsService.getReservation(req.user, readId(req)) });
});

// GET /sports/reservations/pending-count (responsables) → { pending_count }
const getPendingCount = asyncHandler(async (req, res) => {
  res.json(await sportsService.getPendingCount(req.user));
});

// PATCH /sports/reservations/:id/approve → { reservation }
const approveReservation = asyncHandler(async (req, res) => {
  res.json({ reservation: await sportsService.approveReservation(req.user, readId(req)) });
});

// PATCH /sports/reservations/:id/reject { rejection_reason } → { reservation }
const rejectReservation = asyncHandler(async (req, res) => {
  const reason = readText((req.body || {}).rejection_reason, MIN_REASON, MAX_REASON, 'El motivo del rechazo');
  res.json({ reservation: await sportsService.rejectReservation(req.user, readId(req), reason) });
});

// PATCH /sports/reservations/:id/cancel { reason? } (obligatorio si un responsable cancela uno ajeno) → { reservation }
const cancelReservation = asyncHandler(async (req, res) => {
  const reason = readOptionalText((req.body || {}).reason, MAX_REASON, 'El motivo');
  if (reason && reason.length < MIN_REASON) {
    throw new HttpError(400, `El motivo debe tener entre ${MIN_REASON} y ${MAX_REASON} caracteres`);
  }
  res.json({ reservation: await sportsService.cancelReservation(req.user, readId(req), reason) });
});

module.exports = {
  listGames,
  getGame,
  createGame,
  updateGame,
  deleteGame,
  listCourts,
  createCourt,
  updateCourt,
  deleteCourt,
  getCourtSchedule,
  createReservation,
  listMyReservations,
  listReservations,
  getReservation,
  getPendingCount,
  approveReservation,
  rejectReservation,
  cancelReservation,
};
