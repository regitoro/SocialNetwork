// Mismos valores y límites que el backend (libs/marketplace.js). Úsalos siempre desde aquí, nunca escritos a mano.

export const MARKETPLACE_PATH = '/marketplace'

// Ruta del detalle de un producto. Úsala siempre en lugar de escribir la URL a mano.
export const productPath = (id) => `${MARKETPLACE_PATH}/${id}`

export const MIN_PRODUCT_TITLE = 3
export const MAX_PRODUCT_TITLE = 200
export const MAX_PRODUCT_DESCRIPTION = 2000
export const MIN_PRODUCT_IMAGES = 1
export const MAX_PRODUCT_IMAGES = 4
export const MAX_PRICE = 999999.99
export const MAX_PRODUCT_COMMENT = 500 // preguntas al vendedor
export const PRODUCTS_PAGE_SIZE = 12

// Orden de la lista (GET /marketplace?sort=)
export const PRODUCT_SORTS = Object.freeze({
  RECENT: 'recent',
  PRICE_ASC: 'price_asc',
  PRICE_DESC: 'price_desc',
})

export const SORT_OPTIONS = [
  { value: PRODUCT_SORTS.RECENT, label: 'Más recientes' },
  { value: PRODUCT_SORTS.PRICE_ASC, label: 'Precio: menor a mayor' },
  { value: PRODUCT_SORTS.PRICE_DESC, label: 'Precio: mayor a menor' },
]

// Mensaje que se deja escrito (sin enviar) en el chat al contactar al vendedor
export const contactDraft = (title) => `Hola, me interesa tu producto: ${title}`
