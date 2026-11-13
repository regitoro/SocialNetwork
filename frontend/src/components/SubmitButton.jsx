// Botón de envío que se deshabilita y cambia el texto mientras carga
function SubmitButton({ loading, loadingText, children }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="w-full rounded-lg bg-primary py-2 font-semibold text-white hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-60"
    >
      {loading ? loadingText : children}
    </button>
  )
}

export default SubmitButton
