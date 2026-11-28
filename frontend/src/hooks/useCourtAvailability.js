import { useEffect, useState } from 'react'
import * as sportsApi from '../api/sports.js'
import { getErrorMessage } from '../api/axios.js'
import { RESERVATION_STATUS, canGameOverride, overlaps } from '../constants/sports.js'

const PENDING_PAGE_SIZE = 50 // el máximo que acepta GET /sports/reservations

// Solicitudes PENDIENTES de una cancha en un día (solo los responsables pueden pedirlas). El backend no filtra por
// fecha: la lista viene de la fecha más próxima a la más lejana, así que se piden páginas hasta pasar ese día.
async function fetchPendingOn(courtId, date, signal) {
  const found = []
  for (let page = 1; ; page += 1) {
    const data = await sportsApi.getReservations(
      { status: RESERVATION_STATUS.PENDING, court_id: courtId, page, limit: PENDING_PAGE_SIZE },
      { signal },
    )
    found.push(...data.reservations.filter((r) => r.date === date))
    const last = data.reservations.at(-1)
    if (page >= data.total_pages || !last || last.date > date) return found
  }
}

// Disponibilidad de una cancha para el horario de un partido (GameFormModal). Pide el horario de la cancha
// (GET /sports/courts/:id/schedule) y las solicitudes pendientes de ese día SOLO cuando cambian la cancha o la fecha;
// los choques con start-end se calculan aquí con overlaps() (la misma regla que el backend), sin volver a pedir nada.
// gameId: al editar, el apartado del propio partido no cuenta como ocupado.
// enabled = false (sin cancha, fecha pasada, partido cancelado...) → no pide nada.
// → { loading, error, busy: [aprobados que chocan y bloquean], overridden: [aprobados de Alumnos o Docentes que el
//     partido cancelará], pendingClashes: número de pendientes que chocan }
export function useCourtAvailability({ courtId, date, start, end, gameId = null, enabled }) {
  const key = enabled ? `${courtId}|${date}` : null
  const [loaded, setLoaded] = useState({ key: null, approved: [], pending: [], error: '' })

  useEffect(() => {
    if (!key) return undefined
    const controller = new AbortController()
    const { signal } = controller
    Promise.all([sportsApi.getCourtSchedule(courtId, { from: date, to: date }, { signal }), fetchPendingOn(courtId, date, signal)]).then(
      ([schedule, pending]) => setLoaded({ key, approved: schedule.approved, pending, error: '' }),
      (err) => {
        if (!signal.aborted) setLoaded({ key, approved: [], pending: [], error: getErrorMessage(err) })
      },
    )
    return () => controller.abort()
  }, [key, courtId, date])

  const ready = key !== null && loaded.key === key
  const clashes = (list) => (start && end ? list.filter((r) => overlaps(start, end, r.start_time, r.end_time)) : [])
  const approvedClashes = ready ? clashes(loaded.approved.filter((r) => !gameId || r.game?.id !== gameId)) : []
  return {
    loading: key !== null && !ready,
    error: ready ? loaded.error : '',
    busy: approvedClashes.filter((r) => !canGameOverride(r)), // otro partido o un responsable: no se puede guardar
    overridden: approvedClashes.filter(canGameOverride), // de Alumnos o Docentes: se cancelarán y se les avisará
    pendingClashes: ready ? clashes(loaded.pending).length : 0,
  }
}
