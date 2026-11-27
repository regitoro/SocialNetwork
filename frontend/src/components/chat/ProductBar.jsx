import { Link } from 'react-router-dom'
import { ChevronRight, ImageOff } from 'lucide-react'
import { productPath } from '../../constants/marketplace.js'
import { formatPrice } from '../../utils/formatPrice.js'

// Barra arriba de los mensajes de una conversación iniciada desde el Marketplace: miniatura, título, precio y
// "Vendido" si ya no está disponible. Lleva al producto.
// product: conversation.marketplace_post = { id, title, price, image_url, is_available }
function ProductBar({ product }) {
  return (
    <Link
      to={productPath(product.id)}
      className="flex shrink-0 items-center gap-3 border-b border-gray-200 bg-gray-50 px-3 py-2 hover:bg-gray-100 sm:px-4"
    >
      <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md bg-gray-200">
        {product.image_url ? (
          <img src={product.image_url} alt="" className="size-full object-cover" />
        ) : (
          <ImageOff className="size-4 text-gray-400" aria-hidden="true" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-gray-900">{product.title}</span>
        <span className="flex items-center gap-2 text-xs">
          <span className="font-semibold text-gray-700">{formatPrice(product.price)}</span>
          {!product.is_available && (
            <span className="rounded bg-gray-300 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-gray-900 uppercase">
              Vendido
            </span>
          )}
        </span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-gray-400" aria-hidden="true" />
    </Link>
  )
}

export default ProductBar
