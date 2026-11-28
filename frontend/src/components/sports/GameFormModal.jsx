import { useId, useRef, useState } from 'react'
import { Loader2, X } from 'lucide-react'
import * as sportsApi from '../../api/sports.js'
import { getErrorMessage } from '../../api/axios.js'
import {
  COURT_HOURS,
  COURT_SLOTS,
  GAME_RESERVATION_HOURS,
  GAME_STATUS,
  GAME_STATUS_LABELS,
  MAX_DESCRIPTION,
  MAX_GAME_TITLE,
  MAX_LOCATION,
  MAX_SCORE,
  MAX_TEAM,
  MIN_GAME_TITLE,
  SPORT_OPTIONS,
} from '../../constants/sports.js'
import { isValidDate, today } from '../../utils/calendarDates.js'
import Modal from '../ui/Modal.jsx'
import { INPUT_CLASS, LABEL_CLASS, PRIMARY_BUTTON, SECONDARY_BUTTON } from './styles.js'

// "Nuevo partido" y "Editar partido" (solo Administrador y Administrativo). La fecha es texto 'YYYY-MM-DD' y la hora
// de inicio 'HH:MM' (obligatoria). Al editar solo se mandan los campos que cambiaron. El marcador se carga con GameResultModal;
// aquí se puede cambiar el estado a Programado o Cancelado.
// Con cancha y hora futura, el backend aparta la cancha solo (GAME_RESERVATION_HOURS) y mueve o cancela ese apartado
// cuando cambia el partido; si choca con otro apartado responde 409 y el mensaje se muestra aquí.
// Fecha pasada (y el partido no está cancelado ni terminado): aviso "Esta fecha ya pasó" y los campos del marcador,
// opcionales: si se llenan los dos, se guarda como Terminado en la misma petición; si no, queda con el resultado
// pendiente.
// - Crear: <GameFormModal open courts={courts} onClose={..} onSaved={(game) => ..} />
// - Editar: <GameFormModal open game={game} courts={courts} ... />
function GameFormModal({ open, ...props }) {
  return open ? <GameForm {...props} /> : null
}

const EDITABLE_STATUS = [GAME_STATUS.SCHEDULED, GAME_STATUS.CANCELLED]
const isScore = (value) => /^\d+$/.test(value) && Number(value) <= MAX_SCORE

function GameForm({ game = null, courts = [], onClose, onSaved }) {
  const isEditing = Boolean(game)
  const [values, setValues] = useState({
    sport: game?.sport ?? SPORT_OPTIONS[0].value,
    title: game?.title ?? '',
    home_team: game?.home_team ?? '',
    away_team: game?.away_team ?? '',
    date: game?.date ?? today(),
    time: game?.time ?? '',
    location: game?.location ?? '',
    court_id: game?.court?.id ? String(game.court.id) : '',
    status: game?.status ?? GAME_STATUS.SCHEDULED,
    description: game?.description ?? '',
    home_score: '',
    away_score: '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const titleId = useId()
  const fieldId = useId()
  const firstRef = useRef(null)

  const set = (field) => (event) => setValues((prev) => ({ ...prev, [field]: event.target.value }))

  // Fecha pasada: se puede capturar el marcador de una vez (no en uno terminado: ese se corrige con "Corregir
  // resultado"; ni si se va a cancelar)
  const isPastDate = isValidDate(values.date) && values.date < today()
  const canScore = isPastDate && game?.status !== GAME_STATUS.FINISHED && values.status !== GAME_STATUS.CANCELLED
  const scoresFilled = values.home_score !== '' || values.away_score !== ''
  const scoresValid = isScore(values.home_score) && isScore(values.away_score)
  const withScore = canScore && scoresValid

  // Lo que se manda al backend (los vacíos van como null)
  const payload = {
    sport: values.sport,
    title: values.title.trim(),
    home_team: values.home_team.trim(),
    away_team: values.away_team.trim(),
    date: values.date,
    time: values.time,
    location: values.location.trim() || null,
    court_id: values.court_id ? Number(values.court_id) : null,
    description: values.description.trim() || null,
    ...(isEditing && game.status !== GAME_STATUS.FINISHED && { status: values.status }),
    ...(withScore && {
      status: GAME_STATUS.FINISHED,
      home_score: Number(values.home_score),
      away_score: Number(values.away_score),
    }),
  }
  const original = isEditing
    ? {
        sport: game.sport,
        title: game.title,
        home_team: game.home_team,
        away_team: game.away_team,
        date: game.date,
        time: game.time,
        location: game.location,
        court_id: game.court?.id ?? null,
        description: game.description,
        status: game.status,
      }
    : {}
  const changes = isEditing
    ? Object.fromEntries(Object.entries(payload).filter(([key, value]) => value !== original[key]))
    : payload

  const sameTeams = payload.home_team && payload.home_team.toLowerCase() === payload.away_team.toLowerCase()
  const valid =
    payload.title.length >= MIN_GAME_TITLE &&
    payload.home_team &&
    payload.away_team &&
    !sameTeams &&
    isValidDate(payload.date) &&
    Boolean(payload.time) && // la hora de inicio es obligatoria
    (!canScore || !scoresFilled || scoresValid) // el marcador: los dos o ninguno
  const canSubmit = valid && Object.keys(changes).length > 0 && !saving

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!canSubmit) return
    setSaving(true)
    setError('')
    try {
      const saved = isEditing ? await sportsApi.updateGame(game.id, changes) : await sportsApi.createGame(changes)
      onSaved(saved)
      onClose()
    } catch (err) {
      setError(getErrorMessage(err))
      setSaving(false)
    }
  }

  const id = (name) => `${fieldId}-${name}`

  return (
    <Modal open onClose={onClose} closeDisabled={saving} labelledBy={titleId} initialFocusRef={firstRef}>
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <h2 id={titleId} className="text-lg font-semibold text-gray-900">
            {isEditing ? 'Editar partido' : 'Nuevo partido'}
          </h2>
          <button type="button" onClick={onClose} disabled={saving} aria-label="Cerrar" className="rounded-full p-1.5 text-gray-500 hover:bg-gray-100 disabled:opacity-50">
            <X className="size-5" aria-hidden="true" />
          </button>
        </header>

        <fieldset disabled={saving} className="grid min-h-0 grid-cols-1 gap-4 overflow-y-auto px-5 py-5 sm:grid-cols-2">
          <div>
            <label htmlFor={id('sport')} className={LABEL_CLASS}>
              Deporte
            </label>
            <select id={id('sport')} ref={firstRef} value={values.sport} onChange={set('sport')} className={INPUT_CLASS}>
              {SPORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          {isEditing && game.status !== GAME_STATUS.FINISHED ? (
            <div>
              <label htmlFor={id('status')} className={LABEL_CLASS}>
                Estado
              </label>
              <select id={id('status')} value={values.status} onChange={set('status')} className={INPUT_CLASS}>
                {EDITABLE_STATUS.map((status) => (
                  <option key={status} value={status}>
                    {GAME_STATUS_LABELS[status]}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="hidden sm:block" />
          )}
          <div className="sm:col-span-2">
            <label htmlFor={id('title')} className={LABEL_CLASS}>
              Título
            </label>
            <input
              id={id('title')}
              value={values.title}
              onChange={set('title')}
              maxLength={MAX_GAME_TITLE}
              placeholder="Ej. Final del torneo interfacultades"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor={id('home')} className={LABEL_CLASS}>
              Equipo local
            </label>
            <input id={id('home')} value={values.home_team} onChange={set('home_team')} maxLength={MAX_TEAM} className={INPUT_CLASS} />
          </div>
          <div>
            <label htmlFor={id('away')} className={LABEL_CLASS}>
              Equipo visitante
            </label>
            <input id={id('away')} value={values.away_team} onChange={set('away_team')} maxLength={MAX_TEAM} className={INPUT_CLASS} />
          </div>
          {sameTeams && <p className="-mt-2 text-sm text-red-600 sm:col-span-2">Los dos equipos deben ser distintos.</p>}
          <div>
            <label htmlFor={id('date')} className={LABEL_CLASS}>
              Fecha
            </label>
            <input id={id('date')} type="date" value={values.date} onChange={set('date')} className={INPUT_CLASS} />
          </div>
          <div>
            <label htmlFor={id('time')} className={LABEL_CLASS}>
              Hora de inicio <span className="text-red-600" aria-hidden="true">*</span>
            </label>
            <input id={id('time')} type="time" required aria-required="true" value={values.time} onChange={set('time')} className={INPUT_CLASS} />
          </div>
          <div>
            <label htmlFor={id('court')} className={LABEL_CLASS}>
              Cancha (opcional)
            </label>
            <select id={id('court')} value={values.court_id} onChange={set('court_id')} className={INPUT_CLASS}>
              <option value="">Sin cancha</option>
              {courts.map((court) => (
                <option key={court.id} value={court.id}>
                  {court.name}
                  {court.is_active ? '' : ' (inactiva)'}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={id('location')} className={LABEL_CLASS}>
              Lugar (opcional)
            </label>
            <input id={id('location')} value={values.location} onChange={set('location')} maxLength={MAX_LOCATION} className={INPUT_CLASS} />
          </div>
          {isPastDate && (
            <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 sm:col-span-2">
              <p className="font-semibold">Esta fecha ya pasó</p>
              {canScore && <p className="mt-0.5">Si ya se jugó, puedes capturar el marcador ahora (opcional).</p>}
            </div>
          )}
          {canScore && (
            <>
              <div>
                <label htmlFor={id('home_score')} className={LABEL_CLASS}>
                  Marcador local (opcional)
                </label>
                <input
                  id={id('home_score')}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={MAX_SCORE}
                  value={values.home_score}
                  onChange={set('home_score')}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor={id('away_score')} className={LABEL_CLASS}>
                  Marcador visitante (opcional)
                </label>
                <input
                  id={id('away_score')}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={MAX_SCORE}
                  value={values.away_score}
                  onChange={set('away_score')}
                  className={INPUT_CLASS}
                />
              </div>
              {scoresFilled && !scoresValid && (
                <p className="-mt-2 text-sm text-red-600 sm:col-span-2">
                  Escribe el marcador de los dos equipos (de 0 a {MAX_SCORE}) o deja los dos vacíos.
                </p>
              )}
            </>
          )}
          {values.court_id && !isPastDate && (
            <p className="-mt-2 text-xs text-gray-500 sm:col-span-2">
              {`La cancha se apartará ${GAME_RESERVATION_HOURS} horas desde la hora del partido (o hasta el cierre, a las ${COURT_HOURS.close}). La hora debe ser exacta, entre las ${COURT_HOURS.open} y las ${COURT_SLOTS.at(-1)}, de lunes a sábado.`}
            </p>
          )}
          <div className="sm:col-span-2">
            <label htmlFor={id('description')} className={LABEL_CLASS}>
              Descripción (opcional)
            </label>
            <textarea
              id={id('description')}
              value={values.description}
              onChange={set('description')}
              maxLength={MAX_DESCRIPTION}
              rows={3}
              className={INPUT_CLASS}
            />
          </div>
        </fieldset>

        {error && <p className="mx-5 mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        <footer className="flex flex-col-reverse gap-2 border-t border-gray-100 px-5 py-4 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} disabled={saving} className={SECONDARY_BUTTON}>
            Cancelar
          </button>
          <button type="submit" disabled={!canSubmit} className={PRIMARY_BUTTON}>
            {saving && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            {saving ? 'Guardando...' : isEditing ? 'Guardar' : 'Crear partido'}
          </button>
        </footer>
      </form>
    </Modal>
  )
}

export default GameFormModal
