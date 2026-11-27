import { useParams } from 'react-router-dom'
import { MessagesSquare } from 'lucide-react'
import { usePageTitle } from '../hooks/usePageTitle.js'
import ConversationList from '../components/chat/ConversationList.jsx'
import ChatWindow from '../components/chat/ChatWindow.jsx'
import { CHAT_KINDS } from '../constants/chat.js'

// Página /chat y /chat/:conversationId.
// - Escritorio (lg+): dos paneles, la bandeja a la izquierda y la conversación abierta a la derecha.
// - Celular/tablet: uno a la vez. Sin conversación abierta se ve la bandeja; con una abierta, la conversación
//   (con su botón para regresar).
// La bandeja no se vuelve a montar al cambiar de conversación (misma ruta), así no se recarga ni pierde el scroll.
function Chat() {
  const { conversationId } = useParams()
  const activeId = conversationId ? Number(conversationId) : null
  usePageTitle('Mensajes')

  return (
    <div className="flex h-full overflow-hidden bg-surface lg:border-x lg:border-gray-200">
      <aside
        aria-label="Conversaciones"
        className={`${conversationId ? 'hidden lg:flex' : 'flex'} w-full flex-col border-gray-200 lg:w-80 lg:shrink-0 lg:border-r`}
      >
        <h1 className="flex h-14 shrink-0 items-center border-b border-gray-200 px-4 text-lg font-bold text-gray-900">
          Mensajes
        </h1>
        <ConversationList activeId={activeId} />
      </aside>

      <section className={`${conversationId ? 'flex' : 'hidden lg:flex'} min-w-0 flex-1 flex-col`}>
        {conversationId ? (
          // key: al pasar de una conversación a otra, su estado empieza de cero
          <ChatWindow key={conversationId} kind={CHAT_KINDS.PRIVATE} chatId={activeId} />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
            <MessagesSquare className="size-12 text-gray-300" aria-hidden="true" />
            <p className="mt-3 font-semibold text-gray-900">Tus mensajes</p>
            <p className="mt-1 text-sm text-gray-500">Elige una conversación para verla aquí.</p>
          </div>
        )}
      </section>
    </div>
  )
}

export default Chat
