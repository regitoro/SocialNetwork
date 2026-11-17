import { UserCheck, UserX } from 'lucide-react'
import { ROLES } from '../../constants/roles.js'

const ROLE_OPTIONS = Object.values(ROLES)

// Insignia del estado de una cuenta: verde "Activo" o roja "Suspendido"
export function UserStatusBadge({ isActive }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
        isActive ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
      }`}
    >
      {isActive ? 'Activo' : 'Suspendido'}
    </span>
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
      aria-label={`Rol de ${user.username}`}
      className="w-full rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-800 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-500 lg:w-40"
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
      className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium whitespace-nowrap ${
        user.is_active
          ? 'border-red-200 text-red-700 hover:bg-red-50'
          : 'border-green-200 text-green-700 hover:bg-green-50'
      }`}
    >
      <Icon className="size-4" aria-hidden="true" />
      {user.is_active ? 'Suspender' : 'Reactivar'}
    </button>
  )
}
