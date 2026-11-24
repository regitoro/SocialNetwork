// Constantes del Marketplace. Úsalas siempre desde aquí, nunca escritas a mano
// (el frontend tiene las mismas en src/constants/marketplace.js).
// No requiere ningún modelo para evitar dependencias circulares (los modelos la importan).

const MIN_TITLE = 3;
const MAX_TITLE = 200;
const MAX_DESCRIPTION = 2000;
const MAX_CATEGORY_NAME = 100;
const MIN_IMAGES = 1;
const MAX_IMAGES = 4;
const MAX_PRICE = 999999.99; // cabe en decimal(10,2); 0 = gratis
const MAX_COMMENT = 500; // preguntas al vendedor (marketplace_comments.content)
const DEFAULT_PAGE_SIZE = 12;
const MAX_PAGE_SIZE = 48;

// Orden de la lista (GET /marketplace?sort=)
const PRODUCT_SORTS = Object.freeze({
  RECENT: 'recent',
  PRICE_ASC: 'price_asc',
  PRICE_DESC: 'price_desc',
});

// Categorías iniciales (las crea el seed, de forma idempotente)
const DEFAULT_MARKETPLACE_CATEGORIES = Object.freeze([
  'Libros y apuntes',
  'Electrónica',
  'Útiles escolares',
  'Ropa y accesorios',
  'Comida',
  'Servicios y asesorías',
  'Otros',
]);

// decimal(10,2) de PostgreSQL → número. Sequelize devuelve los decimal como TEXTO ('150.00') para no perder
// precisión; con 2 decimales y máximo 999,999.99, un número de JavaScript basta.
function toPrice(value) {
  return value === null || value === undefined ? null : Number(value);
}

// Precio en pesos para textos (ej. el snapshot de un reporte): "$1,250.50 MXN" o "Gratis"
function formatPriceText(price) {
  if (price === 0) return 'Gratis';
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(price);
}

module.exports = {
  MIN_TITLE,
  MAX_TITLE,
  MAX_DESCRIPTION,
  MAX_CATEGORY_NAME,
  MIN_IMAGES,
  MAX_IMAGES,
  MAX_PRICE,
  MAX_COMMENT,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  PRODUCT_SORTS,
  DEFAULT_MARKETPLACE_CATEGORIES,
  toPrice,
  formatPriceText,
};
