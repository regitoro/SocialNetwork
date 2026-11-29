import { useId, useRef, useState } from 'react'
import { CircleAlert, CircleCheck, CircleX, Loader2, X } from 'lucide-react'
import * as sportsApi from '../../api/sports.js'
import { getErrorMessage } from '../../api/axios.js'
import {
  CLOSED_DAY_MESSAGE,
  COURT_DAYS,
  COURT_HOURS,
  COURT_SLOTS,
  GAME_STATUS,
  GAME_STATUS_LABELS,
  MAX_DESCRIPTION,
  MAX_GAME_HOURS,
  MAX_GAME_TITLE,
  MAX_LOCATION,
  MAX_SCORE,
  MAX_TEAM,
  MIN_GAME_TITLE,
  MIN_LOCATION,
  SPORT_OPTIONS,
  VENUE_TYPES,
  addHours,
} from '../../constants/sports.js'
import { useCourtAvailability } from '../../hooks/useCourtAvailability.js'
import { isValidDate, today, weekdayOf } from '../../utils/calendarDates.js'
import { displayName } from '../../utils/username.js'
import Modal from '../ui/Modal.jsx'
import { INPUT_CLASS, LABEL_CLASS, PRIMARY_BUTTON, SECONDARY_BUTTON } from './styles.js'

// "Nuevo partido" y "Editar partido" (solo Administrador y Administrativo). La fecha es texto 'YYYY-MM-DD' y las horas
// 'HH:MM' (la de inicio, obligatoria). Al editar solo se mandan los campos que cambiaron. El marcador se carga con
// GameResultModal; aquí se puede cambiar el estado a Programado o Cancelado.
// "¿Dónde se juega?":
// - UVAQ: una cancha activa (primero las del deporte elegido), "Auditorio" u "Otro" (con "¿Dónde?" obligatorio).
// - Externo: "¿Dónde?" opcional.
// - En una cancha: hora de inicio y de fin en horas exactas (de 1 a MAX_GAME_HOURS, solo de lunes a sábado) y el
//   indicador de disponibilidad (useCourtAvailability). El backend aparta la cancha sola: los apartados aprobados de
//   Alumnos y Docentes que chocan se cancelan (aquí se avisa antes de guardar) y si choca con otro partido o con un
//   responsable responde 409; el mensaje (con el horario ocupado) se muestra aquí.
// Fecha pasada (y el partido no está cancelado ni terminado): aviso "Esta fecha ya pasó" y los campos del marcador,
// opcionales: si se llenan los dos, se guarda como Terminado en la misma petición.
// - Crear: <GameFormModal open courts={courts} onClose={..} onSaved={(game) => ..} />
// - Editar: <GameFormModal open game={game} courts={courts} ... />
function GameFormModal({ open, ...props }) {
  return open ? <GameForm {...props} /> : null
}

const EDITABLE_STATUS = [GAME_STATUS.SCHEDULED, GAME_STATUS.CANCELLED]
// Fuera de una cancha la hora de inicio puede ser cualquier hora exacta del día
const ALL_HOURS = Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, '0')}:00`)
const isScore = (value) => /^\d+$/.test(value) && Number(value) <= MAX_SCORE

// Dónde: 'uvaq' o 'external'. En UVAQ, el selector guarda 'court:<id>', 'auditorium' o 'uvaq_other'.
const PLACE = Object.freeze({ UVAQ: 'uvaq', EXTERNAL: 'external' })
const COURT_PREFIX = 'court:'

// Horas de fin posibles para un partido en cancha que empieza a las start: de 1 a MAX_GAME_HOURS después, sin pasar
// del cierre
function endHourOptions(start) {
  if (!COURT_SLOTS.includes(start)) return []
  return Array.from({ length: MAX_GAME_HOURS }, (_, i) => addHours(start, i + 1)).filter((end) => end <= COURT_HOURS.close)
}

// Estado inicial de "¿Dónde se juega?" a partir del partido (o vacío para uno nuevo)
function initialVenue(game) {
  switch (game?.venue_type) {
    case VENUE_TYPES.EXTERNAL.value:
      return { place: PLACE.EXTERNAL, choice: '' }
    case VENUE_TYPES.AUDITORIUM.value:
    case VENUE_TYPES.UVAQ_OTHER.value:
      return { place: PLACE.UVAQ, choice: game.venue_type }
    case VENUE_TYPES.COURT.value:
      return { place: PLACE.UVAQ, choice: game.court ? `${COURT_PREFIX}${game.court.id}` : '' }
    default:
      return { place: PLACE.UVAQ, choice: '' }
  }
}

function GameForm({ game = null, courts = [], onClose, onSaved }) {
  const isEditing = Boolean(game)
  const [values, setValues] = useState(() => ({
    sport: game?.sport ?? SPORT_OPTIONS[0].value,
    title: game?.title ?? '',
    home_team: game?.home_team ?? '',
    away_team: game?.away_team ?? '',
    date: game?.date ?? today(),
    time: game?.time ?? '',
    end_time: game?.end_time ?? '',
    ...initialVenue(game),
    location: game?.location ?? '',
    status: game?.status ?? GAME_STATUS.SCHEDULED,
    description: game?.description ?? '',
    home_score: '',
    away_score: '',
  }))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const titleId = useId()
  const fieldId = useId()
  const firstRef = useRef(null)

  const set = (field) => (event) => setValues((prev) => ({ ...prev, [field]: event.target.value }))

  // Tipo de lugar y cancha según lo elegido
  const isCourtChoice = (choice) => choice.startsWith(COURT_PREFIX)
  const venueType =
    values.place === PLACE.EXTERNAL
      ? VENUE_TYPES.EXTERNAL.value
      : isCourtChoice(values.choice)
        ? VENUE_TYPES.COURT.value
        : values.choice || null
  const isCourt = venueType === VENUE_TYPES.COURT.value
  const courtId = isCourt ? Number(values.choice.slice(COURT_PREFIX.length)) : null
  const asksLocation = venueType === VENUE_TYPES.UVAQ_OTHER.value || venueType === VENUE_TYPES.EXTERNAL.value

  // Canchas activas (más la del partido si ya se desactivó, para no perderla), primero las del deporte elegido
  const sameSport = (court) => court.sport === values.sport
  const courtOptions = courts
    .filter((court) => court.is_active || court.id === game?.court?.id)
    .sort((a, b) => (sameSport(a) === sameSport(b) ? a.name.localeCompare(b.name, 'es') : sameSport(a) ? -1 : 1))

  // Horas: en cancha, las que se pueden apartar; si el partido ya tenía una que no está en la lista, se muestra
  // "(no disponible)" para no perderla, pero hay que elegir una válida para guardar.
  const hourOptions = isCourt ? COURT_SLOTS : ALL_HOURS
  const timeIsValid = hourOptions.includes(values.time)
  const endOptions = isCourt ? endHourOptions(values.time) : []
  const endIsValid = !isCourt || endOptions.includes(values.end_time)

  // Al cambiar de lugar o de hora de inicio, se borran las horas que ya no sirven
  const fixHours = (next) => {
    const nextIsCourt = next.place === PLACE.UVAQ && isCourtChoice(next.choice)
    const time = (nextIsCourt ? COURT_SLOTS : ALL_HOURS).includes(next.time) ? next.time : ''
    const end_time = nextIsCourt && endHourOptions(time).includes(next.end_time) ? next.end_time : ''
    return { ...next, time, end_time }
  }
  const update = (changes) => setValues((prev) => fixHours({ ...prev, ...changes }))

  // Fecha pasada: se puede capturar el marcador de una vez (no en uno terminado: ese se corrige con "Corregir
  // resultado"; ni si se va a cancelar)
  const dateIsValid = isValidDate(values.date)
  const isPastDate = dateIsValid && values.date < today()
  const closedDay = isCourt && dateIsValid && !COURT_DAYS.includes(weekdayOf(values.date))
  const canScore = isPastDate && game?.status !== GAME_STATUS.FINISHED && values.status !== GAME_STATUS.CANCELLED
  const scoresFilled = values.home_score !== '' || values.away_score !== ''
  const scoresValid = isScore(values.home_score) && isScore(values.away_score)
  const withScore = canScore && scoresValid

  // Disponibilidad de la cancha (solo si el partido la va a apartar: en cancha, de hoy en adelante y no cancelado)
  const checksCourt =
    isCourt && dateIsValid && !isPastDate && !closedDay && values.status !== GAME_STATUS.CANCELLED && timeIsValid && endIsValid
  const availability = useCourtAvailability({
    courtId,
    date: values.date,
    start: values.time,
    end: values.end_time,
    gameId: game?.id,
    enabled: checksCourt,
  })
  const courtBusy = checksCourt && availability.busy.length > 0

  // Lo que se manda al backend (los vacíos van como null; lo que no corresponde al lugar, también)
  const location = values.location.trim()
  const payload = {
    sport: values.sport,
    title: values.title.trim(),
    home_team: values.home_team.trim(),
    away_team: values.away_team.trim(),
    date: values.date,
    time: values.time,
    venue_type: venueType,
    court_id: courtId,
    end_time: isCourt ? values.end_time : null,
    location: asksLocation ? location || null : null,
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
        venue_type: game.venue_type,
        court_id: game.court?.id ?? null,
        end_time: game.end_time,
        location: game.location,
        description: game.description,
        status: game.status,
      }
    : {}
  const changes = isEditing
    ? Object.fromEntries(Object.entries(payload).filter(([key, value]) => value !== original[key]))
    : payload

  const sameTeams = payload.home_team && payload.home_team.toLowerCase() === payload.away_team.toLowerCase()
  const venueValid =
    Boolean(venueType) &&
    (!isCourt || (endIsValid && !closedDay)) &&
    (venueType !== VENUE_TYPES.UVAQ_OTHER.value || location.length >= MIN_LOCATION)
  const valid =
    payload.title.length >= MIN_GAME_TITLE &&
    payload.home_team &&
    payload.away_team &&
    !sameTeams &&
    dateIsValid &&
    timeIsValid && // la hora de inicio es obligatoria y exacta
    venueValid &&
    !courtBusy &&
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
      // 409: la cancha ya está apartada (el mensaje del backend trae el horario y el propósito)
      setError(getErrorMessage(err))
      setSaving(false)
    }
  }

  const id = (name) => `${fieldId}-${name}`

  return (
    <Modal open onClose={onClose} closeDisabled={saving} labelledBy={titleId} initialFocusRef={firstRef}>
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 id={titleId} className="text-lg font-semibold text-gray-900">
            {isEditing ? 'Editar partido' : 'Nuevo partido'}
          </h2>
          <button type="button" onClick={onClose} disabled={saving} aria-label="Cerrar" className="rounded-full p-1.5 text-gray-500 hover:bg-white/[0.06] disabled:opacity-50">
            <X className="size-5" aria-hidden="true" />
          </button>
        </header>

        {/* El scroll va en este div y no en el <fieldset>: un fieldset con display grid no se encoge bien dentro del
            flex del modal y el contenido de abajo se cortaba. Así el encabezado y los botones quedan siempre a la vista. */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <fieldset disabled={saving} className="grid min-w-0 grid-cols-1 gap-4 px-5 py-5 sm:grid-cols-2">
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

          {/* ¿Dónde se juega? */}
          <fieldset className="grid gap-3 rounded-lg border border-line p-3 sm:col-span-2 sm:grid-cols-2">
            <legend className="px-1 text-sm font-medium text-gray-700">¿Dónde se juega?</legend>
            <div role="radiogroup" aria-label="Dónde se juega" className="flex gap-2 sm:col-span-2">
              {[
                { value: PLACE.UVAQ, label: 'UVAQ' },
                { value: PLACE.EXTERNAL, label: 'Externo' },
              ].map((option) => (
                <label
                  key={option.value}
                  className={`flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium has-focus-visible:ring-2 has-focus-visible:ring-primary/40 ${
                    values.place === option.value ? 'border-primary bg-primary/10 text-link' : 'border-line-strong text-gray-700 hover:bg-white/[0.04]'
                  }`}
                >
                  <input
                    type="radio"
                    name={id('place')}
                    value={option.value}
                    checked={values.place === option.value}
                    onChange={() => update({ place: option.value })}
                    className="sr-only"
                  />
                  {option.label}
                </label>
              ))}
            </div>

            {values.place === PLACE.UVAQ ? (
              <>
                <div className={venueType === VENUE_TYPES.UVAQ_OTHER.value ? '' : 'sm:col-span-2'}>
                  <label htmlFor={id('venue')} className={LABEL_CLASS}>
                    Lugar <span className="text-red-600" aria-hidden="true">*</span>
                  </label>
                  <select id={id('venue')} required value={values.choice} onChange={(e) => update({ choice: e.target.value })} className={INPUT_CLASS}>
                    <option value="" disabled>
                      Elige el lugar
                    </option>
                    {courtOptions.length > 0 && (
                      <optgroup label="Canchas">
                        {courtOptions.map((court) => (
                          <option key={court.id} value={`${COURT_PREFIX}${court.id}`}>
                            {court.name}
                            {court.is_active ? '' : ' (inactiva)'}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <option value={VENUE_TYPES.AUDITORIUM.value}>{VENUE_TYPES.AUDITORIUM.label}</option>
                    <option value={VENUE_TYPES.UVAQ_OTHER.value}>Otro</option>
                  </select>
                </div>
                {venueType === VENUE_TYPES.UVAQ_OTHER.value && (
                  <div>
                    <label htmlFor={id('location')} className={LABEL_CLASS}>
                      ¿Dónde? <span className="text-red-600" aria-hidden="true">*</span>
                    </label>
                    <input
                      id={id('location')}
                      required
                      minLength={MIN_LOCATION}
                      value={values.location}
                      onChange={set('location')}
                      maxLength={MAX_LOCATION}
                      placeholder="Ej. Gimnasio"
                      className={INPUT_CLASS}
                    />
                  </div>
                )}
              </>
            ) : (
              <div className="sm:col-span-2">
                <label htmlFor={id('location')} className={LABEL_CLASS}>
                  ¿Dónde? (por ejemplo, la escuela o la dirección)
                </label>
                <input id={id('location')} value={values.location} onChange={set('location')} maxLength={MAX_LOCATION} className={INPUT_CLASS} />
              </div>
            )}
          </fieldset>

          <div>
            <label htmlFor={id('date')} className={LABEL_CLASS}>
              Fecha
            </label>
            <input id={id('date')} type="date" value={values.date} onChange={set('date')} className={INPUT_CLASS} />
          </div>
          <div className="hidden sm:block" />
          <div>
            <label htmlFor={id('time')} className={LABEL_CLASS}>
              Hora de inicio <span className="text-red-600" aria-hidden="true">*</span>
            </label>
            <select id={id('time')} required aria-required="true" value={values.time} onChange={(e) => update({ time: e.target.value })} className={INPUT_CLASS}>
              <option value="" disabled>
                Elige la hora
              </option>
              {values.time && !timeIsValid && (
                <option value={values.time} disabled>
                  {values.time} (no disponible)
                </option>
              )}
              {hourOptions.map((hour) => (
                <option key={hour} value={hour}>
                  {hour}
                </option>
              ))}
            </select>
          </div>
          {isCourt && (
            <div>
              <label htmlFor={id('end')} className={LABEL_CLASS}>
                Hora de fin <span className="text-red-600" aria-hidden="true">*</span>
              </label>
              <select
                id={id('end')}
                required
                aria-required="true"
                disabled={!timeIsValid}
                value={values.end_time}
                onChange={set('end_time')}
                className={INPUT_CLASS}
              >
                <option value="" disabled>
                  {timeIsValid ? 'Elige la hora' : 'Primero la hora de inicio'}
                </option>
                {endOptions.map((hour) => (
                  <option key={hour} value={hour}>
                    {hour}
                  </option>
                ))}
              </select>
            </div>
          )}

          {isCourt && (
            <div className="space-y-1 text-sm sm:col-span-2">
              <p className="text-xs text-gray-500">
                {`La cancha se aparta de la hora de inicio a la de fin (de 1 a ${MAX_GAME_HOURS} horas, de ${COURT_HOURS.open} a ${COURT_HOURS.close}). Solo de lunes a sábado.`}
              </p>
              {closedDay && <p className="text-red-600">{CLOSED_DAY_MESSAGE}.</p>}
              {isPastDate && <p className="text-gray-600">Como la fecha ya pasó, no se apartará la cancha.</p>}
              {checksCourt && <Availability availability={availability} />}
            </div>
          )}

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
        </div>

        {error && (
          <p role="alert" className="mx-5 mb-3 rounded-lg bg-red-500/10 p-3 text-sm text-red-700">
            {error}
          </p>
        )}

        <footer className="flex flex-col-reverse gap-2 border-t border-line px-5 py-4 sm:flex-row sm:justify-end">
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

// Indicador de disponibilidad de la cancha para el horario elegido
function Availability({ availability }) {
  const { loading, error, busy, overridden, pendingClashes } = availability
  if (loading) {
    return (
      <p role="status" className="flex items-center gap-1.5 text-gray-500">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        Revisando disponibilidad...
      </p>
    )
  }
  if (error) return <p className="text-red-600">No se pudo revisar la disponibilidad. {error}</p>
  if (busy.length > 0) {
    return (
      <ul role="status" className="space-y-0.5 font-medium text-red-600">
        {busy.map((block) => (
          <li key={block.id} className="flex items-start gap-1.5">
            <CircleX className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              Ocupado de {block.start_time} a {block.end_time} ({block.purpose})
            </span>
          </li>
        ))}
      </ul>
    )
  }
  return (
    <div role="status" className="space-y-0.5">
      <p className="flex items-center gap-1.5 font-medium text-green-700">
        <CircleCheck className="size-4 shrink-0" aria-hidden="true" />
        Disponible
      </p>
      {/* Apartados aprobados de Alumnos o Docentes: el partido oficial les gana el horario */}
      {overridden.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-amber-800">
          <p className="flex items-start gap-1.5 font-medium">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {overridden.length === 1
              ? 'Se cancelará 1 apartado ya aprobado en ese horario:'
              : `Se cancelarán ${overridden.length} apartados ya aprobados en ese horario:`}
          </p>
          <ul className="mt-1 ml-5.5 list-disc space-y-0.5 pl-4">
            {overridden.map((block) => (
              <li key={block.id}>
                {block.start_time}–{block.end_time} · {displayName(block.user)} ({block.purpose})
              </li>
            ))}
          </ul>
          <p className="mt-1 ml-5.5 text-xs">Les avisaremos que su apartado se canceló por un partido oficial.</p>
        </div>
      )}
      {pendingClashes > 0 && (
        <p className="flex items-start gap-1.5 text-amber-700">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {pendingClashes === 1
            ? 'Se rechazará 1 solicitud pendiente en ese horario'
            : `Se rechazarán ${pendingClashes} solicitudes pendientes en ese horario`}
        </p>
      )}
    </div>
  )
}

export default GameFormModal
