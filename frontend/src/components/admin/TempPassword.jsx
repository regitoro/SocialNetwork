import { useId, useState } from 'react'
import { Check, Copy, KeyRound, TriangleAlert } from 'lucide-react'
import Modal from '../ui/Modal.jsx'
import { displayName } from '../../utils/username.js'

// Contraseña temporal que generó el backend (al crear un usuario o restablecer su contraseña). Se muestra UNA sola
// vez: el backend no la guarda (solo su hash) y no hay forma de volver a verla.

// Recuadro con la contraseña, botón de copiar y el aviso de que no se volverá a mostrar
// user: { username, full_name } (el que devolvió el backend)
export function TempPasswordNotice({ user, password }) {
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(password)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false) // sin permiso para el portapapeles: se puede seleccionar el texto a mano
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-700">
        Contraseña temporal de <strong>{displayName(user)}</strong> (@{user.username}). Al entrar tendrá que cambiarla. También se envió como correo
        simulado.
      </p>
      <div className="flex items-center gap-2 rounded-lg border border-gray-300 bg-gray-50 p-2">
        <KeyRound className="ml-1 size-4 shrink-0 text-gray-500" aria-hidden="true" />
        <code className="min-w-0 flex-1 truncate font-mono text-base font-semibold tracking-wide text-gray-900 select-all">
          {password}
        </code>
        <button
          type="button"
          onClick={copy}
          className="flex shrink-0 items-center gap-1.5 rounded-md bg-surface px-3 py-1.5 text-sm font-medium text-gray-700 shadow-sm ring-1 ring-gray-300 hover:bg-gray-50"
        >
          {copied ? <Check className="size-4 text-green-600" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
          <span aria-live="polite">{copied ? 'Copiada' : 'Copiar'}</span>
        </button>
      </div>
      <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        Guárdala ahora; no se volverá a mostrar.
      </p>
    </div>
  )
}

// Modal con la contraseña restablecida. result: { user, temp_password } o null (cerrado)
export function TempPasswordModal({ result, onClose }) {
  const titleId = useId()
  return (
    <Modal open={Boolean(result)} onClose={onClose} labelledBy={titleId} size="sm">
      {result && (
        <div className="p-5">
          <h2 id={titleId} className="mb-4 text-lg font-semibold text-gray-900">
            Contraseña restablecida
          </h2>
          <TempPasswordNotice user={result.user} password={result.temp_password} />
          <button
            type="button"
            onClick={onClose}
            className="mt-5 w-full rounded-lg bg-primary py-2 text-sm font-semibold text-white hover:bg-primary-dark"
          >
            Listo
          </button>
        </div>
      )}
    </Modal>
  )
}
