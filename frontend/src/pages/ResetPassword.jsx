import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Link2Off, Loader2 } from 'lucide-react'
import * as authApi from '../api/auth.js'
import { getErrorMessage } from '../api/axios.js'
import { LOGIN_PATH, RECOVER_PATH } from '../constants/auth.js'
import { compactErrors, validatePassword } from '../utils/validators.js'
import AuthCard from '../components/AuthCard.jsx'
import FormField from '../components/FormField.jsx'
import SubmitButton from '../components/SubmitButton.jsx'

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
      <AuthCard title="Nueva contraseña">
        <p className="flex items-center justify-center gap-2 text-sm text-gray-500" aria-busy="true">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          Revisando el enlace...
        </p>
      </AuthCard>
    )
  }

  if (status === 'invalid') {
    return (
      <AuthCard title="Enlace no válido">
        <div role="alert" className="flex flex-col items-center text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-red-50 text-red-600">
            <Link2Off className="size-7" aria-hidden="true" />
          </span>
          <p className="mt-4 text-gray-700">El enlace no es válido o ya expiró.</p>
          <p className="mt-2 text-sm text-gray-500">Los enlaces sirven una sola vez y vencen en 1 hora.</p>
          <Link
            to={RECOVER_PATH}
            className="mt-6 w-full rounded-lg bg-primary py-2 text-center font-semibold text-white hover:bg-primary-dark"
          >
            Pedir otro enlace
          </Link>
        </div>
      </AuthCard>
    )
  }

  return (
    <AuthCard title="Nueva contraseña">
      <form onSubmit={handleSubmit} noValidate>
        {serverError && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{serverError}</p>}
        <FormField
          label="Contraseña nueva"
          name="password"
          type="password"
          autoComplete="new-password"
          value={form.password}
          onChange={handleChange}
          error={errors.password}
        />
        <FormField
          label="Confirmar contraseña"
          name="confirm"
          type="password"
          autoComplete="new-password"
          value={form.confirm}
          onChange={handleChange}
          error={errors.confirm}
        />
        <SubmitButton loading={submitting} loadingText="Guardando...">
          Cambiar contraseña
        </SubmitButton>
      </form>
    </AuthCard>
  )
}

export default ResetPassword
