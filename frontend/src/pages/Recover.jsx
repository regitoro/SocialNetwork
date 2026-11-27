import { useState } from 'react'
import { Link } from 'react-router-dom'
import { MailCheck } from 'lucide-react'
import * as authApi from '../api/auth.js'
import { getErrorMessage } from '../api/axios.js'
import { FORGOT_PASSWORD_MESSAGE, LOGIN_PATH } from '../constants/auth.js'
import { validateEmail } from '../utils/validators.js'
import AuthScene from '../components/auth/AuthScene.jsx'
import AuthField from '../components/auth/AuthField.jsx'
import { AuthSubmitButton } from '../components/auth/AuthControls.jsx'
import { AUTH_SUBTLE_LINK } from '../components/auth/authStyles.js'

// /recuperar: pide el email y SIEMPRE muestra el mismo mensaje, exista o no la cuenta (así nadie puede averiguar
// qué correos están registrados). El enlace llega por correo SIMULADO (consola del servidor y panel de
// administración → "Correos simulados").
function Recover() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [sent, setSent] = useState(false)

  const handleSubmit = async (event) => {
    event.preventDefault()
    const problem = validateEmail(email)
    setError(problem ?? '')
    if (problem) return

    setSubmitting(true)
    try {
      await authApi.forgotPassword(email.trim())
      setSent(true)
    } catch (err) {
      setError(getErrorMessage(err)) // ej. demasiados intentos (429) o sin conexión
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthScene
      pageTitle="Recuperar contraseña"
      title={sent ? 'Revisa tu correo' : 'Recupera tu contraseña'}
      subtitle={sent ? null : 'Escribe el correo de tu cuenta y te enviaremos un enlace para cambiarla.'}
    >
      {sent ? (
        <div role="status" className="mt-6">
          <MailCheck className="size-9 text-white/85" aria-hidden="true" />
          <p className="mt-4 leading-relaxed text-white/90">{FORGOT_PASSWORD_MESSAGE}.</p>
          <p className="mt-2 text-sm text-white/65">El enlace vence en 1 hora y sirve una sola vez.</p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-8">
          <AuthField
            label="Correo"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value)
              setError('')
            }}
            error={error}
          />
          <div className="pt-1">
            <AuthSubmitButton loading={submitting} loadingText="Enviando...">
              Enviar enlace
            </AuthSubmitButton>
          </div>
        </form>
      )}

      <p className="mt-7 text-center">
        <Link to={LOGIN_PATH} className={AUTH_SUBTLE_LINK}>
          Volver a iniciar sesión
        </Link>
      </p>
    </AuthScene>
  )
}

export default Recover
