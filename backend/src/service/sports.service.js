const { Op, UniqueConstraintError } = require('sequelize');
const sequelize = require('../libs/sequelize');
const { SportsGame, Court, CourtReservation, User, Role } = require('../models');
const { HttpError } = require('../libs/errors');
const { NOTIFICATION_TYPES, COURT_NOTIFICATION_TYPES } = require('../libs/notificationTypes');
const { emitToUser } = require('../libs/socket');
const { today, currentTime, addDays, formatTime, weekdayOf } = require('../libs/calendar');
const {
  GAME_STATUS,
  RESERVATION_STATUS,
  GAME_WHEN,
  SPORTS_MANAGER_ROLES,
  COURT_DAYS,
  CLOSED_DAY_MESSAGE,
  MAX_ADVANCE_DAYS,
  MAX_PENDING_PER_USER,
  AUTO_REJECT_REASON,
  GAME_AUTO_REJECT_REASON,
  GAME_OVERRIDE_REASON,
  FUTURE_RESULT_MESSAGE,
  VENUE_TYPES,
  MAX_GAME_HOURS,
  MIN_LOCATION,
  MAX_LOCATION,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  SPORTS_EVENTS,
  toMinutes,
  overlaps,
  slotProblem,
  gamePurpose,
  venueLabel,
} = require('../libs/sports');
const notificationsService = require('./notifications.service');
const usersService = require('./users.service');

// Deportes: partidos, canchas y apartados de canchas.
// Un partido en cancha (venue_type = court) de hoy en adelante aparta la cancha solo (syncGameReservation): el
// apartado se mueve, se cancela y se borra con el partido, y no se cancela desde las rutas de apartados.
// Permisos SOLO en canManageSports / assertCanManageSports (partidos, canchas y revisar solicitudes) y
// canCancelReservation / assertCanCancelReservation (cancelar un apartado).
// Fechas y horas: SIEMPRE texto 'YYYY-MM-DD' y 'HH:MM' (ver libs/calendar.js y libs/sports.js). Los choques de
// horario se revisan SOLO con overlaps().

// --- Permisos (las reglas viven solo aquí) ---

// Mensajes del 403 según lo que se intentó hacer
const SPORTS_ACTIONS = Object.freeze({
  GAMES: 'Solo el personal administrativo puede gestionar los partidos',
  COURTS: 'Solo el personal administrativo puede gestionar las canchas',
  REVIEW: 'Solo el personal administrativo puede revisar las solicitudes',
});

// Administrador y Administrativo: crean, editan y borran partidos, gestionan canchas y revisan apartados
function canManageSports(user) {
  return SPORTS_MANAGER_ROLES.includes(user.role);
}

function assertCanManageSports(user, action) {
  if (!canManageSports(user)) throw new HttpError(403, action);
}

// Momento de inicio y fin de un apartado como texto comparable 'YYYY-MM-DD HH:MM'
const startsAt = (r) => `${r.reservation_date} ${formatTime(r.start_time)}`;
const endsAt = (r) => `${r.reservation_date} ${formatTime(r.end_time)}`;
const nowStamp = () => `${today()} ${currentTime()}`;

// ¿user puede cancelar este apartado (pendiente o aprobado)?
// - El solicitante: antes de que empiece.
// - Un responsable (Administrador o Administrativo): antes de que termine (con motivo; lo pide el controller).
function canCancelReservation(user, reservation) {
  if (reservation.game_id) return false; // se cambia desde el partido
  const open = [RESERVATION_STATUS.PENDING, RESERVATION_STATUS.APPROVED].includes(reservation.status);
  if (!open) return false;
  const now = nowStamp();
  if (reservation.user_id === user.id && now < startsAt(reservation)) return true;
  return canManageSports(user) && now < endsAt(reservation);
}

function assertCanCancelReservation(user, reservation) {
  if (canCancelReservation(user, reservation)) return;
  if (reservation.game_id) {
    throw new HttpError(400, 'Este apartado pertenece a un partido; edita o cancela el partido');
  }
  const isOwnerOrManager = reservation.user_id === user.id || canManageSports(user);
  if (!isOwnerOrManager) throw new HttpError(403, 'No puedes cancelar este apartado');
  throw new HttpError(400, 'Este apartado ya no se puede cancelar');
}

// --- Consultas reutilizables ---

const courtInclude = () => ({ model: Court, as: 'court', attributes: ['id', 'name', 'sport', 'is_active'] });
const userInclude = (as) => ({ model: User, as, attributes: ['id', 'username', 'full_name'] });
// Con rol y avatar (formatUserSummary): el solicitante, que se muestra con su foto y enlace al perfil
const requesterInclude = () => ({ model: User, as: 'requester', attributes: ['id', 'username', 'full_name'], include: usersService.userIncludes() });

function pageSize(limit) {
  return Math.min(limit || DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
}

function paged(rows, count, page, size, key, format) {
  return { [key]: rows.map(format), total: count, page, total_pages: Math.max(1, Math.ceil(count / size)) };
}

// Ids de los responsables activos (Administrador y Administrativo aprobados): reciben court_request y el contador
async function findManagerIds({ transaction } = {}) {
  const users = await User.findAll({
    where: { is_active: true, is_approved: true, '$role.name$': SPORTS_MANAGER_ROLES },
    attributes: ['id'],
    include: [{ model: Role, as: 'role', attributes: [] }],
    transaction,
  });
  return users.map((u) => u.id);
}

const countPendingReservations = (where = {}) =>
  CourtReservation.count({ where: { ...where, status: RESERVATION_STATUS.PENDING } });

// Manda a los responsables el contador de solicitudes pendientes (es el mismo para todos). Nunca lanza.
async function emitPendingCount() {
  try {
    const [pending_count, managerIds] = await Promise.all([countPendingReservations(), findManagerIds()]);
    managerIds.forEach((id) => emitToUser(id, SPORTS_EVENTS.PENDING_COUNT, { pending_count }));
  } catch (error) {
    console.error('No se pudo avisar el contador de solicitudes de canchas:', error);
  }
}

// Quita a todos los responsables el aviso court_request de esas solicitudes (ya se resolvieron)
async function removeRequestNotifications(reservationIds, transaction) {
  for (const referenceId of reservationIds) {
    await notificationsService.removeManyByReference(
      { types: [NOTIFICATION_TYPES.COURT_REQUEST], referenceId },
      { transaction }
    );
  }
}

// --- Formatos de respuesta (únicos) ---

function formatCourt(c) {
  return { id: c.id, name: c.name, sport: c.sport, is_active: c.is_active };
}

function formatGame(g, viewer) {
  return {
    id: g.id,
    sport: g.sport,
    title: g.title,
    home_team: g.home_team,
    away_team: g.away_team,
    date: g.game_date, // texto 'YYYY-MM-DD'
    time: formatTime(g.game_time), // 'HH:MM'
    end_time: formatTime(g.end_time), // 'HH:MM' (solo en cancha) o null
    venue_type: g.venue_type,
    court: g.court ? { id: g.court.id, name: g.court.name } : null,
    location: g.location,
    venue_label: venueLabel({ venue_type: g.venue_type, location: g.location, courtName: g.court?.name }),
    status: g.status,
    // Programado con fecha pasada: ya se jugó (o se debió jugar) y nadie cargó el resultado
    result_pending: g.status === GAME_STATUS.SCHEDULED && g.game_date < today(),
    home_score: g.home_score,
    away_score: g.away_score,
    description: g.description,
    creator: g.creator ? { id: g.creator.id, username: g.creator.username, full_name: g.creator.full_name } : null,
    can_edit: canManageSports(viewer),
    created_at: g.createdAt,
  };
}

// Requiere court, requester y reviewer incluidos (reservationIncludes)
function formatReservation(r, viewer) {
  return {
    id: r.id,
    court: r.court ? { id: r.court.id, name: r.court.name, sport: r.court.sport } : null,
    date: r.reservation_date, // texto 'YYYY-MM-DD'
    start_time: formatTime(r.start_time),
    end_time: formatTime(r.end_time),
    purpose: r.purpose,
    status: r.status,
    rejection_reason: r.rejection_reason,
    user: r.requester ? usersService.formatUserSummary(r.requester) : null, // { id, username, full_name, role, avatar_url }
    reviewed_by: r.reviewer ? { id: r.reviewer.id, username: r.reviewer.username, full_name: r.reviewer.full_name } : null,
    reviewed_at: r.reviewed_at,
    game: r.game ? { id: r.game.id, title: r.game.title } : null, // apartado automático de un partido
    can_cancel: canCancelReservation(viewer, r),
    created_at: r.createdAt,
  };
}

const gameRefInclude = () => ({ model: SportsGame, as: 'game', attributes: ['id', 'title'] });
const reservationIncludes = () => [courtInclude(), requesterInclude(), userInclude('reviewer'), gameRefInclude()];

// =====================================================================================
// Partidos
// =====================================================================================

const gameIncludes = () => [
  { model: Court, as: 'court', attributes: ['id', 'name'] },
  userInclude('creator'),
];

// Lista por página. Las dos listas no se repiten y juntas cubren todos los partidos:
// - upcoming: programados con fecha de hoy en adelante (fecha ascendente).
// - results: terminados, cancelados y programados con fecha pasada (estos con result_pending), fecha descendente.
async function listGames(viewer, { sport, when = GAME_WHEN.UPCOMING, page = 1, limit }) {
  const size = pageSize(limit);
  const day = today();
  const where =
    when === GAME_WHEN.RESULTS
      ? { [Op.or]: [{ status: { [Op.ne]: GAME_STATUS.SCHEDULED } }, { game_date: { [Op.lt]: day } }] }
      : { status: GAME_STATUS.SCHEDULED, game_date: { [Op.gte]: day } };
  if (sport) where.sport = sport;
  const direction = when === GAME_WHEN.RESULTS ? 'DESC' : 'ASC';

  const { rows, count } = await SportsGame.findAndCountAll({
    where,
    include: gameIncludes(),
    // Sin hora (todo el día) va primero en cada día
    order: [
      ['game_date', direction],
      ['game_time', direction],
      ['id', direction],
    ],
    limit: size,
    offset: (page - 1) * size,
  });
  return paged(rows, count, page, size, 'games', (g) => formatGame(g, viewer));
}

async function findGame(id) {
  const game = await SportsGame.findByPk(id, { include: gameIncludes() });
  if (!game) throw new HttpError(404, 'Partido no encontrado');
  return game;
}

async function getGame(viewer, id) {
  return formatGame(await findGame(id), viewer);
}

// court_id (si viene) debe ser de una cancha existente (activa o no: un partido ya jugado puede ser de una cancha que
// después se desactivó; para apartarla, syncGameReservation exige que esté activa)
async function assertCourtExists(courtId) {
  if (courtId && !(await Court.findByPk(courtId, { attributes: ['id'] }))) {
    throw new HttpError(400, 'La cancha no existe');
  }
}

// Reglas del lugar (venue_type). Lo que no corresponde al tipo se guarda como null. → los campos del lugar normalizados
// - court: court_id y end_time obligatorios; horas exactas dentro de COURT_HOURS, de lunes a sábado y de 1 a
//   MAX_GAME_HOURS horas (assertCourtSlot, la misma regla de las solicitudes con otra duración máxima).
// - auditorium: sin court_id ni location. - uvaq_other: location obligatorio. - external: location opcional.
function normalizeVenue(data) {
  const venue = { venue_type: data.venue_type, court_id: null, location: null, end_time: null };
  switch (data.venue_type) {
    case VENUE_TYPES.COURT.value: {
      if (!data.court_id) throw new HttpError(400, 'Elige la cancha donde se juega el partido');
      if (!data.end_time) throw new HttpError(400, 'La hora de fin es obligatoria cuando el partido es en una cancha');
      assertCourtSlot(data.game_date, formatTime(data.game_time), formatTime(data.end_time), {
        maxHours: MAX_GAME_HOURS,
        subject: 'El partido',
      });
      return { ...venue, court_id: data.court_id, end_time: data.end_time };
    }
    case VENUE_TYPES.UVAQ_OTHER.value:
      if (!data.location || data.location.length < MIN_LOCATION) {
        throw new HttpError(400, `Indica dónde se juega (de ${MIN_LOCATION} a ${MAX_LOCATION} caracteres)`);
      }
      return { ...venue, location: data.location };
    case VENUE_TYPES.EXTERNAL.value:
      return { ...venue, location: data.location || null };
    default: // auditorium
      return venue;
  }
}

// Marcador según el estado: terminado → los dos marcadores son obligatorios y la fecha debe ser de hoy o anterior
// (no se carga el resultado de un partido que no se ha jugado; crear uno con fecha pasada y su marcador sí se
// permite); si no, se borran. Cancelar se permite siempre.
// La hora de inicio es obligatoria, los equipos deben ser distintos y el lugar sigue normalizeVenue.
// data: el partido completo (lo que ya tenía + los cambios).
function normalizeGame(data) {
  if (!data.game_time) throw new HttpError(400, 'La hora de inicio del partido es obligatoria');
  if (data.home_team.toLowerCase() === data.away_team.toLowerCase()) {
    throw new HttpError(400, 'Los dos equipos deben ser distintos');
  }
  const normalized = { ...data, ...normalizeVenue(data) };
  if (data.status === GAME_STATUS.FINISHED) {
    if (data.game_date > today()) throw new HttpError(400, FUTURE_RESULT_MESSAGE);
    if (data.home_score === null || data.home_score === undefined || data.away_score === null || data.away_score === undefined) {
      throw new HttpError(400, 'Para terminar el partido se necesita el marcador de los dos equipos');
    }
    return normalized;
  }
  return { ...normalized, home_score: null, away_score: null };
}

// Valores de un partido nuevo que el cliente no mandó (venue_type: por defecto, una cancha)
const GAME_DEFAULTS = {
  status: GAME_STATUS.SCHEDULED,
  venue_type: VENUE_TYPES.COURT.value,
  court_id: null,
  end_time: null,
  location: null,
  home_score: null,
  away_score: null,
};

// En una sola transacción: crea el partido y, si es en cancha, su apartado (si la cancha está ocupada → 409 y no se
// crea nada). Los avisos a las solicitudes rechazadas salen después del commit.
async function createGame(user, data) {
  assertCanManageSports(user, SPORTS_ACTIONS.GAMES);
  const values = normalizeGame({ ...GAME_DEFAULTS, ...data });
  await assertCourtExists(values.court_id);
  const id = await sequelize.transaction(async (transaction) => {
    const game = await SportsGame.create({ ...values, created_by: user.id }, { transaction });
    await syncGameReservation(game, user, { transaction });
    return game.id;
  });
  await emitPendingCount(); // por si se rechazaron solicitudes que chocaban
  return getGame(user, id);
}

const GAME_FIELDS = [
  'sport', 'title', 'home_team', 'away_team', 'game_date', 'game_time', 'end_time', 'venue_type', 'location',
  'court_id', 'status', 'home_score', 'away_score', 'description',
];

// changes: solo lo que cambió (incluye cargar el marcador y cambiar status). El apartado de la cancha se mueve con él.
async function updateGame(user, id, changes) {
  assertCanManageSports(user, SPORTS_ACTIONS.GAMES);
  const game = await findGame(id);
  const merged = Object.fromEntries(GAME_FIELDS.map((f) => [f, changes[f] !== undefined ? changes[f] : game[f]]));
  const values = normalizeGame(merged);
  if (values.court_id !== game.court_id) await assertCourtExists(values.court_id);
  await sequelize.transaction(async (transaction) => {
    await game.update(values, { transaction });
    await syncGameReservation(game, user, { transaction });
  });
  await emitPendingCount();
  return getGame(user, id);
}

// Mensaje del 409 con el horario y el propósito del apartado que choca
function busyCourtMessage(conflict) {
  const when = `de ${formatTime(conflict.start_time)} a ${formatTime(conflict.end_time)}`;
  return `La cancha ya está apartada en ese horario: ${when} (${conflict.purpose})`;
}

// Deja el apartado automático de un partido como debe estar (dentro de la transacción de crear o editar):
// - Fecha pasada: no se crea ni se modifica nada, salvo que el partido se movió al pasado y su apartado todavía es
//   de hoy en adelante: ese se borra (libera la cancha). Un apartado cuya fecha ya pasó queda como historial.
// - El lugar ya no es una cancha: se BORRA su apartado.
// - Cancelado: se cancela su apartado (reprogramarlo lo vuelve a apartar). Terminado: no se toca.
// - Programado, en cancha, de hoy en adelante: un apartado APROBADO de esa cancha, ese día, de game_time a end_time
//   (user_id = quien creó el partido, reviewed_by = quien lo guarda, propósito "Partido: {título}"). Bloquea la fila
//   de la cancha (FOR UPDATE; primero la cancha y luego el apartado, igual que al aprobar); cancha inactiva → 400.
//   Apartados aprobados que chocan (sin contar el suyo): los de Alumnos y Docentes se CANCELAN con
//   GAME_OVERRIDE_REASON y se les avisa court_cancelled_by_game (canGameOverride, cancelForGame); si choca con otro
//   partido o con uno de un responsable → 409 y se deshace todo, también el partido. No aplica el límite de 30 días. Rechaza solas las pendientes que chocan (rejectClashingPending, la misma que al aprobar) con
//   GAME_AUTO_REJECT_REASON; sus avisos salen después del commit.
// El partido ya pasó por normalizeGame (horas, día y duración válidos). Borrar el partido borra el apartado (cascade).
async function syncGameReservation(game, user, { transaction }) {
  const date = game.game_date;
  const findExisting = () =>
    CourtReservation.findOne({ where: { game_id: game.id }, transaction, lock: transaction.LOCK.UPDATE });

  if (date < today()) {
    // Partido con fecha pasada: si se movió al pasado y su apartado todavía es de hoy en adelante, se libera (para
    // que no bloquee la cancha); un apartado cuya fecha ya pasó se queda como historial.
    const existing = await findExisting();
    if (existing && existing.reservation_date >= today()) await existing.destroy({ transaction });
    return;
  }

  const atCourt = game.venue_type === VENUE_TYPES.COURT.value && Boolean(game.court_id);

  if (!atCourt || game.status !== GAME_STATUS.SCHEDULED) {
    const existing = await findExisting();
    if (!existing) return;
    if (!atCourt) await existing.destroy({ transaction });
    else if (game.status === GAME_STATUS.CANCELLED && existing.status === RESERVATION_STATUS.APPROVED) {
      await existing.update({ status: RESERVATION_STATUS.CANCELLED }, { transaction });
    }
    return;
  }

  const start = formatTime(game.game_time);
  const end = formatTime(game.end_time);
  const court = await lockCourt(user, game.court_id, transaction);
  assertCourtAvailable(court);
  const existing = await findExisting();
  const conflicts = await findApprovedConflicts({ courtId: game.court_id, date, start, end, exceptId: existing?.id }, transaction);
  const blocking = conflicts.find((r) => !canGameOverride(r));
  if (blocking) throw new HttpError(409, busyCourtMessage(blocking));
  // Los apartados de Alumnos y Docentes ceden ante el partido oficial: se cancelan y se les avisa
  await cancelForGame(conflicts, user, transaction);

  const values = {
    court_id: game.court_id,
    reservation_date: date,
    start_time: `${start}:00`,
    end_time: `${end}:00`,
    purpose: gamePurpose(game.title),
    status: RESERVATION_STATUS.APPROVED,
    rejection_reason: null,
    reviewed_by: user.id,
    reviewed_at: new Date(),
  };
  if (existing) await existing.update(values, { transaction });
  else await CourtReservation.create({ ...values, user_id: game.created_by, game_id: game.id }, { transaction });

  await rejectClashingPending(
    { courtId: game.court_id, date, start, end, exceptId: existing?.id, reviewer: user, reason: GAME_AUTO_REJECT_REASON },
    transaction
  );
}

// Borra el partido; su apartado automático se borra en cascada (la cancha queda libre)
async function deleteGame(user, id) {
  assertCanManageSports(user, SPORTS_ACTIONS.GAMES);
  const game = await findGame(id);
  await game.destroy();
}

// =====================================================================================
// Canchas
// =====================================================================================

// Todos ven las activas; los responsables pueden pedir también las inactivas (includeInactive) para gestionarlas
async function listCourts(user, { includeInactive = false } = {}) {
  const where = includeInactive && canManageSports(user) ? {} : { is_active: true };
  const courts = await Court.findAll({ where, order: [['name', 'ASC']] });
  return { courts: courts.map(formatCourt) };
}

// Cancha que user puede ver: las inactivas solo las ven los responsables (para los demás → 404)
async function findViewableCourt(user, id, { transaction, lock } = {}) {
  const court = await Court.findByPk(id, { transaction, lock });
  if (!court || (!court.is_active && !canManageSports(user))) throw new HttpError(404, 'Cancha no encontrada');
  return court;
}

async function saveCourt(save) {
  try {
    return formatCourt(await save());
  } catch (error) {
    if (error instanceof UniqueConstraintError) throw new HttpError(409, 'Ya existe una cancha con ese nombre');
    throw error;
  }
}

async function createCourt(user, { name, sport }) {
  assertCanManageSports(user, SPORTS_ACTIONS.COURTS);
  return saveCourt(() => Court.create({ name, sport }));
}

// changes: { name?, sport?, is_active? }. Desactivarla no toca sus apartados, pero ya no acepta ni aprueba solicitudes.
async function updateCourt(user, id, changes) {
  assertCanManageSports(user, SPORTS_ACTIONS.COURTS);
  const court = await findViewableCourt(user, id);
  return saveCourt(() => court.update(changes));
}

// Borra la cancha con sus apartados (cascade) y los avisos de esos apartados; los partidos quedan sin cancha
async function deleteCourt(user, id) {
  assertCanManageSports(user, SPORTS_ACTIONS.COURTS);
  const court = await findViewableCourt(user, id);
  await sequelize.transaction(async (transaction) => {
    const reservations = await CourtReservation.findAll({ where: { court_id: id }, attributes: ['id'], transaction });
    for (const { id: referenceId } of reservations) {
      await notificationsService.removeManyByReference({ types: COURT_NOTIFICATION_TYPES, referenceId }, { transaction });
    }
    await court.destroy({ transaction });
  });
  await emitPendingCount();
}

// Horario de una cancha entre from y to (fechas 'YYYY-MM-DD', máximo MAX_SCHEDULE_DAYS; lo valida el controller):
// los apartados APROBADOS (los ven todos) y las solicitudes PENDIENTES de user. Una sola consulta.
async function getCourtSchedule(user, courtId, { from, to }) {
  const court = await findViewableCourt(user, courtId);
  const rows = await CourtReservation.findAll({
    where: {
      court_id: courtId,
      reservation_date: { [Op.between]: [from, to] },
      [Op.or]: [
        { status: RESERVATION_STATUS.APPROVED },
        { status: RESERVATION_STATUS.PENDING, user_id: user.id },
      ],
    },
    include: [requesterInclude(), gameRefInclude()],
    order: [['reservation_date', 'ASC'], ['start_time', 'ASC']],
  });
  const item = (r) => ({
    id: r.id,
    date: r.reservation_date,
    start_time: formatTime(r.start_time),
    end_time: formatTime(r.end_time),
    purpose: r.purpose,
    status: r.status,
    user: usersService.formatUserSummary(r.requester),
    game: r.game ? { id: r.game.id, title: r.game.title } : null,
    is_mine: r.user_id === user.id,
  });
  return {
    court: formatCourt(court),
    from,
    to,
    approved: rows.filter((r) => r.status === RESERVATION_STATUS.APPROVED).map(item),
    my_pending: rows.filter((r) => r.status === RESERVATION_STATUS.PENDING).map(item),
  };
}

// =====================================================================================
// Apartados
// =====================================================================================

// Apartados APROBADOS de esa cancha y ese día que chocan con start-end (excepto exceptId). overlaps() decide.
async function findApprovedConflicts({ courtId, date, start, end, exceptId }, transaction) {
  const approved = await CourtReservation.findAll({
    where: {
      court_id: courtId,
      reservation_date: date,
      status: RESERVATION_STATUS.APPROVED,
      ...(exceptId && { id: { [Op.ne]: exceptId } }),
    },
    attributes: ['id', 'user_id', 'game_id', 'start_time', 'end_time', 'purpose'],
    // El rol del solicitante decide si un partido oficial puede quitarle el horario (canGameOverride)
    include: [{ model: User, as: 'requester', attributes: ['id'], include: [{ model: Role, as: 'role', attributes: ['name'] }] }],
    order: [['start_time', 'ASC']],
    transaction,
  });
  return approved.filter((r) => overlaps(start, end, formatTime(r.start_time), formatTime(r.end_time)));
}

// ¿Un partido oficial puede quitarle el horario a este apartado APROBADO (r de findApprovedConflicts)? ÚNICA regla:
// sí, si es una solicitud normal (sin game_id) de un usuario que NO es responsable (Alumno o Docente). Los apartados
// de otros partidos y los de un Administrador o Administrativo no ceden (→ 409).
function canGameOverride(r) {
  return !r.game_id && !canManageSports({ role: r.requester?.role?.name });
}

// Cancela los apartados aprobados que un partido oficial le quita a sus solicitantes (motivo GAME_OVERRIDE_REASON,
// revisado por quien guarda el partido) y les avisa court_cancelled_by_game (después del commit).
async function cancelForGame(reservations, reviewer, transaction) {
  if (reservations.length === 0) return;
  await CourtReservation.update(
    { status: RESERVATION_STATUS.CANCELLED, rejection_reason: GAME_OVERRIDE_REASON, reviewed_by: reviewer.id, reviewed_at: new Date() },
    { where: { id: reservations.map((r) => r.id) }, transaction }
  );
  for (const cancelled of reservations) {
    await notificationsService.notify(
      { userId: cancelled.user_id, actorId: reviewer.id, type: NOTIFICATION_TYPES.COURT_CANCELLED_BY_GAME, referenceId: cancelled.id },
      { transaction }
    );
  }
}

// La universidad no abre los domingos (COURT_DAYS) → 400
function assertCourtDay(date) {
  if (!COURT_DAYS.includes(weekdayOf(date))) throw new HttpError(400, CLOSED_DAY_MESSAGE);
}

// Horario de las canchas para un bloque (start y end 'HH:MM'; date 'YYYY-MM-DD'): nunca en domingo (COURT_DAYS),
// fin después del inicio, horas exactas dentro de COURT_HOURS y de 1 a maxHours horas (slotProblem). La usan las
// solicitudes (máximo 3 horas) y los partidos en cancha (MAX_GAME_HOURS).
function assertCourtSlot(date, start, end, { maxHours, subject } = {}) {
  assertCourtDay(date);
  if (end <= start) throw new HttpError(400, 'La hora de fin debe ser posterior a la de inicio');
  const problem = slotProblem(start, end, { maxHours, subject });
  if (problem) throw new HttpError(400, problem);
}

// Reglas de fecha y hora de una solicitud: desde hoy hasta MAX_ADVANCE_DAYS días; el horario de las canchas
// (assertCourtSlot); si es hoy, la hora de inicio todavía no pasa.
function assertValidSlot(date, start, end) {
  const day = today();
  if (date < day) throw new HttpError(400, 'No se puede apartar una fecha que ya pasó');
  if (date > addDays(day, MAX_ADVANCE_DAYS)) {
    throw new HttpError(400, `Solo se puede apartar con máximo ${MAX_ADVANCE_DAYS} días de anticipación`);
  }
  assertCourtSlot(date, start, end);
  if (date === day && start <= currentTime()) throw new HttpError(400, 'Esa hora ya pasó');
}

// Bloquea la fila de la cancha (SELECT ... FOR UPDATE) hasta el fin de la transacción: así dos solicitudes o dos
// aprobaciones de la misma cancha no se revisan al mismo tiempo (no se pueden aprobar dos horarios que chocan).
function lockCourt(user, courtId, transaction) {
  return findViewableCourt(user, courtId, { transaction, lock: transaction.LOCK.UPDATE });
}

function assertCourtAvailable(court) {
  if (!court.is_active) throw new HttpError(400, 'Esta cancha no está disponible');
}

async function findReservation(id, { transaction, lock } = {}) {
  const reservation = await CourtReservation.findByPk(id, { transaction, lock });
  if (!reservation) throw new HttpError(404, 'Apartado no encontrado');
  return reservation;
}

async function getFormattedReservation(viewer, id) {
  const reservation = await CourtReservation.findByPk(id, { include: reservationIncludes() });
  return formatReservation(reservation, viewer);
}

// Solicitud de apartado (cualquier usuario). Queda pendiente y avisa a los responsables (court_request).
// Los responsables (Administrador y Administrativo) no mandan solicitud: su apartado queda APROBADO al crearlo
// (reviewed_by = ellos mismos), no cuenta para el límite de pendientes y rechaza solas las pendientes que chocan
// (rejectClashingPending, igual que al aprobar). Las mismas reglas de fecha, hora y choques con los aprobados.
async function createReservation(user, { court_id, date, start, end, purpose }) {
  assertValidSlot(date, start, end);
  const autoApprove = canManageSports(user);
  const managerIds = autoApprove ? [] : await findManagerIds();

  const reservation = await sequelize.transaction(async (transaction) => {
    const court = await lockCourt(user, court_id, transaction);
    assertCourtAvailable(court);

    if (!autoApprove) {
      // Las pendientes de días que ya pasaron no cuentan (nadie las revisó a tiempo)
      const pending = await CourtReservation.count({
        where: { user_id: user.id, status: RESERVATION_STATUS.PENDING, reservation_date: { [Op.gte]: today() } },
        transaction,
      });
      if (pending >= MAX_PENDING_PER_USER) {
        throw new HttpError(400, `Solo puedes tener ${MAX_PENDING_PER_USER} solicitudes pendientes a la vez`);
      }
    }
    if ((await findApprovedConflicts({ courtId: court_id, date, start, end }, transaction)).length > 0) {
      throw new HttpError(409, 'Ese horario ya está apartado');
    }

    const created = await CourtReservation.create(
      {
        court_id,
        user_id: user.id,
        reservation_date: date,
        start_time: `${start}:00`,
        end_time: `${end}:00`,
        purpose,
        ...(autoApprove && { status: RESERVATION_STATUS.APPROVED, reviewed_by: user.id, reviewed_at: new Date() }),
      },
      { transaction }
    );
    if (autoApprove) {
      await rejectClashingPending({ courtId: court_id, date, start, end, exceptId: created.id, reviewer: user }, transaction);
      return created;
    }
    await notificationsService.notifyMany(
      managerIds,
      { actorId: user.id, type: NOTIFICATION_TYPES.COURT_REQUEST, referenceId: created.id },
      { transaction }
    );
    return created;
  });

  await emitPendingCount();
  return getFormattedReservation(user, reservation.id);
}

// Mis solicitudes (todas o de un estado), de la más próxima en el futuro a la más vieja
async function listMyReservations(user, { status } = {}) {
  const rows = await CourtReservation.findAll({
    // Los apartados automáticos de los partidos no son solicitudes de nadie: no salen aquí
    where: { user_id: user.id, game_id: null, ...(status && { status }) },
    include: reservationIncludes(),
    order: [['reservation_date', 'DESC'], ['start_time', 'DESC'], ['id', 'DESC']],
  });
  return { reservations: rows.map((r) => formatReservation(r, user)) };
}

// Solicitudes de todos (responsables), por página. Pendientes: la más próxima primero; las demás, la más nueva primero.
async function listReservations(user, { status = RESERVATION_STATUS.PENDING, courtId, page = 1, limit }) {
  assertCanManageSports(user, SPORTS_ACTIONS.REVIEW);
  const size = pageSize(limit);
  const direction = status === RESERVATION_STATUS.PENDING ? 'ASC' : 'DESC';
  const { rows, count } = await CourtReservation.findAndCountAll({
    where: { status, ...(courtId && { court_id: courtId }) },
    include: reservationIncludes(),
    order: [['reservation_date', direction], ['start_time', direction], ['id', direction]],
    limit: size,
    offset: (page - 1) * size,
  });
  return paged(rows, count, page, size, 'reservations', (r) => formatReservation(r, user));
}

// Detalle de una solicitud: lo ven su solicitante y los responsables (los demás → 404, sin revelar que existe).
// Agrega duration_hours y, SOLO para los responsables, las OTRAS solicitudes pendientes de esa cancha y ese día que
// chocan con su horario (para decidir cuál aprobar). Dos consultas (la solicitud y las que chocan).
async function getReservation(user, id) {
  const reservation = await CourtReservation.findByPk(id, { include: reservationIncludes() });
  const isManager = canManageSports(user);
  if (!reservation || (reservation.user_id !== user.id && !isManager)) throw new HttpError(404, 'Apartado no encontrado');

  const start = formatTime(reservation.start_time);
  const end = formatTime(reservation.end_time);
  let conflicts;
  if (isManager) {
    const pendingSameDay = await CourtReservation.findAll({
      where: {
        court_id: reservation.court_id,
        reservation_date: reservation.reservation_date,
        status: RESERVATION_STATUS.PENDING,
        id: { [Op.ne]: id },
      },
      include: reservationIncludes(),
      order: [['start_time', 'ASC'], ['id', 'ASC']],
    });
    conflicts = pendingSameDay
      .filter((r) => overlaps(start, end, formatTime(r.start_time), formatTime(r.end_time)))
      .map((r) => formatReservation(r, user));
  }
  return {
    ...formatReservation(reservation, user),
    duration_hours: (toMinutes(end) - toMinutes(start)) / 60,
    ...(isManager && { conflicts }),
  };
}

async function getPendingCount(user) {
  assertCanManageSports(user, SPORTS_ACTIONS.REVIEW);
  return { pending_count: await countPendingReservations() };
}

function assertPending(reservation) {
  if (reservation.status !== RESERVATION_STATUS.PENDING) throw new HttpError(409, 'Esta solicitud ya fue revisada');
}

// Rechaza SOLAS las solicitudes pendientes de esa cancha y ese día que chocan con start-end (reason: "Horario ocupado"
// o, para los partidos, GAME_AUTO_REJECT_REASON), les quita el court_request a los responsables y les avisa
// court_rejected (después del commit). La usan aprobar, el apartado de un responsable y el de los partidos.
// → las rechazadas
async function rejectClashingPending({ courtId, date, start, end, exceptId, reviewer, reason = AUTO_REJECT_REASON }, transaction) {
  const pendingSameDay = await CourtReservation.findAll({
    where: {
      court_id: courtId,
      reservation_date: date,
      status: RESERVATION_STATUS.PENDING,
      ...(exceptId && { id: { [Op.ne]: exceptId } }),
    },
    transaction,
  });
  const clashing = pendingSameDay.filter((r) => overlaps(start, end, formatTime(r.start_time), formatTime(r.end_time)));
  if (clashing.length === 0) return [];

  await CourtReservation.update(
    { status: RESERVATION_STATUS.REJECTED, rejection_reason: reason, reviewed_by: reviewer.id, reviewed_at: new Date() },
    { where: { id: clashing.map((r) => r.id) }, transaction }
  );
  await removeRequestNotifications(clashing.map((r) => r.id), transaction);
  for (const rejected of clashing) {
    await notificationsService.notify(
      { userId: rejected.user_id, actorId: reviewer.id, type: NOTIFICATION_TYPES.COURT_REJECTED, referenceId: rejected.id },
      { transaction }
    );
  }
  return clashing;
}

// Aprobar (responsables), en una transacción con la fila de la cancha bloqueada:
// 1. Vuelve a revisar que no choque con otro aprobado (409).
// 2. La marca como aprobada (reviewed_by, reviewed_at).
// 3. Rechaza SOLAS las pendientes que chocan, con el motivo "Horario ocupado".
// Los avisos (court_approved al solicitante, court_rejected a los rechazados) salen después del commit.
async function approveReservation(user, id) {
  assertCanManageSports(user, SPORTS_ACTIONS.REVIEW);

  await sequelize.transaction(async (transaction) => {
    // Primero la cancha y luego la solicitud: siempre en el mismo orden, para no bloquearse entre sí
    const { court_id: courtId } = await findReservation(id, { transaction });
    const court = await lockCourt(user, courtId, transaction);
    const reservation = await findReservation(id, { transaction, lock: transaction.LOCK.UPDATE });
    assertPending(reservation);
    assertCourtAvailable(court);

    const date = reservation.reservation_date;
    const start = formatTime(reservation.start_time);
    const end = formatTime(reservation.end_time);
    if (`${date} ${start}` <= nowStamp()) throw new HttpError(400, 'Esa hora ya pasó');
    if ((await findApprovedConflicts({ courtId, date, start, end, exceptId: id }, transaction)).length > 0) {
      throw new HttpError(409, 'Ese horario ya está apartado');
    }

    await reservation.update({ status: RESERVATION_STATUS.APPROVED, reviewed_by: user.id, reviewed_at: new Date() }, { transaction });

    await removeRequestNotifications([id], transaction);
    await notificationsService.notify(
      { userId: reservation.user_id, actorId: user.id, type: NOTIFICATION_TYPES.COURT_APPROVED, referenceId: id },
      { transaction }
    );
    await rejectClashingPending({ courtId, date, start, end, exceptId: id, reviewer: user }, transaction);
  });

  await emitPendingCount();
  return getFormattedReservation(user, id);
}

// Rechazar (responsables) con motivo → court_rejected al solicitante
async function rejectReservation(user, id, reason) {
  assertCanManageSports(user, SPORTS_ACTIONS.REVIEW);
  await sequelize.transaction(async (transaction) => {
    const reservation = await findReservation(id, { transaction, lock: transaction.LOCK.UPDATE });
    assertPending(reservation);
    await reservation.update(
      { status: RESERVATION_STATUS.REJECTED, rejection_reason: reason, reviewed_by: user.id, reviewed_at: new Date() },
      { transaction }
    );
    await removeRequestNotifications([id], transaction);
    await notificationsService.notify(
      { userId: reservation.user_id, actorId: user.id, type: NOTIFICATION_TYPES.COURT_REJECTED, referenceId: id },
      { transaction }
    );
  });
  await emitPendingCount();
  return getFormattedReservation(user, id);
}

// Cancelar (ver canCancelReservation). reason: obligatorio si un responsable cancela un apartado AJENO (se guarda en
// rejection_reason). El horario vuelve a quedar libre.
// TODO: no hay tipo de notificación para avisar al solicitante cuando un responsable cancela su apartado.
async function cancelReservation(user, id, reason) {
  await sequelize.transaction(async (transaction) => {
    const reservation = await findReservation(id, { transaction, lock: transaction.LOCK.UPDATE });
    assertCanCancelReservation(user, reservation);
    const byManager = reservation.user_id !== user.id;
    if (byManager && !reason) throw new HttpError(400, 'El motivo de la cancelación es obligatorio');
    await reservation.update(
      {
        status: RESERVATION_STATUS.CANCELLED,
        ...(byManager && { rejection_reason: reason, reviewed_by: user.id, reviewed_at: new Date() }),
      },
      { transaction }
    );
    await removeRequestNotifications([id], transaction);
  });
  await emitPendingCount();
  return getFormattedReservation(user, id);
}

module.exports = {
  SPORTS_ACTIONS,
  canManageSports,
  canCancelReservation,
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
