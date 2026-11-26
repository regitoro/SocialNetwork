const { Op, UniqueConstraintError } = require('sequelize');
const sequelize = require('../libs/sequelize');
const { SchoolEvent, UserCalendar, CalendarCategory, UserGroup, GroupMember, User, CourtReservation, Court } = require('../models');
const { HttpError } = require('../libs/errors');
const { ROLES } = require('../libs/roles');
const { activeMemberSql } = require('../libs/groups');
const { NOTIFICATION_TYPES } = require('../libs/notificationTypes');
const { RESERVATION_STATUS } = require('../libs/sports');
const {
  EVENT_KINDS,
  CATEGORY_COLORS,
  TASK_COLORS,
  DEFAULT_TASK_COLOR,
  GROUP_EVENT_COLOR,
  RESERVATION_COLOR,
  DEFAULT_CATEGORY_COLOR,
  COLOR_NAMES,
  SCHOOL_EVENT_CREATOR_ROLES,
  CATEGORY_MANAGER_ROLES,
  today,
  addDays,
  formatTime,
} = require('../libs/calendar');
const groupsService = require('./groups.service');
const usersService = require('./users.service');
const notificationsService = require('./notifications.service');

// Calendario: eventos escolares (globales), eventos de grupo, tareas personales y categorías.
// Reglas de permisos SOLO en canManageEvent / assertCanManageEvent / assertCanViewEvent (los eventos de grupo usan
// getGroupPermissions: can_create_events para gestionarlos y can_view_content para verlos).
// Fechas: SIEMPRE texto 'YYYY-MM-DD' (DATEONLY); nunca new Date() sobre una fecha guardada (ver libs/calendar.js).

const isPlatformAdmin = (user) => user.role === ROLES.ADMINISTRADOR;

// --- Permisos (las reglas viven solo aquí) ---

// Permisos del grupo del evento (null si es un evento escolar). Una consulta (loadGroupContext).
async function groupPermissionsFor(user, event) {
  return event.group_id ? (await groupsService.loadGroupContext(user, event.group_id)).permissions : null;
}

// ¿user puede crear (event sin id), editar o borrar este evento? groupPermissions: los del grupo del evento.
// - Escolar: crear → Administrativo y Administrador; editar y borrar → su creador o un Administrador.
// - De grupo: can_create_events en ese grupo (admins del grupo con rol Docente o Administrativo, y el Administrador).
function canManageEvent(user, event, groupPermissions) {
  if (event.group_id) return Boolean(groupPermissions?.can_create_events);
  if (!event.id) return SCHOOL_EVENT_CREATOR_ROLES.includes(user.role);
  return event.created_by === user.id || isPlatformAdmin(user);
}

// Los escolares los ven todos; los de grupo, quien ve el contenido del grupo (miembros activos y el Administrador
// como moderador). Si no → 404 (no se revela que existe). Devuelve los permisos del grupo para reutilizarlos.
async function assertCanViewEvent(user, event, groupPermissions) {
  const permissions = groupPermissions ?? (await groupPermissionsFor(user, event));
  if (event.group_id && !permissions.can_view_content) {
    throw new HttpError(404, 'Evento no encontrado');
  }
  return permissions;
}

async function assertCanManageEvent(user, event, groupPermissions) {
  const permissions = groupPermissions ?? (await groupPermissionsFor(user, event));
  if (!canManageEvent(user, event, permissions)) {
    throw new HttpError(
      403,
      event.group_id ? 'No tienes permiso para gestionar los eventos de este grupo' : 'No tienes permiso para gestionar este evento'
    );
  }
  return permissions;
}

function assertCanManageCategories(user) {
  if (!CATEGORY_MANAGER_ROLES.includes(user.role)) {
    throw new HttpError(403, 'No tienes permiso para administrar las categorías');
  }
}

// Membresías de user en esos grupos, en UNA consulta → Map(group_id → fila). Para calcular can_edit de muchos
// eventos de grupo con getGroupPermissions sin una consulta por evento.
async function loadMemberships(user, groupIds) {
  if (groupIds.length === 0) return new Map();
  const rows = await GroupMember.findAll({ where: { user_id: user.id, group_id: groupIds } });
  return new Map(rows.map((row) => [row.group_id, row]));
}

// Permisos del grupo de un evento ya cargado con eventIncludes (sin consultas: usa las membresías ya cargadas)
function loadedGroupPermissions(user, event, memberships) {
  if (!event.group_id) return null;
  return groupsService.getGroupPermissions(user, event.group, memberships.get(event.group_id) ?? null);
}

// --- Consultas reutilizables ---

const eventIncludes = () => [
  { model: CalendarCategory, as: 'category', attributes: ['id', 'name', 'color'] },
  { model: UserGroup, as: 'group', attributes: ['id', 'name', 'created_by'] },
];

// Un evento cae en [from, to] si CUALQUIER parte de él cae ahí: empieza antes del final del rango y termina
// (end_date, o su mismo día) después del inicio. "SchoolEvent" es el alias de la tabla en el SQL de Sequelize.
function overlapConditions(from, to) {
  return [
    { event_date: { [Op.lte]: to } },
    sequelize.literal(`COALESCE("SchoolEvent"."end_date", "SchoolEvent"."event_date") >= ${sequelize.escape(from)}`),
  ];
}

// ¿userId agregó el evento a su calendario? (atributo calculado en la misma consulta)
function addedAttribute(userId) {
  return [
    sequelize.literal(
      `EXISTS (SELECT 1 FROM user_calendar AS uc WHERE uc.event_id = "SchoolEvent"."id" AND uc.user_id = ${sequelize.escape(userId)})`
    ),
    'added',
  ];
}

const EVENT_ORDER = [
  ['event_date', 'ASC'],
  [sequelize.literal('"SchoolEvent"."event_time" ASC NULLS FIRST')],
  ['id', 'ASC'],
];

// --- Formatos de respuesta (únicos) ---

// Un evento como elemento del calendario. canEdit: ya calculado con canManageEvent.
// added: solo en los escolares cuando se cargó con addedAttribute.
function formatEventItem(e, canEdit) {
  const isGroup = Boolean(e.group_id);
  const added = e.get('added');
  return {
    id: e.id,
    kind: isGroup ? EVENT_KINDS.GROUP : EVENT_KINDS.SCHOOL,
    title: e.title,
    date: e.event_date,
    end_date: e.end_date,
    time: formatTime(e.event_time),
    location: e.location,
    color: isGroup ? GROUP_EVENT_COLOR : (e.category?.color ?? DEFAULT_CATEGORY_COLOR),
    is_completed: false,
    group: e.group ? { id: e.group.id, name: e.group.name } : null,
    category: e.category ? { id: e.category.id, name: e.category.name, color: e.category.color } : null,
    can_edit: canEdit,
    ...(added !== undefined && !isGroup ? { added } : {}),
  };
}

// Detalle: lo mismo + descripción y quién lo creó (requiere el include creator)
function formatEventDetail(e, canEdit) {
  return {
    ...formatEventItem(e, canEdit),
    description: e.description,
    creator: e.creator ? usersService.formatUserSummary(e.creator) : null,
    created_at: e.createdAt,
  };
}

// Una tarea personal como elemento del calendario (solo la ve su dueño, así que siempre puede editarla).
// color: el que eligió (de TASK_COLORS); las filas sin color usan DEFAULT_TASK_COLOR.
function formatTask(t) {
  return {
    id: t.id,
    kind: EVENT_KINDS.TASK,
    title: t.title,
    date: t.event_date,
    end_date: null,
    time: null,
    location: null,
    color: t.color ?? DEFAULT_TASK_COLOR,
    is_completed: t.is_completed,
    group: null,
    category: null,
    can_edit: true,
  };
}

// Un apartado de cancha APROBADO del usuario (Deportes) como elemento del calendario. Solo se ve: se cancela desde
// "Mis apartados" de Deportes. time = inicio y end_time = fin ('HH:MM'); location = la cancha.
function formatReservationItem(r) {
  return {
    id: r.id,
    kind: EVENT_KINDS.RESERVATION,
    title: r.court.name,
    date: r.reservation_date,
    end_date: null,
    time: formatTime(r.start_time),
    end_time: formatTime(r.end_time),
    location: r.court.name,
    description: r.purpose,
    color: RESERVATION_COLOR,
    is_completed: false,
    group: null,
    category: null,
    can_edit: false,
  };
}

function formatCategory(c) {
  return { id: c.id, name: c.name, color: c.color };
}

// Por fecha, luego los de todo el día primero, luego por hora y por título
function compareItems(a, b) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (a.time !== b.time) {
    if (a.time === null) return -1;
    if (b.time === null) return 1;
    return a.time < b.time ? -1 : 1;
  }
  return a.title.localeCompare(b.title, 'es');
}

// --- Calendario personal ---

// GET /calendar: todo lo de user que cae en [from, to] (rango ya validado por el controller):
// - eventos escolares que agregó (fila en user_calendar),
// - eventos de sus grupos activos (aparecen solos, sin fila en user_calendar),
// - sus tareas (completedTasks: false las quita),
// - sus apartados de canchas APROBADOS (Deportes; no los automáticos de los partidos).
// Cuatro consultas en total (eventos, tareas, apartados y membresías para can_edit), sin consultas por elemento.
// → { items }
async function getCalendar(user, { from, to }, { completedTasks = true } = {}) {
  const me = sequelize.escape(user.id);
  const [events, tasks, reservations] = await Promise.all([
    SchoolEvent.findAll({
      where: {
        [Op.and]: [
          ...overlapConditions(from, to),
          {
            [Op.or]: [
              {
                group_id: null,
                [Op.and]: [
                  sequelize.literal(
                    `EXISTS (SELECT 1 FROM user_calendar AS uc WHERE uc.event_id = "SchoolEvent"."id" AND uc.user_id = ${me})`
                  ),
                ],
              },
              sequelize.literal(activeMemberSql('"SchoolEvent"."group_id"', user.id)),
            ],
          },
        ],
      },
      include: eventIncludes(),
    }),
    UserCalendar.findAll({
      where: {
        user_id: user.id,
        event_id: null,
        event_date: { [Op.between]: [from, to] },
        ...(completedTasks ? {} : { is_completed: false }),
      },
    }),
    CourtReservation.findAll({
      where: {
        user_id: user.id,
        status: RESERVATION_STATUS.APPROVED,
        sports_game_id: null,
        reservation_date: { [Op.between]: [from, to] },
      },
      include: [{ model: Court, as: 'court', attributes: ['id', 'name'] }],
    }),
  ]);

  const memberships = await loadMemberships(user, [...new Set(events.filter((e) => e.group_id).map((e) => e.group_id))]);
  const items = [
    ...events.map((e) => formatEventItem(e, canManageEvent(user, e, loadedGroupPermissions(user, e, memberships)))),
    ...tasks.map(formatTask),
    ...reservations.map(formatReservationItem),
  ];
  return { items: items.sort(compareItems) };
}

// GET /calendar/upcoming: desde hoy (zona horaria de la institución) hasta dentro de `days` días, sin tareas
// completadas. Un evento de varios días que ya empezó y sigue en curso también aparece.
function getUpcoming(user, days) {
  const from = today();
  return getCalendar(user, { from, to: addDays(from, days) }, { completedTasks: false });
}

// --- Eventos ---

// GET /calendar/events: eventos en [from, to].
// - Sin groupId: TODOS los eventos escolares (para explorarlos), con added (si ya lo agregó).
// - Con groupId: los eventos de ese grupo, si puede ver su contenido (si no, 404).
// categoryId: filtro opcional. → { events }
async function listEvents(user, { from, to, categoryId, groupId }) {
  let groupPermissions = null;
  if (groupId) {
    groupPermissions = (await groupsService.loadGroupContext(user, groupId)).permissions;
    if (!groupPermissions.can_view_content) throw new HttpError(404, 'Grupo no encontrado');
  }
  const where = { [Op.and]: [...overlapConditions(from, to), { group_id: groupId || null }] };
  if (categoryId) where.category_id = categoryId;

  const events = await SchoolEvent.findAll({
    where,
    attributes: groupId ? undefined : { include: [addedAttribute(user.id)] },
    include: eventIncludes(),
    order: EVENT_ORDER,
  });
  return { events: events.map((e) => formatEventItem(e, canManageEvent(user, e, groupPermissions))) };
}

// Evento (modelo) por id con categoría, grupo, creador y added, o 404
async function findEvent(user, id) {
  const event = await SchoolEvent.findByPk(id, {
    attributes: { include: [addedAttribute(user.id)] },
    include: [
      ...eventIncludes(),
      { model: User, as: 'creator', attributes: ['id', 'username'], include: usersService.userIncludes() },
    ],
  });
  if (!event) throw new HttpError(404, 'Evento no encontrado');
  return event;
}

// GET /calendar/events/:id → detalle (404 si no lo puede ver)
async function getEvent(user, id) {
  const event = await findEvent(user, id);
  const groupPermissions = await assertCanViewEvent(user, event);
  return formatEventDetail(event, canManageEvent(user, event, groupPermissions));
}

async function assertCategoryExists(categoryId) {
  if (categoryId && !(await CalendarCategory.findByPk(categoryId, { attributes: ['id'] }))) {
    throw new HttpError(400, 'La categoría no existe');
  }
}

// data ya validada por el controller: { title, description, event_date, end_date, event_time, location,
// category_id, group_id }. Si es de grupo, avisa a sus miembros activos (menos al creador) con notifyMany.
async function createEvent(user, data) {
  await assertCanManageEvent(user, { group_id: data.group_id ?? null });
  await assertCategoryExists(data.category_id);

  const id = await sequelize.transaction(async (transaction) => {
    const event = await SchoolEvent.create({ ...data, created_by: user.id }, { transaction });
    if (event.group_id) {
      await notificationsService.notifyMany(
        await groupsService.findActiveMemberIds(event.group_id, user.id),
        { actorId: user.id, type: NOTIFICATION_TYPES.EVENT, referenceId: event.id },
        { transaction }
      );
    }
    return event.id;
  });
  return getEvent(user, id);
}

// changes ya validados (al menos uno; el grupo nunca cambia). La fecha de fin se revisa contra la de inicio con
// los valores finales (lo que cambia + lo que ya tenía). No vuelve a notificar.
async function updateEvent(user, id, changes) {
  const event = await findEvent(user, id);
  const groupPermissions = await assertCanViewEvent(user, event);
  await assertCanManageEvent(user, event, groupPermissions);

  const start = changes.event_date ?? event.event_date;
  const end = changes.end_date !== undefined ? changes.end_date : event.end_date;
  if (end && end < start) {
    throw new HttpError(400, 'La fecha de fin no puede ser anterior a la fecha de inicio');
  }
  if (end === start) changes.end_date = null; // un solo día
  await assertCategoryExists(changes.category_id);

  await event.update(changes);
  return getEvent(user, id);
}

// Borra el evento (sus filas de user_calendar se borran en cascada) y sus notificaciones (reference_id no es FK)
async function deleteEvent(user, id) {
  const event = await findEvent(user, id);
  const groupPermissions = await assertCanViewEvent(user, event);
  await assertCanManageEvent(user, event, groupPermissions);
  await sequelize.transaction(async (transaction) => {
    await notificationsService.removeManyByReference(
      { types: [NOTIFICATION_TYPES.EVENT], referenceId: event.id },
      { transaction }
    );
    await event.destroy({ transaction });
  });
}

// --- Agregar a mi calendario (solo eventos escolares; los de grupo aparecen solos) ---

async function addToCalendar(user, id) {
  const event = await SchoolEvent.findByPk(id, { attributes: ['id', 'group_id'] });
  if (!event) throw new HttpError(404, 'Evento no encontrado');
  if (event.group_id) {
    throw new HttpError(400, 'Los eventos de grupo aparecen solos en tu calendario');
  }
  try {
    await UserCalendar.create({ user_id: user.id, event_id: event.id });
  } catch (error) {
    // Índice único (user_id, event_id): también cubre dos clics simultáneos
    if (error instanceof UniqueConstraintError) throw new HttpError(409, 'Ya agregaste este evento a tu calendario');
    throw error;
  }
  return { added: true };
}

async function removeFromCalendar(user, id) {
  const deleted = await UserCalendar.destroy({ where: { user_id: user.id, event_id: id } });
  if (!deleted) throw new HttpError(404, 'Este evento no está en tu calendario');
  return { added: false };
}

// --- Tareas personales (solo su dueño las ve y las cambia; las de otro → 404) ---

async function findTask(user, id) {
  const task = await UserCalendar.findOne({ where: { id, user_id: user.id, event_id: null } });
  if (!task) throw new HttpError(404, 'Tarea no encontrada');
  return task;
}

// data ya validada: { title, event_date, color? } (color ya es de TASK_COLORS; si no viene, el predeterminado)
async function createTask(user, { title, event_date, color }) {
  return formatTask(
    await UserCalendar.create({ user_id: user.id, title, event_date, color: color ?? DEFAULT_TASK_COLOR })
  );
}

// changes ya validados: { title?, event_date?, color?, is_completed? }
async function updateTask(user, id, changes) {
  const task = await findTask(user, id);
  await task.update(changes);
  return formatTask(task);
}

async function deleteTask(user, id) {
  await (await findTask(user, id)).destroy();
}

// --- Colores ---

// GET /calendar/colors: las tres paletas (no comparten colores) y el nombre de cada color, para que el frontend
// no las tenga escritas a mano.
function getColors() {
  return {
    category_colors: CATEGORY_COLORS,
    default_category_color: DEFAULT_CATEGORY_COLOR,
    task_colors: TASK_COLORS,
    default_task_color: DEFAULT_TASK_COLOR,
    group_event_color: GROUP_EVENT_COLOR,
    reservation_color: RESERVATION_COLOR,
    names: COLOR_NAMES,
  };
}

// --- Categorías (las administran Administrativo y Administrador) ---

async function listCategories() {
  const rows = await CalendarCategory.findAll({ order: [['name', 'ASC']] });
  return rows.map(formatCategory);
}

async function findCategory(id) {
  const category = await CalendarCategory.findByPk(id);
  if (!category) throw new HttpError(404, 'Categoría no encontrada');
  return category;
}

// Guarda con el mensaje correcto si el nombre ya existe (índice único)
async function saveCategory(save) {
  try {
    return formatCategory(await save());
  } catch (error) {
    if (error instanceof UniqueConstraintError) throw new HttpError(409, 'Ya existe una categoría con ese nombre');
    throw error;
  }
}

// data ya validada: { name, color }
async function createCategory(user, { name, color }) {
  assertCanManageCategories(user);
  return saveCategory(() => CalendarCategory.create({ name, color, created_by: user.id }));
}

async function updateCategory(user, id, changes) {
  assertCanManageCategories(user);
  const category = await findCategory(id);
  return saveCategory(() => category.update(changes));
}

// Sus eventos quedan sin categoría (ON DELETE SET NULL)
async function deleteCategory(user, id) {
  assertCanManageCategories(user);
  await (await findCategory(id)).destroy();
}

module.exports = {
  canManageEvent,
  assertCanViewEvent,
  assertCanManageEvent,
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
