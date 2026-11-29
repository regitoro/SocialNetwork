import { Check, KeyRound, UserCheck, UserX, X, PencilLine } from 'lucide-react'
import { ROLES } from '../../constants/roles.js'
import { displayName } from '../../utils/username.js'

const ROLE_OPTIONS = Object.values(ROLES)

// En la tabla de escritorio (lg) no caben los textos de varios botones: solo el icono (con aria-label y title)
// hasta pantallas muy anchas (3xl, ~1700px: el sidebar le quita espacio a la tabla). En celular (tarjetas) sí se ve el texto.
const COMPACT_LABEL = 'lg:sr-only 3xl:not-sr-only'

// Insignia del estado de una cuenta: ámbar "Pendiente" (sin aprobar), verde "Activo" o roja "Suspendido".
// Debajo, "Contraseña temporal" si todavía no cambia la que le dio un Administrador.
export function UserStatusBadge({ user }) {
  const [label, tone] = !user.is_approved
    ? ['Pendiente', 'bg-amber-100 text-amber-800']
    : user.is_active
      ? ['Activo', 'bg-green-100 text-green-800']
      : ['Suspendido', 'bg-red-100 text-red-800']
  return (
    <span className="inline-flex flex-col items-start gap-0.5">
      <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>{label}</span>
      {user.is_approved && user.must_change_password && (
        <span className="text-[11px] whitespace-nowrap text-gray-500">Contraseña temporal</span>
      )}
    </span>
  )
}

// Aprobar / Rechazar una cuenta pendiente (el panel pide confirmación antes)
export function ApprovalButtons({ user, onApprove, onReject }) {
  return (
    <div className="flex gap-2">
      <button
        type="button"
        onClick={onApprove}
        title="Aprobar"
        aria-label={`Aprobar la cuenta de ${displayName(user)}`}
        className="flex items-center justify-center gap-1.5 rounded-lg bg-green-600 px-3 py-1.5 text-sm font-semibold whitespace-nowrap text-neutral-950 hover:bg-green-500"
      >
        <Check className="size-4" aria-hidden="true" />
        <span className={COMPACT_LABEL}>Aprobar</span>
      </button>
      <button
        type="button"
        onClick={onReject}
        title="Rechazar"
        aria-label={`Rechazar la cuenta de ${displayName(user)}`}
        className="flex items-center justify-center gap-1.5 rounded-lg border border-red-500/25 px-3 py-1.5 text-sm font-medium whitespace-nowrap text-red-700 hover:bg-red-500/10"
      >
        <X className="size-4" aria-hidden="true" />
        <span className={COMPACT_LABEL}>Rechazar</span>
      </button>
    </div>
  )
}

// "Corregir nombre": abre el modal para corregir el nombre completo (errores de escritura)
export function RenameButton({ user, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="Corregir nombre"
      aria-label={`Corregir el nombre de ${displayName(user)}`}
      className="flex items-center justify-center gap-1.5 rounded-lg border border-line-strong px-3 py-1.5 text-sm font-medium whitespace-nowrap text-gray-700 hover:bg-white/[0.04]"
    >
      <PencilLine className="size-4" aria-hidden="true" />
      <span className={COMPACT_LABEL}>Corregir nombre</span>
    </button>
  )
}

// "Restablecer contraseña": genera una contraseña temporal nueva (el panel pide confirmación y luego la muestra)
export function ResetPasswordButton({ user, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="Restablecer contraseña"
      aria-label={`Restablecer la contraseña de ${displayName(user)}`}
      className="flex items-center justify-center gap-1.5 rounded-lg border border-line-strong px-3 py-1.5 text-sm font-medium whitespace-nowrap text-gray-700 hover:bg-white/[0.04]"
    >
      <KeyRound className="size-4" aria-hidden="true" />
      <span className={COMPACT_LABEL}>Restablecer contraseña</span>
    </button>
  )
}

// Selector de rol de una fila del panel. No cambia nada por sí solo: avisa el rol elegido (onChange) y
// el panel pide confirmación antes de aplicarlo. Como es controlado (value = rol actual), si se cancela
// sigue mostrando el rol de antes. En tu propia fila aparece deshabilitado.
export function RoleSelect({ user, disabled, onChange }) {
  return (
    <select
      value={user.role}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      aria-label={`Rol de ${displayName(user)}`}
      className="w-full rounded-lg border border-line-strong bg-surface px-2 py-1.5 text-sm text-gray-800 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-500 lg:w-40"
    >
      {ROLE_OPTIONS.map((role) => (
        <option key={role} value={role}>
          {role}
        </option>
      ))}
    </select>
  )
}

// Botón "Suspender" / "Reactivar" según el estado. En tu propia fila se muestra "Eres tú" en su lugar.
export function StatusButton({ user, isMe, onClick }) {
  if (isMe) {
    return <span className="text-sm text-gray-500 italic">Eres tú</span>
  }

  const Icon = user.is_active ? UserX : UserCheck
  return (
    <button
      type="button"
      onClick={onClick}
      title={user.is_active ? 'Suspender' : 'Reactivar'}
      aria-label={`${user.is_active ? 'Suspender' : 'Reactivar'} la cuenta de ${displayName(user)}`}
      className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium whitespace-nowrap ${
        user.is_active
          ? 'border-red-500/25 text-red-700 hover:bg-red-500/10'
          : 'border-green-200 text-green-700 hover:bg-green-50'
      }`}
    >
      <Icon className="size-4" aria-hidden="true" />
      <span className={COMPACT_LABEL}>{user.is_active ? 'Suspender' : 'Reactivar'}</span>
    </button>
  )
}
