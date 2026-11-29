import { useId, useRef, useState } from 'react'
import { Loader2, X } from 'lucide-react'
import * as marketplaceApi from '../../api/marketplace.js'
import { getErrorMessage } from '../../api/axios.js'
import {
  MAX_PRICE,
  MAX_PRODUCT_DESCRIPTION,
  MAX_PRODUCT_IMAGES,
  MAX_PRODUCT_TITLE,
  MIN_PRODUCT_IMAGES,
  MIN_PRODUCT_TITLE,
} from '../../constants/marketplace.js'
import { useAutoResize } from '../../hooks/useAutoResize.js'
import { useImageSelection } from '../../hooks/useImageSelection.js'
import { useMarketplaceCategories } from '../../hooks/useMarketplaceCategories.js'
import { ImagePicker, ImagePreviews } from '../posts/ImagePicker.jsx'
import Modal from '../ui/Modal.jsx'
import Switch from '../ui/Switch.jsx'
import { FORM_INPUT_CLASS } from '../ui/fieldStyles.js'

const INPUT_CLASS = FORM_INPUT_CLASS
const PRICE_REGEX = /^\d+(\.\d{1,2})?$/ // como el backend: sin negativos y máximo 2 decimales

// Modal para publicar o editar un producto.
// - Crear: <ProductFormModal open onClose={..} onSaved={(product) => ..} />  (con ImagePicker: de 1 a 4 imágenes)
// - Editar: <ProductFormModal open product={product} ... />  (las imágenes se ven pero no se cambian; agrega el
//   interruptor "Disponible" y solo manda lo que cambió)
// "Gratis" pone el precio en 0.
function ProductFormModal({ open, ...props }) {
  // Solo se monta abierto: así cada vez empieza con los datos actuales
  return open ? <ProductForm {...props} /> : null
}

function ProductForm({ product = null, onClose, onSaved }) {
  const isEditing = Boolean(product)
  const { categories } = useMarketplaceCategories()
  const [title, setTitle] = useState(product?.title ?? '')
  const [description, setDescription] = useState(product?.description ?? '')
  const [isFree, setIsFree] = useState(product?.is_free ?? false)
  const [price, setPrice] = useState(product && !product.is_free ? String(product.price) : '')
  const [categoryId, setCategoryId] = useState(product?.category?.id ? String(product.category.id) : '')
  const [isAvailable, setIsAvailable] = useState(product?.is_available ?? true)
  const selection = useImageSelection(MAX_PRODUCT_IMAGES)
  const [saving, setSaving] = useState(false)
  const [preparing, setPreparing] = useState(false) // comprimiendo las imágenes antes de subirlas
  const [error, setError] = useState('')

  const titleId = useId()
  const ids = { title: useId(), description: useId(), price: useId(), category: useId() }
  const titleRef = useRef(null)
  const descriptionRef = useRef(null)
  useAutoResize(descriptionRef, description, 220)

  // Valores finales con el formato del backend
  const values = {
    title: title.trim(),
    description: description.trim() || null,
    price: isFree ? 0 : Number(price),
    category_id: categoryId ? Number(categoryId) : null,
  }
  const titleValid = values.title.length >= MIN_PRODUCT_TITLE && values.title.length <= MAX_PRODUCT_TITLE
  const priceValid = isFree || (PRICE_REGEX.test(price.trim()) && values.price <= MAX_PRICE)
  const imagesValid = isEditing || selection.images.length >= MIN_PRODUCT_IMAGES

  // Al editar solo se manda lo que cambió
  const changes = isEditing
    ? Object.fromEntries(
        Object.entries({ ...values, is_available: isAvailable }).filter(([key, value]) => {
          const original = {
            title: product.title,
            description: product.description ?? null,
            price: product.price,
            category_id: product.category?.id ?? null,
            is_available: product.is_available,
          }
          return value !== original[key]
        }),
      )
    : values
  const canSubmit =
    titleValid && priceValid && values.category_id && imagesValid && Object.keys(changes).length > 0 && !saving

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!canSubmit) return
    setSaving(true)
    setError('')
    try {
      let saved
      if (isEditing) {
        saved = await marketplaceApi.updateProduct(product.id, changes)
      } else {
        // Las imágenes se comprimen antes de subirlas ("Preparando imágenes...")
        setPreparing(true)
        const files = await selection.prepareFiles()
        setPreparing(false)
        saved = await marketplaceApi.createProduct(values, files)
      }
      onSaved(saved)
      onClose()
    } catch (err) {
      setError(getErrorMessage(err))
      setSaving(false)
      setPreparing(false)
    }
  }

  return (
    <Modal open onClose={onClose} closeDisabled={saving} labelledBy={titleId} initialFocusRef={titleRef}>
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 id={titleId} className="text-lg font-semibold text-gray-900">
            {isEditing ? 'Editar producto' : 'Vender algo'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Cerrar"
            className="rounded-full p-1.5 text-gray-500 hover:bg-white/[0.06] disabled:opacity-50"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </header>

        {/* El scroll va en este div (no en el fieldset: Chrome no lo recorta bien dentro del modal) */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">
        <fieldset disabled={saving} className="min-w-0 space-y-4">
          {/* Imágenes: al crear se eligen (de 1 a 4); al editar solo se ven */}
          <div>
            <p className="mb-1 text-sm font-medium text-gray-700">
              Imágenes{' '}
              <span className="font-normal text-gray-400">
                {isEditing ? '(no se pueden cambiar)' : `(de ${MIN_PRODUCT_IMAGES} a ${MAX_PRODUCT_IMAGES})`}
              </span>
            </p>
            {isEditing ? (
              <ul className="grid grid-cols-4 gap-2">
                {product.images.map((image, index) => (
                  <li key={image.id} className="aspect-square overflow-hidden rounded-lg bg-gray-100">
                    <img src={image.url} alt={`Imagen ${index + 1}`} className="size-full object-cover" />
                  </li>
                ))}
              </ul>
            ) : (
              <>
                <div className="flex items-center gap-2 rounded-lg border border-dashed border-line-strong px-3 py-2">
                  <ImagePicker selection={selection} max={MAX_PRODUCT_IMAGES} disabled={saving} />
                  <span className="text-sm text-gray-500">
                    {selection.images.length === 0
                      ? 'Agrega al menos una foto del producto'
                      : `${selection.images.length} de ${MAX_PRODUCT_IMAGES} imágenes`}
                  </span>
                </div>
                <ImagePreviews selection={selection} disabled={saving} />
              </>
            )}
          </div>

          <div>
            <label htmlFor={ids.title} className="mb-1 block text-sm font-medium text-gray-700">
              Título
            </label>
            <input
              id={ids.title}
              ref={titleRef}
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={MAX_PRODUCT_TITLE}
              placeholder="Ej. Libro de Cálculo de Stewart"
              className={INPUT_CLASS}
            />
            {values.title.length > 0 && !titleValid && (
              <p className="mt-1 text-xs text-red-600">El título debe tener al menos {MIN_PRODUCT_TITLE} caracteres.</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={ids.price} className="mb-1 block text-sm font-medium text-gray-700">
                Precio (MXN)
              </label>
              <input
                id={ids.price}
                type="number"
                inputMode="decimal"
                min="0"
                max={MAX_PRICE}
                step="0.01"
                value={isFree ? '0' : price}
                onChange={(e) => setPrice(e.target.value)}
                disabled={isFree}
                placeholder="0.00"
                className={INPUT_CLASS}
              />
              {!isFree && price !== '' && !priceValid && (
                <p className="mt-1 text-xs text-red-600">
                  Escribe un precio de 0 a {MAX_PRICE.toLocaleString('es-MX')} con máximo 2 decimales.
                </p>
              )}
            </div>
            <div>
              <label htmlFor={ids.category} className="mb-1 block text-sm font-medium text-gray-700">
                Categoría
              </label>
              <select id={ids.category} value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={INPUT_CLASS}>
                <option value="">Elige una categoría</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <Switch label="Gratis" description="Lo regalas: el precio queda en $0." checked={isFree} onChange={setIsFree} disabled={saving} />

          <div>
            <label htmlFor={ids.description} className="mb-1 block text-sm font-medium text-gray-700">
              Descripción <span className="font-normal text-gray-400">(opcional)</span>
            </label>
            <textarea
              id={ids.description}
              ref={descriptionRef}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={MAX_PRODUCT_DESCRIPTION}
              placeholder="Estado, detalles, dónde se entrega..."
              className={`${INPUT_CLASS} resize-none`}
            />
            {description.length > MAX_PRODUCT_DESCRIPTION * 0.9 && (
              <p className="mt-1 text-right text-xs text-gray-500">
                {description.length}/{MAX_PRODUCT_DESCRIPTION}
              </p>
            )}
          </div>

          {isEditing && (
            <Switch
              label="Disponible"
              description="Apágalo cuando lo vendas o ya no esté disponible."
              checked={isAvailable}
              onChange={setIsAvailable}
              disabled={saving}
            />
          )}
        </fieldset>
        </div>

        {error && <p className="mx-5 mb-3 rounded-lg bg-red-500/10 p-3 text-sm text-red-700">{error}</p>}

        <footer className="flex flex-col-reverse gap-2 border-t border-line px-5 py-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg border border-line-strong px-4 py-2 text-sm font-medium text-gray-700 hover:bg-white/[0.04] disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            {preparing ? 'Preparando imágenes...' : saving ? 'Guardando...' : isEditing ? 'Guardar' : 'Publicar'}
          </button>
        </footer>
      </form>
    </Modal>
  )
}

export default ProductFormModal
