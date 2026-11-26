const { Op, UniqueConstraintError } = require('sequelize');
const sequelize = require('../libs/sequelize');
const { SportsGame, Court, CourtReservation, User, Role } = require('../models');
const { HttpError } = require('../libs/errors');
const { NOTIFICATION_TYPES, COURT_NOTIFICATION_TYPES } = require('../libs/notificationTypes');
const { emitToUser } = require('../libs/socket');
const { today, currentTime, addDays, formatTime } = require('../libs/calendar');
const {
  GAME_STATUS,
  RESERVATION_STATUS,
  GAME_WHEN,
  SPORTS_MANAGER_ROLES,
  MAX_ADVANCE_DAYS,
  MAX_PENDING_PER_USER,
  AUTO_REJECT_REASON,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  SPORTS_EVENTS,
  overlaps,
  slotProblem,
} = require('../libs/sports');
const notificationsService = require('./notifications.service');

// Deportes: partidos, canchas y apartados de canchas.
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
  const open = [RESERVATION_STATUS.PENDING, RESERVATION_STATUS.APPROVED].includes(reservation.status);
  if (!open) return false;
  const now = nowStamp();
  if (reservation.user_id === user.id && now < startsAt(reservation)) return true;
  return canManageSports(user) && now < endsAt(reservation);
}

function assertCanCancelReservation(user, reservation) {
  if (canCancelReservation(user, reservation)) return;
  const isOwnerOrManager = reservation.user_id === user.id || canManageSports(user);
  if (!isOwnerOrManager) throw new HttpError(403, 'No puedes cancelar este apartado');
  throw new HttpError(400, 'Este apartado ya no se puede cancelar');
}

// --- Consultas reutilizables ---

const courtInclude = () => ({ model: Court, as: 'court', attributes: ['id', 'name', 'sport', 'is_active'] });
const userInclude = (as) => ({ model: User, as, attributes: ['id', 'username'] });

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
    time: formatTime(g.game_time), // 'HH:MM' o null
    location: g.location,
    court: g.court ? { id: g.court.id, name: g.court.name } : null,
    status: g.status,
    home_score: g.home_score,
    away_score: g.away_score,
    description: g.description,
    creator: g.creator ? { id: g.creator.id, username: g.creator.username } : null,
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
    user: r.requester ? { id: r.requester.id, username: r.requester.username } : null,
    reviewed_by: r.reviewer ? { id: r.reviewer.id, username: r.reviewer.username } : null,
    reviewed_at: r.reviewed_at,
    can_cancel: canCancelReservation(viewer, r),
    created_at: r.createdAt,
  };
}

const reservationIncludes = () => [courtInclude(), userInclude('requester'), userInclude('reviewer')];

// =====================================================================================
// Partidos
// =====================================================================================

const gameIncludes = () => [
  { model: Court, as: 'court', attributes: ['id', 'name'] },
  userInclude('creator'),
];

// Lista por página. when: upcoming (desde hoy y sin resultado, fecha ascendente) o results (terminados o con fecha
// pasada, fecha descendente). Las dos listas no se repiten y juntas cubren todos los partidos.
async function listGames(viewer, { sport, when = GAME_WHEN.UPCOMING, page = 1, limit }) {
  const size = pageSize(limit);
  const day = today();
  const where =
    when === GAME_WHEN.RESULTS
      ? { [Op.or]: [{ status: GAME_STATUS.FINISHED }, { game_date: { [Op.lt]: day } }] }
      : { status: { [Op.ne]: GAME_STATUS.FINISHED }, game_date: { [Op.gte]: day } };
  if (sport) where.sport = sport;
  const direction = when === GAME_WHEN.RESULTS ? 'DESC' : 'ASC';

  const { rows, count } = await SportsGame.findAndCountAll({
    where,
    include: gameIncludes(),
    // Sin hora (todo el día) va primero en cada día
    order: [
      ['game_date', direction],
      [sequelize.literal('"SportsGame"."game_time"'), `${direction} NULLS FIRST`],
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

// court_id (si viene) debe ser de una cancha existente (activa o no: un partido puede ser de una cancha ya inactiva)
async function assertCourtExists(courtId) {
  if (courtId && !(await Court.findByPk(courtId, { attributes: ['id'] }))) {
    throw new HttpError(400, 'La cancha no existe');
  }
}

// Marcador según el estado: terminado → los dos marcadores son obligatorios; si no, se borran.
// Los equipos deben ser distintos. data: el partido completo (lo que ya tenía + los cambios).
function normalizeGame(data) {
  if (data.home_team.toLowerCase() === data.away_team.toLowerCase()) {
    throw new HttpError(400, 'Los dos equipos deben ser distintos');
  }
  if (data.status === GAME_STATUS.FINISHED) {
    if (data.home_score === null || data.home_score === undefined || data.away_score === null || data.away_score === undefined) {
      throw new HttpError(400, 'Para terminar el partido se necesita el marcador de los dos equipos');
    }
    return data;
  }
  return { ...data, home_score: null, away_score: null };
}

async function createGame(user, data) {
  assertCanManageSports(user, SPORTS_ACTIONS.GAMES);
  await assertCourtExists(data.court_id);
  const game = await SportsGame.create({
    ...normalizeGame({ status: GAME_STATUS.SCHEDULED, home_score: null, away_score: null, ...data }),
    created_by: user.id,
  });
  return getGame(user, game.id);
}

// changes: solo lo que cambió (incluye cargar el marcador y cambiar status)
async function updateGame(user, id, changes) {
  assertCanManageSports(user, SPORTS_ACTIONS.GAMES);
  const game = await findGame(id);
  if (changes.court_id !== undefined) await assertCourtExists(changes.court_id);
  const fields = ['sport', 'title', 'home_team', 'away_team', 'game_date', 'game_time', 'location', 'court_id', 'status', 'home_score', 'away_score', 'description'];
  const merged = Object.fromEntries(fields.map((f) => [f, changes[f] !== undefined ? changes[f] : game[f]]));
  await game.update(normalizeGame(merged));
  return getGame(user, id);
}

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
    include: [userInclude('requester')],
    order: [['reservation_date', 'ASC'], ['start_time', 'ASC']],
  });
  const item = (r) => ({
    id: r.id,
    date: r.reservation_date,
    start_time: formatTime(r.start_time),
    end_time: formatTime(r.end_time),
    purpose: r.purpose,
    status: r.status,
    user: { id: r.requester.id, username: r.requester.username },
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
    attributes: ['id', 'start_time', 'end_time'],
    transaction,
  });
  return approved.filter((r) => overlaps(start, end, formatTime(r.start_time), formatTime(r.end_time)));
}

// Reglas de fecha y hora de una solicitud (start y end ya con formato 'HH:MM'; date 'YYYY-MM-DD'):
// desde hoy hasta MAX_ADVANCE_DAYS días; si es hoy, la hora de inicio todavía no pasa; horario de las canchas.
function assertValidSlot(date, start, end) {
  const day = today();
  if (date < day) throw new HttpError(400, 'No se puede apartar una fecha que ya pasó');
  if (date > addDays(day, MAX_ADVANCE_DAYS)) {
    throw new HttpError(400, `Solo se puede apartar con máximo ${MAX_ADVANCE_DAYS} días de anticipación`);
  }
  if (end <= start) throw new HttpError(400, 'La hora de fin debe ser posterior a la de inicio');
  const problem = slotProblem(start, end);
  if (problem) throw new HttpError(400, problem);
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
async function createReservation(user, { court_id, date, start, end, purpose }) {
  assertValidSlot(date, start, end);
  const managerIds = await findManagerIds();

  const reservation = await sequelize.transaction(async (transaction) => {
    const court = await lockCourt(user, court_id, transaction);
    assertCourtAvailable(court);

    // Las pendientes de días que ya pasaron no cuentan (nadie las revisó a tiempo)
    const pending = await CourtReservation.count({
      where: { user_id: user.id, status: RESERVATION_STATUS.PENDING, reservation_date: { [Op.gte]: today() } },
      transaction,
    });
    if (pending >= MAX_PENDING_PER_USER) {
      throw new HttpError(400, `Solo puedes tener ${MAX_PENDING_PER_USER} solicitudes pendientes a la vez`);
    }
    if ((await findApprovedConflicts({ courtId: court_id, date, start, end }, transaction)).length > 0) {
      throw new HttpError(409, 'Ese horario ya está apartado');
    }

    const created = await CourtReservation.create(
      { court_id, user_id: user.id, reservation_date: date, start_time: `${start}:00`, end_time: `${end}:00`, purpose },
      { transaction }
    );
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
    where: { user_id: user.id, ...(status && { status }) },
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

async function getPendingCount(user) {
  assertCanManageSports(user, SPORTS_ACTIONS.REVIEW);
  return { pending_count: await countPendingReservations() };
}

function assertPending(reservation) {
  if (reservation.status !== RESERVATION_STATUS.PENDING) throw new HttpError(409, 'Esta solicitud ya fue revisada');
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

    const reviewed = { reviewed_by: user.id, reviewed_at: new Date() };
    await reservation.update({ status: RESERVATION_STATUS.APPROVED, ...reviewed }, { transaction });

    const pendingSameDay = await CourtReservation.findAll({
      where: { court_id: courtId, reservation_date: date, status: RESERVATION_STATUS.PENDING, id: { [Op.ne]: id } },
      transaction,
    });
    const clashing = pendingSameDay.filter((r) => overlaps(start, end, formatTime(r.start_time), formatTime(r.end_time)));
    if (clashing.length > 0) {
      await CourtReservation.update(
        { status: RESERVATION_STATUS.REJECTED, rejection_reason: AUTO_REJECT_REASON, ...reviewed },
        { where: { id: clashing.map((r) => r.id) }, transaction }
      );
    }

    await removeRequestNotifications([id, ...clashing.map((r) => r.id)], transaction);
    await notificationsService.notify(
      { userId: reservation.user_id, actorId: user.id, type: NOTIFICATION_TYPES.COURT_APPROVED, referenceId: id },
      { transaction }
    );
    for (const rejected of clashing) {
      await notificationsService.notify(
        { userId: rejected.user_id, actorId: user.id, type: NOTIFICATION_TYPES.COURT_REJECTED, referenceId: rejected.id },
        { transaction }
      );
    }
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
  getPendingCount,
  approveReservation,
  rejectReservation,
  cancelReservation,
};
