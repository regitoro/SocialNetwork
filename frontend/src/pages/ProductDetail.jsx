import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  CheckCircle2,
  Flag,
  Heart,
  Loader2,
  MessageCircle,
  PackageX,
  Pencil,
  RefreshCw,
  RotateCcw,
  Tag,
  Trash2,
} from 'lucide-react'
import * as marketplaceApi from '../api/marketplace.js'
import { getErrorMessage } from '../api/axios.js'
import { chatPath } from '../constants/chat.js'
import { MARKETPLACE_PATH, MAX_PRODUCT_COMMENT, contactDraft } from '../constants/marketplace.js'
import { REPORT_TARGETS } from '../constants/reports.js'
import { profilePath } from '../constants/users.js'
import { useAuth } from '../context/AuthContext.jsx'
import { usePageTitle } from '../hooks/usePageTitle.js'
import { formatPrice } from '../utils/formatPrice.js'
import { canDeleteProduct, canDeleteProductComment, canEditProduct } from '../utils/permissions.js'
import { formatDateTime, timeAgo } from '../utils/timeAgo.js'
import Avatar from '../components/ui/Avatar.jsx'
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx'
import DropdownMenu from '../components/ui/DropdownMenu.jsx'
import FeedbackToast from '../components/ui/FeedbackToast.jsx'
import ImageViewer from '../components/ui/ImageViewer.jsx'
import ReportDialog from '../components/ui/ReportDialog.jsx'
import CommentSection from '../components/posts/CommentSection.jsx'
import InterestButton from '../components/marketplace/InterestButton.jsx'
import ProductFormModal from '../components/marketplace/ProductFormModal.jsx'

const SECONDARY_BUTTON =
  'flex items-center justify-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50'

// Página /marketplace/:id: el producto completo (a donde llevan la cuadrícula, el chat, los reportes y las
// notificaciones). Corazón "Me interesa" (no en tus productos) y "Preguntas al vendedor" (CommentSection con la API
// del Marketplace; los comentarios del vendedor llevan la insignia "Vendedor").
// key={id}: al pasar de un producto a otro, todo empieza de cero.
function ProductDetailPage() {
  const { id } = useParams()
  return <ProductDetail key={id} id={id} />
}

function ProductDetail({ id }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  // status: loading | ready | not-found | error
  const [state, setState] = useState({ status: 'loading', product: null, error: '' })
  const [activeImage, setActiveImage] = useState(0)
  const [viewerIndex, setViewerIndex] = useState(null)
  const [editing, setEditing] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [reporting, setReporting] = useState(false)
  const [busy, setBusy] = useState(false) // contactar o cambiar la disponibilidad
  const [toast, setToast] = useState(null)
  const toastIdRef = useRef(0)
  const closeToast = useCallback(() => setToast(null), [])
  const notify = (tone, text) => setToast({ id: ++toastIdRef.current, tone, text })
  const { product } = state

  usePageTitle(product?.title ?? 'Producto')

  const fetchProduct = useCallback(
    () =>
      marketplaceApi.getProduct(id).then(
        (found) => setState({ status: 'ready', product: found, error: '' }),
        (err) => {
          // 404 (no existe, se borró o el vendedor está suspendido) y 400 (id inválido) → "no existe"
          const notFound = [400, 404].includes(err.response?.status)
          setState({ status: notFound ? 'not-found' : 'error', product: null, error: getErrorMessage(err) })
        },
      ),
    [id],
  )

  useEffect(() => {
    fetchProduct()
  }, [fetchProduct])

  const retry = () => {
    setState({ status: 'loading', product: null, error: '' })
    fetchProduct()
  }

  // "Volver": si llegaste desde la lista, regresa a ella con tus filtros; si abriste el enlace directo, a /marketplace
  const goBack = () => (location.key !== 'default' ? navigate(-1) : navigate(MARKETPLACE_PATH))
  const backButton = (
    <button
      type="button"
      onClick={goBack}
      className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      Marketplace
    </button>
  )

  if (state.status === 'loading') {
    return (
      <>
        {backButton}
        <ProductDetailSkeleton />
      </>
    )
  }

  if (state.status === 'not-found') {
    return (
      <>
        {backButton}
        <div className="flex flex-col items-center rounded-xl border border-dashed border-gray-300 bg-white px-6 py-12 text-center">
          <PackageX className="size-10 text-gray-400" aria-hidden="true" />
          <p className="mt-3 font-semibold text-gray-900">Este producto no existe o fue eliminado</p>
          <Link to={MARKETPLACE_PATH} className="mt-6 rounded-lg bg-primary px-4 py-2 font-semibold text-white hover:bg-primary-dark">
            Ir al Marketplace
          </Link>
        </div>
      </>
    )
  }

  if (state.status === 'error') {
    return (
      <>
        {backButton}
        <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-6 text-center">
          <p className="text-sm text-red-700">No se pudo cargar el producto. {state.error}</p>
          <button
            type="button"
            onClick={retry}
            className="flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-red-700 shadow-sm hover:bg-red-100"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Reintentar
          </button>
        </div>
      </>
    )
  }

  const isSeller = canEditProduct(user, product)
  const canDelete = canDeleteProduct(user, product)
  const images = product.images
  const shown = images[activeImage] ?? images[0]

  const setProduct = (updated) => setState((prev) => ({ ...prev, product: updated }))
  // Cambia solo algunos campos (el corazón y el contador de preguntas)
  const patchProduct = (changes) => setState((prev) => ({ ...prev, product: { ...prev.product, ...changes } }))

  // Crea o reutiliza la conversación y lleva al chat con el mensaje escrito (sin enviar)
  const contact = async () => {
    setBusy(true)
    try {
      const conversationId = await marketplaceApi.contactSeller(product.id)
      navigate(chatPath(conversationId), { state: { draft: contactDraft(product.title) } })
    } catch (err) {
      notify('error', getErrorMessage(err))
      setBusy(false)
    }
  }

  const toggleAvailable = async () => {
    setBusy(true)
    try {
      const updated = await marketplaceApi.updateProduct(product.id, { is_available: !product.is_available })
      setProduct(updated)
      notify('success', updated.is_available ? 'Disponible de nuevo' : 'Marcado como vendido')
    } catch (err) {
      notify('error', getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async () => {
    await marketplaceApi.deleteProduct(product.id)
    navigate(MARKETPLACE_PATH, { replace: true })
  }

  return (
    <>
      {backButton}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        {/* Galería: imagen principal y miniaturas; al tocar la principal se abre el visor */}
        <section aria-label="Imágenes del producto">
          <button
            type="button"
            onClick={() => setViewerIndex(activeImage)}
            aria-label="Ver imagen en grande"
            className="relative block aspect-square w-full overflow-hidden rounded-xl bg-gray-100 sm:aspect-[4/3]"
          >
            <img src={shown.url} alt={product.title} className="size-full object-contain" />
            {!product.is_available && (
              <span className="absolute top-3 left-3 rounded-md bg-gray-900/85 px-2.5 py-1 text-sm font-bold tracking-wide text-white uppercase">
                Vendido
              </span>
            )}
          </button>
          {images.length > 1 && (
            <ul className="mt-3 flex gap-2">
              {images.map((image, index) => (
                <li key={image.id}>
                  <button
                    type="button"
                    onClick={() => setActiveImage(index)}
                    aria-label={`Imagen ${index + 1}`}
                    aria-current={index === activeImage}
                    className={`block size-16 overflow-hidden rounded-lg sm:size-20 ${
                      index === activeImage ? 'ring-2 ring-primary ring-offset-2' : 'opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img src={image.url} alt="" className="size-full object-cover" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-4">
          <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <p className={`text-3xl font-bold ${product.is_free ? 'text-green-700' : 'text-gray-900'}`}>
                {formatPrice(product.price)}
              </p>
              <DropdownMenu
                label="Opciones del producto"
                items={[!isSeller && { label: 'Reportar', icon: Flag, onClick: () => setReporting(true) }]}
              />
            </div>
            <h1 className="mt-1 text-xl font-semibold break-words text-gray-900">{product.title}</h1>

            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  product.is_available ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-700'
                }`}
              >
                {product.is_available ? 'Disponible' : 'Vendido'}
              </span>
              <span className="flex items-center gap-1 text-gray-600">
                <Tag className="size-3.5" aria-hidden="true" />
                {product.category.name}
              </span>
              <span className="text-gray-400" aria-hidden="true">
                ·
              </span>
              <time dateTime={product.created_at} title={formatDateTime(product.created_at)} className="text-gray-500">
                {timeAgo(product.created_at)}
              </time>
              {product.is_edited && <span className="text-gray-400">(editado)</span>}
            </div>

            {product.likes_count > 0 && (
              <p className="mt-3 flex items-center gap-1.5 text-sm text-gray-600">
                <Heart className="size-4 fill-red-500 text-red-500" aria-hidden="true" />
                {product.likes_count === 1
                  ? 'A 1 persona le interesa'
                  : `A ${product.likes_count} personas les interesa`}
              </p>
            )}

            {/* Acciones: el comprador contacta y lo guarda; el vendedor cambia la disponibilidad, edita o borra */}
            <div className="mt-5 flex flex-col gap-2">
              {!isSeller && (
                <button
                  type="button"
                  onClick={contact}
                  disabled={busy || !product.is_available}
                  className="flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <MessageCircle className="size-4" aria-hidden="true" />}
                  {product.is_available ? 'Contactar al vendedor' : 'Ya no está disponible'}
                </button>
              )}
              {!isSeller && <InterestButton product={product} onChange={patchProduct} variant="full" />}
              {isSeller && (
                <button type="button" onClick={toggleAvailable} disabled={busy} className={SECONDARY_BUTTON}>
                  {product.is_available ? (
                    <CheckCircle2 className="size-4" aria-hidden="true" />
                  ) : (
                    <RotateCcw className="size-4" aria-hidden="true" />
                  )}
                  {product.is_available ? 'Marcar como vendido' : 'Disponible de nuevo'}
                </button>
              )}
              {(isSeller || canDelete) && (
                <div className="flex gap-2">
                  {isSeller && (
                    <button type="button" onClick={() => setEditing(true)} className={`${SECONDARY_BUTTON} flex-1`}>
                      <Pencil className="size-4" aria-hidden="true" />
                      Editar
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => setConfirmingDelete(true)}
                      className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-red-200 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                      Eliminar
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Vendedor */}
          <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold text-gray-900">Vendedor</h2>
            <Link to={profilePath(product.seller.username)} className="flex items-center gap-3 rounded-lg p-1 hover:bg-gray-50">
              <Avatar name={product.seller.username} src={product.seller.avatar_url} size="md" />
              <div className="min-w-0">
                <p className="truncate font-semibold text-gray-900">{product.seller.username}</p>
                <p className="truncate text-sm text-gray-500">{product.seller.role}</p>
              </div>
            </Link>
          </section>
        </div>

        <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm lg:col-start-1">
          <h2 className="mb-2 text-sm font-semibold text-gray-900">Descripción</h2>
          {product.description ? (
            <p className="break-words whitespace-pre-wrap text-gray-800">{product.description}</p>
          ) : (
            <p className="text-sm text-gray-500 italic">El vendedor no agregó una descripción.</p>
          )}
        </section>

        {/* Preguntas públicas al vendedor (comentarios). Vendido → ya no se pregunta, pero se leen las anteriores. */}
        <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm lg:col-start-1">
          <h2 className="px-5 pt-4 pb-3 text-sm font-semibold text-gray-900">
            Preguntas al vendedor {product.comments_count > 0 && <span className="text-gray-500">({product.comments_count})</span>}
          </h2>
          <CommentSection
            targetId={product.id}
            api={marketplaceApi.productCommentsApi}
            canDelete={(comment) => canDeleteProductComment(user, comment, product)}
            reportType={REPORT_TARGETS.MARKETPLACE_COMMENT}
            onCountChange={(comments_count) => patchProduct({ comments_count })}
            closedMessage={product.is_available ? null : 'Este producto ya no acepta preguntas'}
            authorBadge={(comment) =>
              comment.author.id === product.seller.id && (
                <span className="rounded-full bg-primary-light px-2 py-0.5 text-[11px] font-semibold text-primary">Vendedor</span>
              )
            }
            placeholder={isSeller ? 'Responde una pregunta...' : 'Pregúntale algo al vendedor...'}
            emptyText={isSeller ? 'Aún no te han hecho preguntas.' : 'Aún no hay preguntas. Sé el primero en preguntar.'}
            maxLength={MAX_PRODUCT_COMMENT}
          />
        </section>
      </div>

      {viewerIndex !== null && <ImageViewer images={images} startIndex={viewerIndex} onClose={() => setViewerIndex(null)} />}
      <ProductFormModal
        open={editing}
        product={product}
        onClose={() => setEditing(false)}
        onSaved={(updated) => {
          setProduct(updated)
          notify('success', 'Producto actualizado')
        }}
      />
      <ConfirmDialog
        open={confirmingDelete}
        title="¿Eliminar este producto?"
        message={
          isSeller
            ? 'Se borrará con sus imágenes. Tus conversaciones sobre él se conservan.'
            : 'Se borrará con sus imágenes. Esta acción no se puede deshacer.'
        }
        onConfirm={handleDelete}
        onClose={() => setConfirmingDelete(false)}
      />
      <ReportDialog
        open={reporting}
        targetType={REPORT_TARGETS.MARKETPLACE_POST}
        targetId={product.id}
        onClose={() => setReporting(false)}
      />
      {toast && <FeedbackToast key={toast.id} tone={toast.tone} text={toast.text} onClose={closeToast} />}
    </>
  )
}

function ProductDetailSkeleton() {
  return (
    <div aria-hidden="true" className="grid animate-pulse gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="aspect-square rounded-xl bg-gray-200 sm:aspect-[4/3]" />
      <div className="space-y-3 rounded-xl border border-gray-200 bg-white p-5">
        <div className="h-8 w-32 rounded bg-gray-200" />
        <div className="h-5 w-3/4 rounded bg-gray-200" />
        <div className="h-4 w-1/2 rounded bg-gray-200" />
        <div className="mt-6 h-10 rounded-lg bg-gray-200" />
      </div>
    </div>
  )
}

export default ProductDetailPage
