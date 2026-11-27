import { Link } from 'react-router-dom'
import { ImageOff } from 'lucide-react'
import { productPath } from '../../constants/marketplace.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { formatPrice } from '../../utils/formatPrice.js'
import { timeAgo } from '../../utils/timeAgo.js'
import InterestButton from './InterestButton.jsx'

// Tarjeta de un producto en la cuadrícula: primera imagen (cuadrada), precio destacado, título en máximo 2 líneas,
// categoría y hace cuánto se publicó. Los vendidos llevan la etiqueta "Vendido" sobre la imagen.
// actions (opcional): botones debajo de la tarjeta, fuera del enlace (ej. "Marcar como vendido" en Mis publicaciones).
// onChange(cambios) (opcional): con él aparece el corazón "Me interesa" en la esquina de la imagen (nunca en tus
// propios productos); recibe { liked_by_me, likes_count } para actualizar solo esta tarjeta.
function ProductCard({ product, actions, onChange }) {
  const { user } = useAuth()
  const cover = product.images[0]
  const showInterest = Boolean(onChange) && product.seller.id !== user.id

  return (
    <article className="relative flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-surface shadow-sm transition-shadow hover:shadow-md">
      {/* Fuera del enlace: tocar el corazón no abre el producto */}
      {showInterest && (
        <div className="absolute top-2 right-2 z-10">
          <InterestButton product={product} onChange={onChange} />
        </div>
      )}
      <Link to={productPath(product.id)} className="group flex flex-1 flex-col">
        <div className="relative aspect-square bg-gray-100">
          {cover ? (
            <img
              src={cover.url}
              alt={product.title}
              loading="lazy"
              className={`size-full object-cover ${product.is_available ? '' : 'opacity-60 grayscale-[40%]'}`}
            />
          ) : (
            <span className="flex size-full items-center justify-center text-gray-300">
              <ImageOff className="size-8" aria-hidden="true" />
            </span>
          )}
          {!product.is_available && (
            <span className="absolute top-2 left-2 rounded-md bg-black/85 px-2 py-0.5 text-xs font-bold tracking-wide text-white uppercase">
              Vendido
            </span>
          )}
        </div>
        <div className="flex flex-1 flex-col p-3">
          <p className={`text-lg font-bold ${product.is_free ? 'text-green-700' : 'text-gray-900'}`}>
            {formatPrice(product.price)}
          </p>
          <h3 className="line-clamp-2 text-sm font-medium break-words text-gray-800 group-hover:underline">{product.title}</h3>
          <p className="mt-auto pt-2 text-xs text-gray-500">
            {product.category?.name} · <time dateTime={product.created_at}>{timeAgo(product.created_at)}</time>
          </p>
        </div>
      </Link>
      {actions && <div className="border-t border-gray-100 p-2">{actions}</div>}
    </article>
  )
}

export function ProductCardSkeleton() {
  return (
    <div aria-hidden="true" className="animate-pulse overflow-hidden rounded-xl border border-gray-200 bg-surface">
      <div className="aspect-square bg-gray-200" />
      <div className="space-y-2 p-3">
        <div className="h-5 w-20 rounded bg-gray-200" />
        <div className="h-3 rounded bg-gray-200" />
        <div className="h-3 w-2/3 rounded bg-gray-200" />
      </div>
    </div>
  )
}

export default ProductCard
