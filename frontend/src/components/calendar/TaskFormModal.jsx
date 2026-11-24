import { useId, useRef, useState } from 'react'
import { Loader2, X } from 'lucide-react'
import * as calendarApi from '../../api/calendar.js'
import { getErrorMessage } from '../../api/axios.js'
import { MAX_EVENT_TITLE, MIN_EVENT_TITLE } from '../../constants/calendar.js'
import { useCalendarColors } from '../../hooks/useCalendarColors.js'
import { isValidDate, today } from '../../utils/calendarDates.js'
import Modal from '../ui/Modal.jsx'
import ColorPicker from './ColorPicker.jsx'

const INPUT_CLASS =
  'w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 outline-none placeholder:text-gray-400 focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:bg-gray-50'

// Modal para crear o editar una tarea personal: título, fecha (texto 'YYYY-MM-DD') y color (uno de task_colors;
// el predeterminado ya viene seleccionado).
// - Crear: <TaskFormModal open initialDate="2026-12-10" onClose={..} onSaved={(task) => ..} />
// - Editar: <TaskFormModal open task={item} ... />
function TaskFormModal({ open, ...props }) {
  return open ? <TaskForm {...props} /> : null
}

function TaskForm({ task = null, initialDate, onClose, onSaved }) {
  const isEditing = Boolean(task)
  const [title, setTitle] = useState(task?.title ?? '')
  const [date, setDate] = useState(task?.date ?? initialDate ?? today())
  const { colors, error: colorsError } = useCalendarColors()
  const [pickedColor, setPickedColor] = useState(task?.color ?? null) // null = el predeterminado
  const color = pickedColor ?? colors?.default_task_color ?? null
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const titleId = useId()
  const inputId = useId()
  const dateId = useId()
  const titleRef = useRef(null)

  const trimmed = title.trim()
  const changes = {}
  if (!isEditing || trimmed !== task.title) changes.title = trimmed
  if (!isEditing || date !== task.date) changes.event_date = date
  // Si las paletas no cargaron, se crea sin color y el backend usa el predeterminado
  if (color && (!isEditing || color !== task.color)) changes.color = color
  const canSubmit =
    trimmed.length >= MIN_EVENT_TITLE && isValidDate(date) && Object.keys(changes).length > 0 && !saving

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!canSubmit) return
    setSaving(true)
    setError('')
    try {
      const saved = isEditing ? await calendarApi.updateTask(task.id, changes) : await calendarApi.createTask(changes)
      onSaved(saved)
      onClose()
    } catch (err) {
      setError(getErrorMessage(err))
      setSaving(false)
    }
  }

  return (
    <Modal open onClose={onClose} closeDisabled={saving} size="sm" labelledBy={titleId} initialFocusRef={titleRef}>
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <h2 id={titleId} className="text-lg font-semibold text-gray-900">
            {isEditing ? 'Editar tarea' : 'Nueva tarea'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Cerrar"
            className="rounded-full p-1.5 text-gray-500 hover:bg-gray-100 disabled:opacity-50"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </header>

        <fieldset disabled={saving} className="space-y-4 px-5 py-5">
          <div>
            <label htmlFor={inputId} className="mb-1 block text-sm font-medium text-gray-700">
              Título
            </label>
            <input
              id={inputId}
              ref={titleRef}
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={MAX_EVENT_TITLE}
              placeholder="Ej. Entregar el ensayo"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor={dateId} className="mb-1 block text-sm font-medium text-gray-700">
              Fecha
            </label>
            <input id={dateId} type="date" value={date} onChange={(e) => setDate(e.target.value)} className={INPUT_CLASS} />
          </div>
          <div>
            <p className="mb-1.5 block text-sm font-medium text-gray-700">Color</p>
            <ColorPicker
              label="Color de la tarea"
              colors={colors?.task_colors}
              names={colors?.names}
              value={color}
              onChange={setPickedColor}
              error={colorsError}
            />
          </div>
          <p className="text-xs text-gray-500">Solo tú puedes ver tus tareas.</p>
        </fieldset>

        {error && <p className="mx-5 mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        <footer className="flex flex-col-reverse gap-2 border-t border-gray-100 px-5 py-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            {saving ? 'Guardando...' : isEditing ? 'Guardar' : 'Crear tarea'}
          </button>
        </footer>
      </form>
    </Modal>
  )
}

export default TaskFormModal
