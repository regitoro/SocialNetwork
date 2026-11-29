import { useEffect, useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarCheck, CalendarMinus, CalendarPlus, ClipboardList, Clock, Loader2, MapPin, Pencil, Trash2, UsersRound, X } from 'lucide-react'
import * as calendarApi from '../../api/calendar.js'
import { getErrorMessage } from '../../api/axios.js'
import { EVENT_KINDS } from '../../constants/calendar.js'
import { groupPath } from '../../constants/groups.js'
import { SPORTS_TABS, sportsPath } from '../../constants/sports.js'
import { formatItemWhen } from '../../utils/calendarDates.js'
import ConfirmDialog from '../ui/ConfirmDialog.jsx'
import Modal from '../ui/Modal.jsx'
import EventFormModal from './EventFormModal.jsx'
import TaskFormModal from './TaskFormModal.jsx'
import { displayName } from '../../utils/username.js'

const KIND_LABELS = {
  [EVENT_KINDS.SCHOOL]: 'Evento escolar',
  [EVENT_KINDS.GROUP]: 'Evento del grupo',
  [EVENT_KINDS.TASK]: 'Tarea personal',
  [EVENT_KINDS.RESERVATION]: 'Apartado de cancha',
}

// Detalle de un elemento del calendario (evento escolar, de grupo o tarea) con sus acciones según el tipo y los
// permisos que manda el backend (can_edit):
// - escolar: "Agregar a mi calendario" / "Quitar de mi calendario"
// - escolar o de grupo con can_edit: Editar (EventFormModal) y Eliminar (ConfirmDialog)
// - tarea: casilla "Completada", Editar (TaskFormModal) y Eliminar
// - apartado de cancha: solo se ve (propósito, cancha y horas) con un enlace a "Mis apartados" de Deportes
// <EventDetailModal item={item} onClose={..} onChanged={() => recargar()} />  (item null = cerrado)
// onChanged(): algo cambió (para que el calendario o la lista se vuelvan a cargar).
// onUpdated({ kind, id, ...cambios }) (opcional): para las acciones rápidas (agregar, quitar, completar); si se pasa,
// se llama EN LUGAR de onChanged para actualizar solo ese elemento sin recargar (ej. el ✓ del calendario
// institucional).
function EventDetailModal({ item, ...props }) {
  // key: al abrir otro elemento, todo empieza de cero
  return item ? <EventDetail key={`${item.kind}-${item.id}`} item={item} {...props} /> : null
}

function EventDetail({ item, onClose, onChanged, onUpdated }) {
  const isTask = item.kind === EVENT_KINDS.TASK
  const isReservation = item.kind === EVENT_KINDS.RESERVATION
  // Los eventos se piden completos (descripción, creador y si ya lo agregaste); la tarea y el apartado ya vienen completos
  const isComplete = isTask || isReservation
  const [detail, setDetail] = useState(isComplete ? item : null)
  const [status, setStatus] = useState(isComplete ? 'ready' : 'loading') // loading | ready | notfound | error
  const [mode, setMode] = useState('view') // view | edit | delete
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const titleId = useId()

  useEffect(() => {
    if (isComplete) return
    let cancelled = false
    calendarApi.getEvent(item.id).then(
      (event) => {
        if (cancelled) return
        setDetail(event)
        setStatus('ready')
      },
      (err) => {
        if (cancelled) return
        setStatus(err.response?.status === 404 ? 'notfound' : 'error')
        setError(getErrorMessage(err))
      },
    )
    return () => {
      cancelled = true
    }
  }, [isComplete, item.id])

  // Acción rápida (agregar, quitar, completar): actualiza el detalle y avisa
  const run = async (action, next) => {
    setBusy(true)
    setError('')
    try {
      await action()
      setDetail((prev) => ({ ...prev, ...next }))
      if (onUpdated) onUpdated({ kind: item.kind, id: item.id, ...next })
      else onChanged()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const saved = (updated) => {
    setDetail(updated)
    setMode('view')
    onChanged()
  }

  const remove = async () => {
    if (isTask) await calendarApi.deleteTask(item.id)
    else await calendarApi.deleteEvent(item.id)
    onChanged()
    onClose()
  }

  if (mode === 'edit') {
    return isTask ? (
      <TaskFormModal open task={detail} onClose={() => setMode('view')} onSaved={saved} />
    ) : (
      <EventFormModal open event={detail} onClose={() => setMode('view')} onSaved={saved} />
    )
  }

  if (mode === 'delete') {
    return (
      <ConfirmDialog
        open
        title={isTask ? '¿Eliminar tarea?' : '¿Eliminar evento?'}
        message={
          item.kind === EVENT_KINDS.GROUP
            ? 'Desaparecerá del calendario de todos los miembros del grupo.'
            : item.kind === EVENT_KINDS.SCHOOL
              ? 'Desaparecerá del calendario de todas las personas que lo agregaron.'
              : 'Esta acción no se puede deshacer.'
        }
        onConfirm={remove}
        onClose={() => setMode('view')}
      />
    )
  }

  const shown = detail ?? item
  return (
    <Modal open onClose={onClose} labelledBy={titleId}>
      <div className="flex min-h-0 flex-1 flex-col">
        <header className="flex items-start gap-3 border-b border-line px-5 py-4">
          <span className="mt-1.5 size-3 shrink-0 rounded-full" style={{ backgroundColor: shown.color }} aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-gray-500">{KIND_LABELS[item.kind]}</p>
            <h2
              id={titleId}
              className={`text-lg font-semibold break-words text-gray-900 ${shown.is_completed ? 'line-through opacity-70' : ''}`}
            >
              {shown.title}
            </h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-full p-1.5 text-gray-500 hover:bg-white/[0.06]">
            <X className="size-5" aria-hidden="true" />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4 text-sm text-gray-700">
          {status === 'loading' && (
            <p className="flex items-center gap-2 text-gray-500">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Cargando...
            </p>
          )}
          {status === 'notfound' && <p className="text-gray-600">Este evento ya no existe o no tienes acceso a él.</p>}

          <p className="flex items-start gap-2">
            <Clock className="mt-0.5 size-4 shrink-0 text-gray-400" aria-hidden="true" />
            <span className="first-letter:uppercase">{formatItemWhen(shown)}</span>
          </p>
          {shown.location && (
            <p className="flex items-start gap-2">
              <MapPin className="mt-0.5 size-4 shrink-0 text-gray-400" aria-hidden="true" />
              {shown.location}
            </p>
          )}
          {shown.group && (
            <p className="flex items-center gap-2">
              <UsersRound className="size-4 shrink-0 text-gray-400" aria-hidden="true" />
              <Link to={groupPath(shown.group.id)} onClick={onClose} className="font-medium text-link hover:underline">
                {shown.group.name}
              </Link>
            </p>
          )}
          {shown.category && (
            <p>
              <span
                className="rounded-full px-2 py-0.5 text-xs font-semibold text-white"
                style={{ backgroundColor: shown.category.color }}
              >
                {shown.category.name}
              </span>
            </p>
          )}
          {shown.description && <p className="break-words whitespace-pre-wrap text-gray-800">{shown.description}</p>}
          {shown.creator && <p className="text-xs text-gray-500">Creado por {displayName(shown.creator)}</p>}

          {isTask && (
            <label className="flex items-center gap-2 pt-1 font-medium text-gray-900">
              <input
                type="checkbox"
                checked={shown.is_completed}
                disabled={busy}
                onChange={(e) =>
                  run(() => calendarApi.updateTask(item.id, { is_completed: e.target.checked }), {
                    is_completed: e.target.checked,
                  })
                }
                className="size-4 accent-primary"
              />
              Completada
            </label>
          )}

          {error && status !== 'notfound' && <p className="rounded-lg bg-red-500/10 p-2 text-red-700">{error}</p>}
        </div>

        {status === 'ready' && (
          <footer className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-4">
            {item.kind === EVENT_KINDS.SCHOOL && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  shown.added
                    ? run(() => calendarApi.removeFromCalendar(item.id), { added: false })
                    : run(() => calendarApi.addToCalendar(item.id), { added: true })
                }
                className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-60 ${
                  shown.added
                    ? 'border border-line-strong text-gray-700 hover:bg-white/[0.04]'
                    : 'bg-primary text-white hover:brightness-110'
                }`}
              >
                {shown.added ? <CalendarMinus className="size-4" aria-hidden="true" /> : <CalendarPlus className="size-4" aria-hidden="true" />}
                {shown.added ? 'Quitar de mi calendario' : 'Agregar a mi calendario'}
              </button>
            )}
            {isReservation && (
              <Link
                to={sportsPath(SPORTS_TABS.MINE)}
                onClick={onClose}
                className="flex items-center gap-2 rounded-lg border border-line-strong px-4 py-2 text-sm font-medium text-gray-700 hover:bg-white/[0.04]"
              >
                <ClipboardList className="size-4" aria-hidden="true" />
                Ver en Mis apartados
              </Link>
            )}
            {item.kind === EVENT_KINDS.GROUP && (
              <span className="flex items-center gap-1.5 text-xs text-gray-500">
                <CalendarCheck className="size-4" aria-hidden="true" />
                Aparece en el calendario de todos los miembros
              </span>
            )}
            {shown.can_edit && (
              <div className="ml-auto flex gap-2">
                <button
                  type="button"
                  onClick={() => setMode('edit')}
                  className="flex items-center gap-1.5 rounded-lg border border-line-strong px-3 py-2 text-sm font-medium text-gray-700 hover:bg-white/[0.04]"
                >
                  <Pencil className="size-4" aria-hidden="true" />
                  Editar
                </button>
                <button
                  type="button"
                  onClick={() => setMode('delete')}
                  className="flex items-center gap-1.5 rounded-lg border border-red-500/25 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-500/10"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                  Eliminar
                </button>
              </div>
            )}
          </footer>
        )}
      </div>
    </Modal>
  )
}

export default EventDetailModal
