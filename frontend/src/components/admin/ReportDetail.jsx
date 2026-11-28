import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { Ban, CircleCheck, ExternalLink, ShieldAlert, Trash2, X, XCircle } from 'lucide-react'
import * as adminApi from '../../api/admin.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { REPORT_ACTIONS, REPORT_STATUS, REPORT_TARGETS } from '../../constants/reports.js'
import { profilePath } from '../../constants/users.js'
import { formatDateTime } from '../../utils/timeAgo.js'
import Avatar from '../ui/Avatar.jsx'
import ConfirmDialog from '../ui/ConfirmDialog.jsx'
import ModerationDialog from '../ui/ModerationDialog.jsx'
import Modal from '../ui/Modal.jsx'
import { CategoryBadge, DeletedBadge, ReportStatusBadge, SameTargetBadge, TargetTypeLabel } from './ReportBadges.jsx'
import { displayName } from '../../utils/username.js'
import UserName from '../ui/UserName.jsx'

// Qué se borra con "Eliminar contenido" según el tipo
const DELETE_MESSAGES = {
  [REPORT_TARGETS.POST]: 'Se borrará la publicación con sus likes y comentarios.',
  [REPORT_TARGETS.COMMENT]: 'Se borrará el comentario.',
  [REPORT_TARGETS.MESSAGE]: 'Se borrará el mensaje de la conversación.',
  [REPORT_TARGETS.GROUP_MESSAGE]: 'Se borrará el mensaje del chat del grupo.',
  [REPORT_TARGETS.MARKETPLACE_POST]: 'Se borrará el producto con sus imágenes y preguntas.',
  [REPORT_TARGETS.MARKETPLACE_COMMENT]: 'Se borrará la pregunta.',
}

// Acciones que piden el motivo (ModerationDialog en lugar de ConfirmDialog): el autor recibe un aviso
const MODERATION_ACTIONS = [REPORT_ACTIONS.WARN, REPORT_ACTIONS.DELETE_CONTENT]

// Texto del ModerationDialog de cada acción con motivo
function getModerationProps(action, report) {
  const others =
    report.same_target_count > 1 ? ' También se resolverán los demás reportes pendientes de este contenido.' : ''
  const author = report.reported_user ? displayName(report.reported_user) : 'el autor'
  if (action === REPORT_ACTIONS.WARN) {
    return {
      title: `¿Enviar una advertencia a ${author}?`,
      description: `El contenido no se borra. ${author} verá el aviso la próxima vez que entre y el reporte quedará revisado.${others}`,
      confirmLabel: 'Enviar advertencia',
      loadingLabel: 'Enviando...',
      danger: false,
    }
  }
  return {
    title: '¿Eliminar el contenido?',
    description: `${DELETE_MESSAGES[report.target_type] ?? ''} Esta acción no se puede deshacer.${others}`,
    confirmLabel: 'Eliminar',
    loadingLabel: 'Eliminando...',
    danger: true,
    alsoWarnOption: true,
  }
}

// Texto del diálogo de confirmación de cada acción
function getConfirmProps(action, report) {
  const others =
    report.same_target_count > 1 ? ' También se resolverán los demás reportes pendientes de este contenido.' : ''
  switch (action) {
    case REPORT_ACTIONS.DISMISS:
      return {
        title: '¿Descartar el reporte?',
        message: `El contenido no infringe las normas y se queda como está.${others}`,
        confirmLabel: 'Descartar',
        loadingLabel: 'Descartando...',
        danger: false,
      }
    case REPORT_ACTIONS.REVIEW:
      return {
        title: '¿Marcar como revisado?',
        message: `El reporte se marcará como revisado sin hacer nada más.${others}`,
        confirmLabel: 'Marcar como revisado',
        loadingLabel: 'Guardando...',
        danger: false,
      }
    default:
      return {
        title: `¿Suspender a ${displayName(report.reported_user)}?`,
        message: `Se cerrará su sesión en todos sus dispositivos y sus publicaciones dejarán de verse hasta que reactives la cuenta (desde la pestaña Usuarios).${others}`,
        confirmLabel: 'Suspender',
        loadingLabel: 'Suspendiendo...',
        danger: true,
      }
  }
}

function UserLink({ user, fallback }) {
  if (!user) return <span className="text-sm text-gray-500 italic">{fallback}</span>
  return (
    <Link to={profilePath(user.username)} className="flex min-w-0 items-center gap-2 hover:underline">
      <Avatar name={user.full_name || user.username} src={user.avatar_url} size="sm" />
      <UserName user={user} layout="stacked" link={false} />
    </Link>
  )
}

function Field({ label, children }) {
  return (
    <div className="min-w-0">
      <dt className="mb-1 text-xs font-semibold tracking-wide text-gray-500 uppercase">{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

// Panel con un reporte completo y, si está pendiente, sus acciones: Descartar, Marcar como revisado y Suspender con
// ConfirmDialog; Enviar advertencia y Eliminar contenido con ModerationDialog (motivo obligatorio, mensaje opcional y,
// al eliminar, "Enviar también una advertencia").
// onResolved(result, action): result = { report, resolved_count, pending_count } de la API.
function ReportDetail({ report, onClose, onResolved }) {
  const { user: me } = useAuth()
  const [action, setAction] = useState(null) // acción esperando confirmación
  const titleId = useId()
  const isPending = report.status === REPORT_STATUS.PENDING

  const canDelete = report.target_type !== REPORT_TARGETS.USER && report.target_exists
  const canSuspend = Boolean(report.reported_user) && report.reported_user.id !== me.id
  const canWarn = Boolean(report.reported_user)
  const needsReason = MODERATION_ACTIONS.includes(action)

  // Si falla, el diálogo muestra el error y se queda abierto. extra: { reason_category, message, also_warn? }
  const confirm = async (extra) => {
    const result = await adminApi.resolveReport(report.id, action, extra)
    onResolved(result, action)
  }

  const actionButton = 'flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold'

  return (
    // Mientras se confirma una acción, el panel no se cierra (el clic en el diálogo cuenta como "fuera")
    <Modal open onClose={onClose} closeDisabled={action !== null} labelledBy={titleId}>
      <header className="flex items-center justify-between gap-3 border-b border-gray-100 px-5 py-4">
        <h2 id={titleId} className="text-lg font-semibold text-gray-900">
          Reporte #{report.id}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="rounded-full p-1.5 text-gray-500 hover:bg-gray-100"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </header>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5">
        <div className="flex flex-wrap items-center gap-2">
          <CategoryBadge category={report.category} />
          <TargetTypeLabel type={report.target_type} />
          <ReportStatusBadge status={report.status} />
          <SameTargetBadge count={report.same_target_count} />
          {!report.target_exists && <DeletedBadge />}
        </div>

        <section>
          <div className="mb-1 flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-gray-900">Contenido reportado</h3>
            {report.target_link && (
              <Link
                to={report.target_link}
                className="flex items-center gap-1 text-sm font-semibold text-link hover:underline"
              >
                Ver contenido
                <ExternalLink className="size-3.5" aria-hidden="true" />
              </Link>
            )}
          </div>
          <p className="max-h-60 overflow-y-auto rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm break-words whitespace-pre-wrap text-gray-800">
            {report.target_snapshot || <span className="text-gray-400 italic">Sin texto</span>}
          </p>
          <p className="mt-1 text-xs text-gray-500">
            {report.target_type === REPORT_TARGETS.MESSAGE
              ? 'Es un mensaje privado: solo se muestra el mensaje reportado, no la conversación.'
              : report.target_type === REPORT_TARGETS.GROUP_MESSAGE
                ? 'Es un mensaje del chat de un grupo: solo se muestra el mensaje reportado, no el chat.'
                : 'Copia guardada al momento de reportar.'}
          </p>
        </section>

        <section>
          <h3 className="mb-1 text-sm font-semibold text-gray-900">Detalles de quien reportó</h3>
          {report.details ? (
            <p className="text-sm break-words whitespace-pre-wrap text-gray-700">{report.details}</p>
          ) : (
            <p className="text-sm text-gray-400 italic">Sin detalles</p>
          )}
        </section>

        <dl className="grid gap-4 sm:grid-cols-2">
          <Field label="Reportado por">
            <UserLink user={report.reporter} fallback="Cuenta eliminada" />
          </Field>
          <Field label="Autor del contenido">
            <UserLink user={report.reported_user} fallback="Cuenta eliminada" />
          </Field>
          <Field label="Fecha del reporte">
            <span className="text-sm text-gray-700">{formatDateTime(report.created_at)}</span>
          </Field>
          {!isPending && (
            <Field label={report.status === REPORT_STATUS.DISMISSED ? 'Descartado por' : 'Revisado por'}>
              <UserLink user={report.reviewed_by} fallback="Cuenta eliminada" />
              {report.reviewed_at && (
                <span className="mt-1 block text-xs text-gray-500">{formatDateTime(report.reviewed_at)}</span>
              )}
            </Field>
          )}
        </dl>
      </div>

      {isPending && (
        <footer className="grid grid-cols-1 gap-2 border-t border-gray-100 px-5 py-4 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setAction(REPORT_ACTIONS.DISMISS)}
            className={`${actionButton} border border-gray-300 text-gray-700 hover:bg-gray-50`}
          >
            <XCircle className="size-4" aria-hidden="true" />
            Descartar
          </button>
          <button
            type="button"
            onClick={() => setAction(REPORT_ACTIONS.REVIEW)}
            className={`${actionButton} bg-primary text-white hover:bg-primary-dark`}
          >
            <CircleCheck className="size-4" aria-hidden="true" />
            Marcar como revisado
          </button>
          {canDelete && (
            <button
              type="button"
              onClick={() => setAction(REPORT_ACTIONS.DELETE_CONTENT)}
              className={`${actionButton} bg-red-600 text-white hover:bg-red-500`}
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Eliminar contenido
            </button>
          )}
          {canWarn && (
            <button
              type="button"
              onClick={() => setAction(REPORT_ACTIONS.WARN)}
              className={`${actionButton} border border-amber-300 text-amber-700 hover:bg-amber-50`}
            >
              <ShieldAlert className="size-4" aria-hidden="true" />
              Enviar advertencia
            </button>
          )}
          {canSuspend && (
            <button
              type="button"
              onClick={() => setAction(REPORT_ACTIONS.SUSPEND_USER)}
              className={`${actionButton} border border-red-300 text-red-700 hover:bg-red-50`}
            >
              <Ban className="size-4" aria-hidden="true" />
              Suspender usuario
            </button>
          )}
        </footer>
      )}

      <ConfirmDialog
        open={action !== null && !needsReason}
        {...(action && !needsReason ? getConfirmProps(action, report) : {})}
        onConfirm={() => confirm()}
        onClose={() => setAction(null)}
      />
      <ModerationDialog
        open={needsReason}
        {...(needsReason ? getModerationProps(action, report) : {})}
        onConfirm={confirm}
        onClose={() => setAction(null)}
      />
    </Modal>
  )
}

export default ReportDetail
