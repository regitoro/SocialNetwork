import { useEffect, useId, useRef, useState } from 'react'
import { Loader2, X } from 'lucide-react'
import * as calendarApi from '../../api/calendar.js'
import { getErrorMessage } from '../../api/axios.js'
import { useAutoResize } from '../../hooks/useAutoResize.js'
import {
  MAX_EVENT_DESCRIPTION,
  MAX_EVENT_LOCATION,
  MAX_EVENT_TITLE,
  MIN_EVENT_TITLE,
} from '../../constants/calendar.js'
import { isValidDate, today } from '../../utils/calendarDates.js'
import Modal from '../ui/Modal.jsx'
import { FORM_INPUT_CLASS } from '../ui/fieldStyles.js'

const INPUT_CLASS = FORM_INPUT_CLASS

// Modal para crear o editar un evento (escolar o de grupo; el mismo formulario).
// - Crear escolar: <EventFormModal open onClose={..} onSaved={(event) => ..} />
// - Crear en un grupo: <EventFormModal open groupId={id} ... />
// - Editar: <EventFormModal open event={detalle} ... />  (solo manda lo que cambió; el grupo no cambia)
// Campos: título, descripción, fecha, "Varios días" (muestra la fecha de fin), "Todo el día" (oculta la hora), lugar
// y categoría. Las fechas se quedan como texto 'YYYY-MM-DD' (el <input type="date"> ya usa ese formato).
function EventFormModal({ open, ...props }) {
  // Solo se monta abierto: así cada vez empieza con los datos actuales
  return open ? <EventForm {...props} /> : null
}

function EventForm({ event = null, groupId = null, initialDate, onClose, onSaved }) {
  const isEditing = Boolean(event)
  const [title, setTitle] = useState(event?.title ?? '')
  const [description, setDescription] = useState(event?.description ?? '')
  const [date, setDate] = useState(event?.date ?? initialDate ?? today())
  const [multiDay, setMultiDay] = useState(Boolean(event?.end_date))
  const [endDate, setEndDate] = useState(event?.end_date ?? '')
  const [allDay, setAllDay] = useState(event ? !event.time : true)
  const [time, setTime] = useState(event?.time ?? '09:00')
  const [location, setLocation] = useState(event?.location ?? '')
  const [categoryId, setCategoryId] = useState(event?.category?.id ? String(event.category.id) : '')
  const [categories, setCategories] = useState([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const titleId = useId()
  const ids = { title: useId(), description: useId(), date: useId(), end: useId(), time: useId(), location: useId(), category: useId() }
  const titleRef = useRef(null)
  const descriptionRef = useRef(null)
  useAutoResize(descriptionRef, description, 200)

  // Categorías para el selector (si fallan, el evento se puede guardar sin categoría)
  useEffect(() => {
    calendarApi.getCategories().then(setCategories, () => {})
  }, [])

  // Valores finales con el formato del backend
  const values = {
    title: title.trim(),
    description: description.trim() || null,
    event_date: date,
    end_date: multiDay && endDate ? endDate : null,
    event_time: allDay ? null : time,
    location: location.trim() || null,
    category_id: categoryId ? Number(categoryId) : null,
  }

  const titleValid = values.title.length >= MIN_EVENT_TITLE && values.title.length <= MAX_EVENT_TITLE
  const dateValid = isValidDate(date)
  const endValid = !multiDay || (isValidDate(endDate) && endDate >= date) // texto 'YYYY-MM-DD': se compara directo
  const timeValid = allDay || /^\d{2}:\d{2}$/.test(time)

  // Al editar solo se manda lo que cambió
  const original = event && {
    title: event.title,
    description: event.description ?? null,
    event_date: event.date,
    end_date: event.end_date ?? null,
    event_time: event.time ?? null,
    location: event.location ?? null,
    category_id: event.category?.id ?? null,
  }
  const changes = isEditing
    ? Object.fromEntries(Object.entries(values).filter(([key, value]) => value !== original[key]))
    : { ...values, ...(groupId ? { group_id: groupId } : {}) }
  const canSubmit = titleValid && dateValid && endValid && timeValid && Object.keys(changes).length > 0 && !saving

  const handleSubmit = async (submitEvent) => {
    submitEvent.preventDefault()
    if (!canSubmit) return
    setSaving(true)
    setError('')
    try {
      const saved = isEditing ? await calendarApi.updateEvent(event.id, changes) : await calendarApi.createEvent(changes)
      onSaved(saved)
      onClose()
    } catch (err) {
      setError(getErrorMessage(err))
      setSaving(false)
    }
  }

  return (
    <Modal open onClose={onClose} closeDisabled={saving} labelledBy={titleId} initialFocusRef={titleRef}>
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 id={titleId} className="text-lg font-semibold text-gray-900">
            {isEditing ? 'Editar evento' : groupId ? 'Nuevo evento del grupo' : 'Nuevo evento institucional'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Cerrar"
            className="rounded-full p-1.5 text-gray-500 hover:bg-white/[0.06] disabled:opacity-50"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </header>

        {/* El scroll va en este div (no en el fieldset: Chrome no lo recorta bien dentro del modal) */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">
        <fieldset disabled={saving} className="min-w-0 space-y-4">
          <div>
            <label htmlFor={ids.title} className="mb-1 block text-sm font-medium text-gray-700">
              Título
            </label>
            <input
              id={ids.title}
              ref={titleRef}
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={MAX_EVENT_TITLE}
              placeholder="Ej. Examen de Matemáticas"
              className={INPUT_CLASS}
            />
            {values.title.length > 0 && !titleValid && (
              <p className="mt-1 text-xs text-red-600">El título debe tener al menos {MIN_EVENT_TITLE} caracteres.</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={ids.date} className="mb-1 block text-sm font-medium text-gray-700">
                {multiDay ? 'Fecha de inicio' : 'Fecha'}
              </label>
              <input id={ids.date} type="date" value={date} onChange={(e) => setDate(e.target.value)} className={INPUT_CLASS} />
            </div>
            {multiDay && (
              <div>
                <label htmlFor={ids.end} className="mb-1 block text-sm font-medium text-gray-700">
                  Fecha de fin
                </label>
                <input
                  id={ids.end}
                  type="date"
                  value={endDate}
                  min={date}
                  onChange={(e) => setEndDate(e.target.value)}
                  className={INPUT_CLASS}
                />
                {endDate && !endValid && <p className="mt-1 text-xs text-red-600">Debe ser después de la fecha de inicio.</p>}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={multiDay} onChange={(e) => setMultiDay(e.target.checked)} className="size-4 accent-primary" />
              Varios días
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="size-4 accent-primary" />
              Todo el día
            </label>
          </div>

          {!allDay && (
            <div className="sm:w-1/2">
              <label htmlFor={ids.time} className="mb-1 block text-sm font-medium text-gray-700">
                Hora
              </label>
              <input id={ids.time} type="time" value={time} onChange={(e) => setTime(e.target.value)} className={INPUT_CLASS} />
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={ids.location} className="mb-1 block text-sm font-medium text-gray-700">
                Lugar <span className="font-normal text-gray-400">(opcional)</span>
              </label>
              <input
                id={ids.location}
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                maxLength={MAX_EVENT_LOCATION}
                placeholder="Ej. Auditorio"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor={ids.category} className="mb-1 block text-sm font-medium text-gray-700">
                Categoría
              </label>
              <select id={ids.category} value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={INPUT_CLASS}>
                <option value="">Sin categoría</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor={ids.description} className="mb-1 block text-sm font-medium text-gray-700">
              Descripción <span className="font-normal text-gray-400">(opcional)</span>
            </label>
            <textarea
              id={ids.description}
              ref={descriptionRef}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={MAX_EVENT_DESCRIPTION}
              className={`${INPUT_CLASS} resize-none`}
            />
          </div>
        </fieldset>
        </div>

        {error && <p className="mx-5 mb-3 rounded-lg bg-red-500/10 p-3 text-sm text-red-700">{error}</p>}

        <footer className="flex flex-col-reverse gap-2 border-t border-line px-5 py-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg border border-line-strong px-4 py-2 text-sm font-medium text-gray-700 hover:bg-white/[0.04] disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            {saving ? 'Guardando...' : isEditing ? 'Guardar' : 'Crear evento'}
          </button>
        </footer>
      </form>
    </Modal>
  )
}

export default EventFormModal
