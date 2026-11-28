import api from './axios.js'

// Una función por endpoint de /api/sports. Fechas 'YYYY-MM-DD' y horas 'HH:MM' como texto.

// Quita los filtros vacíos para no mandarlos en la URL
const cleanParams = (params) =>
  Object.fromEntries(Object.entries(params).filter(([, value]) => value !== '' && value != null))

// --- Partidos ---

// params: { sport?, when: 'upcoming' | 'results', page?, limit? } → { games, total, page, total_pages }
export async function getGames(params, { signal } = {}) {
  const { data } = await api.get('/sports/games', { params: cleanParams(params), signal })
  return data
}

export async function getGame(id) {
  const { data } = await api.get(`/sports/games/${id}`)
  return data.game
}

// values: { sport, title, home_team, away_team, date, time, venue_type, court_id?, end_time?, location?, status?,
// home_score?, away_score?, description? } → game (en cancha: court_id y end_time obligatorios; si la cancha está
// ocupada → 409 con el horario y el propósito del apartado que choca)
export async function createGame(values) {
  const { data } = await api.post('/sports/games', values)
  return data.game
}

// changes: solo lo que cambió (cargar resultado = { status: 'finished', home_score, away_score }) → game
export async function updateGame(id, changes) {
  const { data } = await api.patch(`/sports/games/${id}`, changes)
  return data.game
}

export async function deleteGame(id) {
  await api.delete(`/sports/games/${id}`)
}

// --- Canchas ---

// includeInactive: solo para los responsables (los demás siempre reciben las activas) → [court]
export async function getCourts({ includeInactive = false } = {}) {
  const { data } = await api.get('/sports/courts', { params: includeInactive ? { include_inactive: true } : {} })
  return data.courts
}

// { name, sport } → court
export async function createCourt(values) {
  const { data } = await api.post('/sports/courts', values)
  return data.court
}

// { name?, sport?, is_active? } → court
export async function updateCourt(id, changes) {
  const { data } = await api.patch(`/sports/courts/${id}`, changes)
  return data.court
}

export async function deleteCourt(id) {
  await api.delete(`/sports/courts/${id}`)
}

// Máximo 14 días → { court, from, to, approved, my_pending }
export async function getCourtSchedule(id, { from, to }, { signal } = {}) {
  const { data } = await api.get(`/sports/courts/${id}/schedule`, { params: { from, to }, signal })
  return data
}

// --- Apartados ---

// { court_id, date, start_time, end_time, purpose } → reservation
export async function createReservation(values) {
  const { data } = await api.post('/sports/reservations', values)
  return data.reservation
}

// → [reservation]
export async function getMyReservations({ status } = {}) {
  const { data } = await api.get('/sports/reservations/mine', { params: cleanParams({ status }) })
  return data.reservations
}

// reason: obligatorio si un responsable cancela un apartado ajeno → reservation
export async function cancelReservation(id, reason) {
  const { data } = await api.patch(`/sports/reservations/${id}/cancel`, reason ? { reason } : {})
  return data.reservation
}

// Detalle (el solicitante o un responsable): con duration_hours y, para los responsables, conflicts (las otras
// pendientes que chocan) → reservation
export async function getReservation(id) {
  const { data } = await api.get(`/sports/reservations/${id}`)
  return data.reservation
}

// --- Responsables (Administrador y Administrativo) ---

// params: { status?, court_id?, page?, limit? } → { reservations, total, page, total_pages }
export async function getReservations(params, { signal } = {}) {
  const { data } = await api.get('/sports/reservations', { params: cleanParams(params), signal })
  return data
}

export async function getPendingReservationsCount() {
  const { data } = await api.get('/sports/reservations/pending-count')
  return data.pending_count
}

export async function approveReservation(id) {
  const { data } = await api.patch(`/sports/reservations/${id}/approve`)
  return data.reservation
}

export async function rejectReservation(id, reason) {
  const { data } = await api.patch(`/sports/reservations/${id}/reject`, { rejection_reason: reason })
  return data.reservation
}
