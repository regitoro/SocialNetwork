import ConfirmDialog from './ConfirmDialog.jsx'
import ModerationDialog from './ModerationDialog.jsx'

// Confirmación para borrar un contenido (post, comentario, producto, pregunta, noticia):
// - Si lo borra su autor (o el dueño del post o producto donde está el comentario): el ConfirmDialog de siempre.
// - Si lo borra un moderador (Administrador o admin del grupo; ver isModeratorDelete en utils/permissions.js):
//   ModerationDialog, que pide el motivo y un mensaje opcional; el autor recibe un aviso de moderación.
// onConfirm(moderation): moderation = { reason_category, message } o undefined (sin moderar). Se pasa tal cual a la
// función de la API (deletePost(id, moderation), etc.).
//
// <DeleteContentDialog open moderating={isModeratorDelete(user, post.author.id)} title=".." message=".."
//   onConfirm={(moderation) => borrar(id, moderation)} onClose={cerrar} />
function DeleteContentDialog({ open, moderating, title, message, onConfirm, onClose }) {
  if (moderating) {
    return (
      <ModerationDialog
        open={open}
        title={title}
        description={`${message} El autor recibirá un aviso con el motivo.`}
        onConfirm={(moderation) => onConfirm({ reason_category: moderation.reason_category, message: moderation.message })}
        onClose={onClose}
      />
    )
  }
  return <ConfirmDialog open={open} title={title} message={message} onConfirm={() => onConfirm(undefined)} onClose={onClose} />
}

export default DeleteContentDialog
