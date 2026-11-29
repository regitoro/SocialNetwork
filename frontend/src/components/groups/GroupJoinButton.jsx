import { useState } from 'react'
import { Clock, Loader2, LogIn, UserPlus } from 'lucide-react'
import * as groupsApi from '../../api/groups.js'
import { getErrorMessage } from '../../api/axios.js'
import { MEMBER_STATUS } from '../../constants/groups.js'
import { buttonClasses } from '../ui/buttonStyles.js'

// Botón para entrar a un grupo según tu estado (group.my_status):
// - sin membresía y público → "Unirse" (entras directo)
// - sin membresía y privado → "Solicitar unirse" (queda una solicitud que aprueba un admin)
// - solicitud pendiente → "Solicitud enviada" con la opción de cancelarla
// - ya eres miembro → no pinta nada (salir está en la página del grupo, con confirmación)
// onChange({ group, permissions }): la respuesta del backend, para actualizar la tarjeta o la página.
function GroupJoinButton({ group, onChange }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (group.my_status === MEMBER_STATUS.ACTIVE) return null

  const run = async (action) => {
    setBusy(true)
    setError('')
    try {
      onChange(await action(group.id))
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const spinner = busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />

  return (
    <div className="flex flex-col items-start gap-1">
      {group.my_status === MEMBER_STATUS.PENDING ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex h-8 items-center gap-1.5 rounded-[var(--radius-control)] border border-amber-500/30 bg-amber-500/10 px-3 text-[13px] font-medium text-amber-700">
            <Clock className="size-4" aria-hidden="true" />
            Solicitud enviada
          </span>
          <button
            type="button"
            onClick={() => run(groupsApi.cancelJoinRequest)}
            disabled={busy}
            className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-gray-600 hover:bg-white/[0.06] disabled:opacity-60"
          >
            {spinner}
            Cancelar
          </button>
        </div>
      ) : (
        // "Unirse" en el violeta de Equipos (aunque la tarjeta tenga el color de su grupo)
        <button
          type="button"
          onClick={() => run(groupsApi.joinGroup)}
          disabled={busy}
          data-accent="groups"
          className={buttonClasses({ variant: 'accent', size: 'sm' })}
        >
          {spinner ||
            (group.is_private ? <UserPlus className="size-4" aria-hidden="true" /> : <LogIn className="size-4" aria-hidden="true" />)}
          {group.is_private ? 'Solicitar unirse' : 'Unirse'}
        </button>
      )}
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  )
}

export default GroupJoinButton
