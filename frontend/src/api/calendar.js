import api from './axios.js'

// Una función por endpoint de /api/calendar. Las fechas van y vienen como texto 'YYYY-MM-DD' y la hora como 'HH:MM'.
// item: { id, kind ('school' | 'group' | 'task'), title, date, end_date, time, location, color, is_completed,
//         group: { id, name } | null, category: { id, name, color } | null, can_edit, added? }
// (los ids se repiten entre tipos: la llave de un elemento es kind + id)
// event (detalle): item + { description, creator: { id, username, role, avatar_url }, created_at }

// --- Calendario personal ---

// Eventos escolares que agregaste + eventos de tus grupos + tus tareas en [from, to] (máximo 93 días) → [item]
export async function getCalendar({ from, to }) {
  const { data } = await api.get('/calendar', { params: { from, to } })
  return data.items
}

// De hoy a dentro de `days` días, sin tareas completadas → [item]
export async function getUpcoming(days) {
  const { data } = await api.get('/calendar/upcoming', { params: { days } })
  return data.items
}

// --- Eventos ---

// Sin groupId: todos los eventos escolares (con added); con groupId: los de ese grupo.
// Sin from ni to: desde hoy y los siguientes 93 días → [item]
export async function getEvents({ from, to, categoryId, groupId } = {}) {
  const { data } = await api.get('/calendar/events', {
    params: { from, to, category_id: categoryId || undefined, group_id: groupId || undefined },
  })
  return data.events
}

// → event (404 si no existe o no lo puedes ver)
export async function getEvent(id) {
  const { data } = await api.get(`/calendar/events/${id}`)
  return data.event
}

// { title, description?, event_date, end_date?, event_time?, location?, category_id?, group_id? } → event
export async function createEvent(values) {
  const { data } = await api.post('/calendar/events', values)
  return data.event
}

// changes: solo lo que cambió (el grupo no se puede cambiar) → event
export async function updateEvent(id, changes) {
  const { data } = await api.patch(`/calendar/events/${id}`, changes)
  return data.event
}

export async function deleteEvent(id) {
  await api.delete(`/calendar/events/${id}`)
}

// Solo eventos escolares (los de grupo aparecen solos)
export async function addToCalendar(id) {
  await api.post(`/calendar/events/${id}/add`)
}

export async function removeFromCalendar(id) {
  await api.delete(`/calendar/events/${id}/add`)
}

// --- Tareas personales ---

// { title, event_date, color? } → item (kind 'task'). color: uno de task_colors (sin color: el predeterminado)
export async function createTask(values) {
  const { data } = await api.post('/calendar/tasks', values)
  return data.task
}

// changes: { title?, event_date?, color?, is_completed? } → item
export async function updateTask(id, changes) {
  const { data } = await api.patch(`/calendar/tasks/${id}`, changes)
  return data.task
}

export async function deleteTask(id) {
  await api.delete(`/calendar/tasks/${id}`)
}

// --- Colores ---

// Las tres paletas (no comparten colores) → { category_colors, default_category_color, task_colors,
// default_task_color, group_event_color, names: { '#RRGGBB': 'Azul' } }. Úsala con el hook useCalendarColors.
export async function getColors() {
  const { data } = await api.get('/calendar/colors')
  return data
}

// --- Categorías ---

// → [{ id, name, color }] (en orden alfabético)
export async function getCategories() {
  const { data } = await api.get('/calendar/categories')
  return data.categories
}

// { name, color } → category (solo Administrativo y Administrador; color: uno de category_colors)
export async function createCategory(values) {
  const { data } = await api.post('/calendar/categories', values)
  return data.category
}

export async function updateCategory(id, changes) {
  const { data } = await api.patch(`/calendar/categories/${id}`, changes)
  return data.category
}

// Sus eventos quedan sin categoría
export async function deleteCategory(id) {
  await api.delete(`/calendar/categories/${id}`)
}
