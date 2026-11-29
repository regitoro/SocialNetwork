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
import { canDeleteProduct, canDeleteProductComment, canEditProduct, isModeratorDelete } from '../utils/permissions.js'
import { formatDateTime, timeAgo } from '../utils/timeAgo.js'
import Avatar from '../components/ui/Avatar.jsx'
import DeleteContentDialog from '../components/ui/DeleteContentDialog.jsx'
import DropdownMenu from '../components/ui/DropdownMenu.jsx'
import FeedbackToast from '../components/ui/FeedbackToast.jsx'
import ImageCarousel from '../components/ui/ImageCarousel.jsx'
import ReportDialog from '../components/ui/ReportDialog.jsx'
import CommentSection from '../components/posts/CommentSection.jsx'
import InterestButton from '../components/marketplace/InterestButton.jsx'
import ProductFormModal from '../components/marketplace/ProductFormModal.jsx'
import UserName from '../components/ui/UserName.jsx'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import { buttonClasses } from '../components/ui/buttonStyles.js'

const SECONDARY_BUTTON = buttonClasses({ variant: 'secondary' })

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
  const carouselRef = useRef(null)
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
  // Va en su propio contenedor centrado para alinearse con el detalle también en los estados de carga y error
  const backButton = (
    <div className="mx-auto max-w-6xl">
      <button
        type="button"
        onClick={goBack}
        className="mb-4 inline-flex items-center gap-1.5 rounded-lg text-sm font-medium text-gray-500 transition-colors hover:text-gray-900"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Marketplace
      </button>
    </div>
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
        <EmptyState
          icon={PackageX}
          title="Este producto no existe o fue eliminado"
          text="Puede que el vendedor lo haya quitado. Hay más productos en el Marketplace."
          action={
            <Button as={Link} to={MARKETPLACE_PATH}>
              Ir al Marketplace
            </Button>
          }
        />
      </>
    )
  }

  if (state.status === 'error') {
    return (
      <>
        {backButton}
        <div role="alert" className="flex flex-col items-center gap-3 rounded-[var(--radius-card)] border border-red-500/25 bg-surface p-6 text-center">
          <p className="text-sm text-red-700">No se pudo cargar el producto. {state.error}</p>
          <Button variant="secondary" size="sm" icon={RefreshCw} onClick={retry}>
            Reintentar
          </Button>
        </div>
      </>
    )
  }

  const isSeller = canEditProduct(user, product)
  const canDelete = canDeleteProduct(user, product)
  const images = product.images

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

  const handleDelete = async (moderation) => {
    await marketplaceApi.deleteProduct(product.id, moderation)
    navigate(MARKETPLACE_PATH, { replace: true })
  }

  return (
    <>
      {backButton}
      <div className="mx-auto max-w-6xl">

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_23rem]">
        {/* Galería: carrusel (deslizar, flechas y teclado; al tocar una imagen se abre el visor) y miniaturas */}
        <section aria-label="Imágenes del producto">
          <ImageCarousel
            ref={carouselRef}
            images={images}
            alt={product.title}
            fit="contain"
            ratio={4 / 3}
            onIndexChange={setActiveImage}
          >
            {!product.is_available && (
              <span className="pointer-events-none absolute top-3 left-3 rounded-full border border-white/15 bg-black/70 px-3 py-1 text-sm font-semibold text-white backdrop-blur-sm">
                Vendido
              </span>
            )}
          </ImageCarousel>
          {images.length > 1 && (
            <ul className="mt-3 flex gap-2">
              {images.map((image, index) => (
                <li key={image.id}>
                  <button
                    type="button"
                    onClick={() => carouselRef.current?.goTo(index)}
                    aria-label={`Imagen ${index + 1}`}
                    aria-current={index === activeImage}
                    className={`block size-16 overflow-hidden rounded-[10px] transition-opacity duration-150 sm:size-20 ${
                      index === activeImage ? 'ring-2 ring-primary ring-offset-2 ring-offset-page' : 'opacity-60 hover:opacity-100'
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
          <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
            <div className="flex items-start justify-between gap-3">
              <p className={`text-[32px] leading-tight font-semibold tracking-title tabular-nums ${product.is_free ? 'text-green-700' : 'text-gray-950'}`}>
                {formatPrice(product.price)}
              </p>
              <DropdownMenu
                label="Opciones del producto"
                items={[!isSeller && { label: 'Reportar', icon: Flag, onClick: () => setReporting(true) }]}
              />
            </div>
            <h1 className="mt-1 text-xl font-semibold tracking-title break-words text-gray-950">{product.title}</h1>

            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              {product.is_available ? <Badge accent="calendar">Disponible</Badge> : <Badge tone="neutral">Vendido</Badge>}
              <span className="flex items-center gap-1 text-gray-600">
                <Tag className="size-3.5" aria-hidden="true" />
                {product.category.name}
              </span>
              <span className="text-gray-500" aria-hidden="true">
                ·
              </span>
              <time dateTime={product.created_at} title={formatDateTime(product.created_at)} className="text-gray-500">
                {timeAgo(product.created_at)}
              </time>
              {product.is_edited && <span className="text-gray-500">(editado)</span>}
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
            <div className="mt-5 flex flex-col gap-2 border-t border-line pt-5">
              {/* La acción de compra va en el ámbar del Marketplace */}
              {!isSeller && (
                <button
                  type="button"
                  onClick={contact}
                  disabled={busy || !product.is_available}
                  className={buttonClasses({ variant: 'accent', className: 'h-11' })}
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
                      className={buttonClasses({ variant: 'secondary', className: 'flex-1 text-red-400 hover:bg-red-500/10' })}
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
          <section className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
            <h2 className="mb-2 text-[13px] font-semibold text-gray-500">Vendedor</h2>
            <Link to={profilePath(product.seller.username)} className="-mx-1 flex items-center gap-3 rounded-[var(--radius-control)] p-1 transition-colors hover:bg-white/[0.04]">
              <Avatar name={product.seller.full_name || product.seller.username} src={product.seller.avatar_url} size="md" />
              <div className="min-w-0">
                <UserName user={product.seller} layout="stacked" link={false} />
                <p className="truncate text-sm text-gray-500">{product.seller.role}</p>
              </div>
            </Link>
          </section>
        </div>

        <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5 lg:col-start-1">
          <h2 className="mb-2 text-[15px] font-semibold tracking-title text-gray-950">Descripción</h2>
          {product.description ? (
            <p className="max-w-[70ch] text-[15px] leading-relaxed break-words whitespace-pre-wrap text-gray-800">{product.description}</p>
          ) : (
            <p className="text-sm text-gray-500 italic">El vendedor no agregó una descripción.</p>
          )}
        </section>

        {/* Preguntas públicas al vendedor (comentarios). Vendido → ya no se pregunta, pero se leen las anteriores. */}
        <section className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface lg:col-start-1">
          <h2 className="px-5 pt-4 pb-3 text-[15px] font-semibold tracking-title text-gray-950">
            Preguntas al vendedor {product.comments_count > 0 && <span className="text-gray-500">({product.comments_count})</span>}
          </h2>
          <CommentSection
            targetId={product.id}
            api={marketplaceApi.productCommentsApi}
            canDelete={(comment) => canDeleteProductComment(user, comment, product)}
            ownerId={product.seller.id}
            reportType={REPORT_TARGETS.MARKETPLACE_COMMENT}
            onCountChange={(comments_count) => patchProduct({ comments_count })}
            closedMessage={product.is_available ? null : 'Este producto ya no acepta preguntas'}
            authorBadge={(comment) =>
              comment.author.id === product.seller.id && (
                <Badge accent="market">Vendedor</Badge>
              )
            }
            placeholder={isSeller ? 'Responde una pregunta...' : 'Pregúntale algo al vendedor...'}
            emptyText={isSeller ? 'Aún no te han hecho preguntas.' : 'Aún no hay preguntas. Sé el primero en preguntar.'}
            maxLength={MAX_PRODUCT_COMMENT}
          />
        </section>
      </div>
      </div>

      <ProductFormModal
        open={editing}
        product={product}
        onClose={() => setEditing(false)}
        onSaved={(updated) => {
          setProduct(updated)
          notify('success', 'Producto actualizado')
        }}
      />
      <DeleteContentDialog
        open={confirmingDelete}
        moderating={isModeratorDelete(user, product.seller.id)}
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
    <div aria-hidden="true" className="mx-auto grid max-w-6xl animate-pulse gap-5 lg:grid-cols-[minmax(0,1fr)_23rem]">
      <div className="aspect-[4/3] rounded-[var(--radius-card)] bg-gray-200" />
      <div className="space-y-3 rounded-[var(--radius-card)] border border-line bg-surface p-5">
        <div className="h-8 w-32 rounded bg-gray-200" />
        <div className="h-5 w-3/4 rounded bg-gray-200" />
        <div className="h-4 w-1/2 rounded bg-gray-200" />
        <div className="mt-6 h-10 rounded-lg bg-gray-200" />
      </div>
    </div>
  )
}

export default ProductDetailPage
