import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Loader2, MessageCircle } from 'lucide-react'
import * as chatApi from '../../api/chat.js'
import { getErrorMessage } from '../../api/axios.js'
import { chatPath } from '../../constants/chat.js'

// Botón "Enviar mensaje" del perfil: abre (o crea) la conversación con ese usuario y navega a ella.
// Quien lo usa lo muestra solo si el perfil trae can_message = true (el backend vuelve a validar).
function MessageButton({ userId }) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const handleClick = async () => {
    setBusy(true)
    setError('')
    try {
      const conversation = await chatApi.openConversation(userId)
      navigate(chatPath(conversation.id))
    } catch (err) {
      setError(getErrorMessage(err))
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col items-center sm:items-end">
      <button
        type="button"
        onClick={handleClick}
        disabled={busy}
        className="flex items-center justify-center gap-1.5 rounded-lg border border-gray-300 bg-surface px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
      >
        {busy ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <MessageCircle className="size-4" aria-hidden="true" />
        )}
        Enviar mensaje
      </button>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  )
}

export default MessageButton
