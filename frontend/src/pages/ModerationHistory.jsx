import { useEffect, useState } from 'react'
import { CircleCheck, RefreshCw, ShieldCheck } from 'lucide-react'
import * as moderationApi from '../api/moderation.js'
import { getErrorMessage } from '../api/axios.js'
import { SUSPENSION_NOTICE } from '../constants/moderation.js'
import { formatDateTime } from '../utils/timeAgo.js'
import { usePageTitle } from '../hooks/usePageTitle.js'
import PageHeader from '../components/PageHeader.jsx'
import DelayedSkeleton from '../components/ui/DelayedSkeleton.jsx'
import ModerationActionCard from '../components/moderation/ModerationActionCard.jsx'

// Página /avisos-moderacion (enlace en el menú del usuario y en las notificaciones de moderación): todos mis avisos,
// del más reciente al más antiguo, con la fecha en que presioné "Entendido". Nunca se muestra quién reportó ni quién
// moderó (el backend no lo manda).
function ModerationHistory() {
  usePageTitle('Avisos de moderación')
  const [reloadKey, setReloadKey] = useState(0)
  const [state, setState] = useState({ key: null, actions: [], error: '' })
  const loading = state.key !== reloadKey

  useEffect(() => {
    let cancelled = false
    moderationApi.getMyActions().then(
      (actions) => !cancelled && setState({ key: reloadKey, actions, error: '' }),
      (err) => !cancelled && setState({ key: reloadKey, actions: [], error: getErrorMessage(err) }),
    )
    return () => {
      cancelled = true
    }
  }, [reloadKey])

  return (
    <>
      <PageHeader title="Avisos de moderación" description="Advertencias y contenido tuyo que se eliminó por no cumplir las normas." />

      {loading ? (
        <DelayedSkeleton className="space-y-3">
          {[0, 1].map((i) => (
            <div key={i} className="h-40 animate-pulse rounded-[var(--radius-card)] bg-gray-200" />
          ))}
        </DelayedSkeleton>
      ) : state.error ? (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-[var(--radius-card)] border border-red-500/25 bg-red-500/10 p-4 text-sm text-red-700">
          <span>No se pudieron cargar tus avisos. {state.error}</span>
          <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="flex shrink-0 items-center gap-1.5 font-semibold hover:underline">
            <RefreshCw className="size-4" aria-hidden="true" />
            Reintentar
          </button>
        </div>
      ) : state.actions.length === 0 ? (
        <div className="flex flex-col items-center rounded-[var(--radius-card)] border border-dashed border-line-strong bg-surface/60 px-6 py-14 text-center motion-safe:animate-fade-in">
          <ShieldCheck className="size-10 text-green-600" aria-hidden="true" />
          <p className="mt-3 font-semibold text-gray-900">No tienes avisos de moderación</p>
          <p className="mt-1 text-sm text-gray-500">Gracias por respetar las normas de la comunidad.</p>
        </div>
      ) : (
        <div className="space-y-3 motion-safe:animate-fade-in">
          <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{SUSPENSION_NOTICE}.</p>
          <ul className="space-y-3">
            {state.actions.map((action) => (
              <li key={action.id} className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
                <ModerationActionCard
                  action={action}
                  footer={
                    action.acknowledged_at && (
                      <p className="flex items-center gap-1.5 text-xs text-gray-500">
                        <CircleCheck className="size-3.5 text-green-600" aria-hidden="true" />
                        Confirmado el {formatDateTime(action.acknowledged_at)}
                      </p>
                    )
                  }
                />
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}

export default ModerationHistory
