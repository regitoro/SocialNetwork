// Precio en pesos mexicanos: 1250.5 → "$1,250.50"; 0 → "Gratis".
const formatter = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' })

export function formatPrice(price) {
  return price === 0 ? 'Gratis' : formatter.format(price)
}
