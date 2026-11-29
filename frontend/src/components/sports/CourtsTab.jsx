import { useId, useState } from 'react'
import { useCourts } from '../../hooks/useCourts.js'
import { getSport } from '../../constants/sports.js'
import CourtSchedule from './CourtSchedule.jsx'
import { INPUT_CLASS, LABEL_CLASS } from './styles.js'
import DelayedSkeleton from '../ui/DelayedSkeleton.jsx'

// Pestaña "Canchas": selector de cancha (solo las activas), la leyenda y su cuadrícula semanal para apartar.
function CourtsTab() {
  const { courts, loading, error } = useCourts()
  const [courtId, setCourtId] = useState(null) // null = la primera
  const selectId = useId()
  const court = courts.find((c) => c.id === courtId) ?? courts[0]

  if (loading) {
    return (
      <DelayedSkeleton>
        <div className="h-96 animate-pulse rounded-[var(--radius-card)] bg-gray-200" aria-label="Cargando canchas" />
      </DelayedSkeleton>
    )
  }
  if (error) return <p className="rounded-[var(--radius-card)] border border-red-500/25 bg-surface p-4 text-sm text-red-700">No se pudieron cargar las canchas. {error}</p>
  if (!court) {
    return (
      <p className="rounded-[var(--radius-card)] border border-dashed border-line-strong bg-surface/60 px-4 py-8 text-center text-sm text-gray-500">
        Todavía no hay canchas disponibles.
      </p>
    )
  }

  return (
    <div className="space-y-4 motion-safe:animate-fade-in">
      <div className="max-w-sm">
        <label htmlFor={selectId} className={LABEL_CLASS}>
          Cancha
        </label>
        <select id={selectId} value={court.id} onChange={(e) => setCourtId(Number(e.target.value))} className={INPUT_CLASS}>
          {courts.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} · {getSport(c.sport).label}
            </option>
          ))}
        </select>
      </div>
      {/* Sin key: al cambiar de cancha la cuadrícula no se vuelve a montar (no se vacía ni salta de alto); se queda en
          la misma semana y muestra lo anterior atenuado hasta que llega el horario de la nueva cancha */}
      <CourtSchedule court={court} />
    </div>
  )
}

export default CourtsTab
