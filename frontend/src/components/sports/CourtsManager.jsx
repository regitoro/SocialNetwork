import { useCallback, useId, useState } from 'react'
import { Check, Loader2, Pencil, Plus, X } from 'lucide-react'
import * as sportsApi from '../../api/sports.js'
import { getErrorMessage } from '../../api/axios.js'
import { MAX_COURT_NAME, MIN_COURT_NAME, SPORT_OPTIONS, getSport } from '../../constants/sports.js'
import FeedbackToast from '../ui/FeedbackToast.jsx'
import Switch from '../ui/Switch.jsx'
import { INPUT_CLASS, LABEL_CLASS, PRIMARY_BUTTON, SMALL_BUTTON } from './styles.js'

// "Gestión de canchas" (Administrador y Administrativo): crear, renombrar y activar o desactivar canchas.
// Una cancha inactiva ya no aparece para los usuarios ni acepta solicitudes (sus apartados se conservan).
// courts / setCourts: la lista (con las inactivas) que también usa el filtro de "Solicitudes".
function CourtsManager({ courts, setCourts }) {
  const [name, setName] = useState('')
  const [sport, setSport] = useState(SPORT_OPTIONS[0].value)
  const [creating, setCreating] = useState(false)
  const [toast, setToast] = useState(null)
  const closeToast = useCallback(() => setToast(null), [])
  const nameId = useId()
  const sportId = useId()

  const showError = (err) => setToast({ id: Date.now(), tone: 'error', text: getErrorMessage(err) })
  const replace = (court) => setCourts((prev) => prev.map((c) => (c.id === court.id ? court : c)))

  const create = async (event) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (trimmed.length < MIN_COURT_NAME || creating) return
    setCreating(true)
    try {
      const court = await sportsApi.createCourt({ name: trimmed, sport })
      setCourts((prev) => [...prev, court].sort((a, b) => a.name.localeCompare(b.name, 'es')))
      setName('')
      setToast({ id: Date.now(), tone: 'success', text: 'Cancha creada' })
    } catch (err) {
      showError(err) // ej. 409 "Ya existe una cancha con ese nombre"
    } finally {
      setCreating(false)
    }
  }

  return (
    <section aria-labelledby="courts-manager" className="space-y-4">
      <h2 id="courts-manager" className="text-lg font-semibold text-gray-900">
        Gestión de canchas
      </h2>

      <form onSubmit={create} className="grid grid-cols-1 gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-4 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
        <div>
          <label htmlFor={nameId} className={LABEL_CLASS}>
            Nueva cancha
          </label>
          <input
            id={nameId}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={MAX_COURT_NAME}
            placeholder="Ej. Cancha techada"
            disabled={creating}
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <label htmlFor={sportId} className={LABEL_CLASS}>
            Deporte
          </label>
          <select id={sportId} value={sport} onChange={(e) => setSport(e.target.value)} disabled={creating} className={INPUT_CLASS}>
            {SPORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" disabled={creating || name.trim().length < MIN_COURT_NAME} className={PRIMARY_BUTTON}>
          {creating ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Plus className="size-4" aria-hidden="true" />}
          Crear
        </button>
      </form>

      <ul className="divide-y divide-gray-100 rounded-[var(--radius-card)] border border-line bg-surface">
        {courts.map((court) => (
          <CourtRow key={court.id} court={court} onSaved={replace} onError={showError} />
        ))}
      </ul>
      {toast && <FeedbackToast key={toast.id} tone={toast.tone} text={toast.text} onClose={closeToast} />}
    </section>
  )
}

// Una cancha: renombrar en el mismo renglón y el interruptor Activa
function CourtRow({ court, onSaved, onError }) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(court.name)
  const [saving, setSaving] = useState(false)
  const SportIcon = getSport(court.sport).icon

  const save = async (changes) => {
    setSaving(true)
    try {
      onSaved(await sportsApi.updateCourt(court.id, changes))
      setEditing(false)
    } catch (err) {
      onError(err)
    } finally {
      setSaving(false)
    }
  }

  const rename = (event) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (trimmed === court.name) return setEditing(false)
    if (trimmed.length >= MIN_COURT_NAME) save({ name: trimmed })
  }

  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <SportIcon className="hidden size-5 shrink-0 text-gray-400 sm:block" aria-hidden="true" />
      {editing ? (
        <form onSubmit={rename} className="flex min-w-0 flex-1 gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={MAX_COURT_NAME}
            aria-label={`Nuevo nombre de ${court.name}`}
            disabled={saving}
            autoFocus
            className={INPUT_CLASS}
          />
          <button type="submit" disabled={saving || name.trim().length < MIN_COURT_NAME} aria-label="Guardar nombre" className={SMALL_BUTTON}>
            <Check className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              setName(court.name)
              setEditing(false)
            }}
            disabled={saving}
            aria-label="Cancelar"
            className={SMALL_BUTTON}
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </form>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <p className={`truncate font-medium ${court.is_active ? 'text-gray-900' : 'text-gray-400'}`}>{court.name}</p>
          <span className="text-sm text-gray-500">· {getSport(court.sport).label}</span>
          <button type="button" onClick={() => setEditing(true)} className={SMALL_BUTTON} aria-label={`Renombrar ${court.name}`}>
            <Pencil className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
      <div className="sm:w-56">
        <Switch
          label="Activa"
          description={court.is_active ? 'Se puede apartar' : 'No aparece para los usuarios'}
          checked={court.is_active}
          onChange={(value) => save({ is_active: value })}
          disabled={saving}
        />
      </div>
    </li>
  )
}

export default CourtsManager
