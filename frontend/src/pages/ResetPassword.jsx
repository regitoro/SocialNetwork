import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Link2Off, Loader2 } from 'lucide-react'
import * as authApi from '../api/auth.js'
import { getErrorMessage } from '../api/axios.js'
import { LOGIN_PATH, RECOVER_PATH } from '../constants/auth.js'
import { compactErrors, validatePassword } from '../utils/validators.js'
import AuthScene from '../components/auth/AuthScene.jsx'
import AuthField from '../components/auth/AuthField.jsx'
import { AuthNotice, AuthSubmitButton } from '../components/auth/AuthControls.jsx'
import { AUTH_PRIMARY_BUTTON } from '../components/auth/authStyles.js'

// /recuperar/:token (el enlace del correo). Al cargar pregunta al backend si el enlace sirve:
// - sí → formulario de contraseña nueva con confirmación; al terminar lleva al login con un aviso de éxito.
// - no (no existe, ya se usó o venció) → "El enlace no es válido o ya expiró" y un botón para pedir otro.
function ResetPassword() {
  const { token } = useParams()
  const navigate = useNavigate()
  // checking | valid | invalid
  const [status, setStatus] = useState('checking')
  const [form, setForm] = useState({ password: '', confirm: '' })
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let cancelled = false
    authApi.checkResetToken(token).then(
      () => !cancelled && setStatus('valid'),
      () => !cancelled && setStatus('invalid'),
    )
    return () => {
      cancelled = true
    }
  }, [token])

  const handleChange = (event) => {
    const { name, value } = event.target
    setForm((prev) => ({ ...prev, [name]: value }))
    setErrors((prev) => ({ ...prev, [name]: null }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setServerError('')
    const newErrors = compactErrors({
      password: validatePassword(form.password),
      confirm: form.confirm !== form.password ? 'Las contraseñas no coinciden' : null,
    })
    setErrors(newErrors)
    if (Object.keys(newErrors).length > 0) return

    setSubmitting(true)
    try {
      const { message } = await authApi.resetPassword(token, form.password)
      navigate(LOGIN_PATH, { replace: true, state: { message } })
    } catch (err) {
      // Si el enlace dejó de servir mientras escribías (lo usaste en otra pestaña), se muestra la pantalla de error
      if (err.response?.status === 400 && /enlace/i.test(getErrorMessage(err))) setStatus('invalid')
      else setServerError(getErrorMessage(err))
      setSubmitting(false)
    }
  }

  if (status === 'checking') {
    return (
      <AuthScene title="Nueva contraseña">
        <p className="mt-6 flex items-center gap-2 text-sm text-white/65" aria-busy="true">
          <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden="true" />
          Revisando el enlace...
        </p>
      </AuthScene>
    )
  }

  if (status === 'invalid') {
    return (
      <AuthScene title="Enlace no válido">
        <div role="alert" className="mt-6">
          <Link2Off className="size-9 text-red-400" aria-hidden="true" />
          <p className="mt-4 leading-relaxed text-white/90">El enlace no es válido o ya expiró.</p>
          <p className="mt-2 text-sm text-white/65">Los enlaces sirven una sola vez y vencen en 1 hora.</p>
          <Link to={RECOVER_PATH} className={`mt-8 ${AUTH_PRIMARY_BUTTON}`}>
            Pedir otro enlace
          </Link>
        </div>
      </AuthScene>
    )
  }

  return (
    <AuthScene title="Nueva contraseña" subtitle="Elige la contraseña con la que vas a entrar a partir de ahora.">
      <form onSubmit={handleSubmit} noValidate className="mt-8">
        {serverError && <AuthNotice tone="error">{serverError}</AuthNotice>}
        <AuthField
          label="Contraseña nueva"
          name="password"
          type="password"
          autoComplete="new-password"
          value={form.password}
          onChange={handleChange}
          error={errors.password}
        />
        <AuthField
          label="Confirmar contraseña"
          name="confirm"
          type="password"
          autoComplete="new-password"
          value={form.confirm}
          onChange={handleChange}
          error={errors.confirm}
        />
        <div className="pt-1">
          <AuthSubmitButton loading={submitting} loadingText="Guardando...">
            Cambiar contraseña
          </AuthSubmitButton>
        </div>
      </form>
    </AuthScene>
  )
}

export default ResetPassword
