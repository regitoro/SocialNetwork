// Etiqueta + input + mensaje de error. El resto de props (type, value, onChange...) pasan al input.
// hint (opcional): texto de ayuda debajo del campo (se oculta mientras hay un error).
function FormField({ label, name, error, hint, ...inputProps }) {
  const hintId = hint ? `${name}-hint` : undefined
  return (
    <div className="mb-4">
      <label htmlFor={name} className="mb-1 block text-sm font-medium text-gray-700">
        {label}
      </label>
      <input
        id={name}
        name={name}
        className={`w-full rounded-lg border px-3 py-2 outline-none focus:ring-2 focus:ring-primary ${
          error ? 'border-red-500' : 'border-line-strong'
        }`}
        aria-invalid={Boolean(error)}
        aria-describedby={hint && !error ? hintId : undefined}
        {...inputProps}
      />
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
      {hint && !error && (
        <p id={hintId} className="mt-1 text-xs text-gray-500">
          {hint}
        </p>
      )}
    </div>
  )
}

export default FormField
