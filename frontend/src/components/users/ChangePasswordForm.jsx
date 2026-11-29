import { useState } from 'react'
import { getErrorMessage } from '../../api/axios.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { compactErrors, validatePassword } from '../../utils/validators.js'
import FormField from '../FormField.jsx'
import SubmitButton from '../SubmitButton.jsx'
import AuthField from '../auth/AuthField.jsx'
import { AuthNotice, AuthSubmitButton } from '../auth/AuthControls.jsx'

// Formulario para cambiar la contraseña: actual, nueva y confirmación. Lo usan la pantalla obligatoria
// /cambiar-contrasena (contraseña temporal) y "Cambiar contraseña" del modal de editar perfil.
// AuthContext.changePassword guarda el token nuevo (las demás sesiones se cierran).
// - currentLabel: texto del campo de la contraseña actual (ej. "Contraseña temporal").
// - onDone(user): después de cambiarla.
// - variant: 'app' (por defecto, tema de la app: modal del perfil) o 'auth' (estilo de las páginas de acceso:
//   la pantalla obligatoria). Solo cambia los componentes visuales; la lógica es la misma.
function ChangePasswordForm({
  currentLabel = 'Contraseña actual',
  submitLabel = 'Cambiar contraseña',
  onDone,
  variant = 'app',
}) {
  const isAuth = variant === 'auth'
  const Field = isAuth ? AuthField : FormField
  const Submit = isAuth ? AuthSubmitButton : SubmitButton

  const { changePassword } = useAuth()
  const [form, setForm] = useState({ current: '', password: '', confirm: '' })
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleChange = (event) => {
    const { name, value } = event.target
    setForm((prev) => ({ ...prev, [name]: value }))
    setErrors((prev) => ({ ...prev, [name]: null }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setServerError('')
    const newErrors = compactErrors({
      current: form.current ? null : `${currentLabel} es obligatoria`,
      password:
        validatePassword(form.password) ??
        (form.password === form.current ? 'La contraseña nueva debe ser distinta de la actual' : null),
      confirm: form.confirm !== form.password ? 'Las contraseñas no coinciden' : null,
    })
    setErrors(newErrors)
    if (Object.keys(newErrors).length > 0) return

    setSubmitting(true)
    try {
      const user = await changePassword(form.current, form.password)
      onDone?.(user)
    } catch (err) {
      setServerError(getErrorMessage(err)) // ej. "La contraseña actual no es correcta"
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className={isAuth ? 'mt-8' : undefined}>
      {serverError &&
        (isAuth ? (
          <AuthNotice tone="error">{serverError}</AuthNotice>
        ) : (
          <p role="alert" className="mb-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-700">
            {serverError}
          </p>
        ))}
      <Field
        label={currentLabel}
        name="current"
        type="password"
        autoComplete="current-password"
        value={form.current}
        onChange={handleChange}
        error={errors.current}
      />
      <Field
        label="Contraseña nueva"
        name="password"
        type="password"
        autoComplete="new-password"
        value={form.password}
        onChange={handleChange}
        error={errors.password}
      />
      <Field
        label="Confirmar contraseña nueva"
        name="confirm"
        type="password"
        autoComplete="new-password"
        value={form.confirm}
        onChange={handleChange}
        error={errors.confirm}
      />
      <div className={isAuth ? 'pt-1' : undefined}>
        <Submit loading={submitting} loadingText="Guardando...">
          {submitLabel}
        </Submit>
      </div>
    </form>
  )
}

export default ChangePasswordForm
