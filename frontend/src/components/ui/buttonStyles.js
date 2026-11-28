// Clases de los botones (variantes y tamaños). Las usa <Button> y cualquier elemento que deba verse como botón
// sin serlo del todo (p. ej. un <button type="submit"> dentro de un formulario existente o un <Link>).
// buttonClasses({ variant: 'secondary', size: 'sm', className: 'rounded-full' })
const VARIANTS = {
  primary: 'bg-primary text-white hover:brightness-110',
  secondary: 'bg-white/[0.06] text-gray-900 hover:bg-white/[0.1]',
  // Texto casi negro: sobre cualquier acento (ámbar, cian, violeta...) pasa AA
  accent: 'accent-fill text-[#0a0b0f] hover:brightness-110',
  ghost: 'text-gray-600 hover:bg-white/[0.05] hover:text-gray-900',
  danger: 'bg-red-500 text-white hover:brightness-110',
}

const SIZES = {
  sm: 'h-8 gap-1.5 px-3 text-[13px]',
  md: 'h-10 gap-2 px-4 text-sm',
}

export function buttonClasses({ variant = 'primary', size = 'md', className = '' } = {}) {
  return `inline-flex shrink-0 items-center justify-center rounded-[var(--radius-control)] font-semibold whitespace-nowrap
    transition-[filter,background-color,color,transform] duration-150 ease-out active:scale-[0.98]
    disabled:pointer-events-none disabled:opacity-50 ${VARIANTS[variant] ?? VARIANTS.primary} ${SIZES[size] ?? SIZES.md} ${className}`
}
