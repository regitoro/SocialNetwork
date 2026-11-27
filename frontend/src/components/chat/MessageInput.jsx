import { useRef, useState } from 'react'
import { SendHorizontal } from 'lucide-react'
import { MAX_MESSAGE_LENGTH, MESSAGE_COUNTER_FROM, TYPING_THROTTLE_MS } from '../../constants/chat.js'
import { useAutoResize } from '../../hooks/useAutoResize.js'

const MAX_HEIGHT = 128 // px: unas 5 líneas; después aparece scroll dentro de la caja

// Caja para escribir un mensaje.
// - Crece con el texto (hasta unas 5 líneas). Enter envía; Shift+Enter hace un salto de línea.
// - Muestra un contador al acercarse al límite de caracteres.
// - onSend(content): recibe el texto ya sin espacios sobrantes. No espera la respuesta (el envío es optimista).
// - onTyping(): avisa "escribiendo...", como máximo una vez cada TYPING_THROTTLE_MS.
// - initialValue (opcional): texto ya escrito al abrir (ej. "Hola, me interesa tu producto..."); no se envía solo.
function MessageInput({ onSend, onTyping, initialValue = '' }) {
  const [value, setValue] = useState(initialValue)
  const textareaRef = useRef(null)
  const lastTypingRef = useRef(0)
  useAutoResize(textareaRef, value, MAX_HEIGHT)

  const content = value.trim()
  const tooLong = content.length > MAX_MESSAGE_LENGTH
  const canSend = content.length > 0 && !tooLong

  const send = () => {
    if (!canSend) return
    onSend(content)
    setValue('')
    lastTypingRef.current = 0 // el siguiente mensaje vuelve a avisar enseguida
    textareaRef.current?.focus()
  }

  const handleChange = (event) => {
    setValue(event.target.value)
    const now = Date.now()
    if (event.target.value.trim() && now - lastTypingRef.current >= TYPING_THROTTLE_MS) {
      lastTypingRef.current = now
      onTyping?.()
    }
  }

  const handleKeyDown = (event) => {
    // isComposing: no enviar a medio escribir un acento o un carácter con el teclado del sistema
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      send()
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        send()
      }}
      className="border-t border-gray-200 bg-surface p-3"
    >
      <div className="flex items-end gap-2">
        <label htmlFor="message-input" className="sr-only">
          Escribe un mensaje
        </label>
        <textarea
          id="message-input"
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          placeholder="Escribe un mensaje..."
          className="max-h-32 min-h-10 flex-1 resize-none rounded-2xl border border-gray-300 px-4 py-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
        />
        <button
          type="submit"
          disabled={!canSend}
          aria-label="Enviar mensaje"
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-white hover:bg-primary-dark disabled:opacity-40"
        >
          <SendHorizontal className="size-5" aria-hidden="true" />
        </button>
      </div>
      {content.length >= MESSAGE_COUNTER_FROM && (
        <p className={`mt-1 text-right text-xs ${tooLong ? 'font-semibold text-red-600' : 'text-gray-500'}`}>
          {content.length}/{MAX_MESSAGE_LENGTH}
        </p>
      )}
    </form>
  )
}

export default MessageInput
