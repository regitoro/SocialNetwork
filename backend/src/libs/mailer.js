const { SimulatedEmail } = require('../models');

// Correos de la plataforma. IMPORTANTE: esta plataforma NO envía correos reales. Todos son SIMULADOS:
//   1. Se imprimen en la consola del servidor (destinatario, asunto y texto con los enlaces).
//   2. Se guardan en la tabla simulated_emails, que solo ven los administradores (panel → "Correos simulados").
//
// Los services solo llaman a sendMail; no saben cómo se "envía". Si algún día se quieren correos reales, basta con
// agregar otro "driver" en este archivo (por ejemplo uno que use nodemailer o la API de un proveedor) y elegirlo
// con una variable de entorno, sin tocar el resto del código. Mientras tanto no hay nodemailer ni SMTP.
//
// Nunca lanza: si falla guardar el correo, solo se registra el error y la acción principal sigue (aprobar una
// cuenta no debe fallar porque no se pudo guardar su correo).

// Driver "simulado": consola + base de datos
const simulatedDriver = {
  async send({ to, subject, html, text, userId }) {
    const line = '='.repeat(70);
    console.log(`\n${line}\n📧 CORREO SIMULADO (no se envió)\nPara: ${to}\nAsunto: ${subject}\n${line}\n${text}\n${line}\n`);
    await SimulatedEmail.create({ user_id: userId ?? null, to_email: to, subject, body_text: text, body_html: html });
  },
};

// TODO (solo si algún día se piden correos reales): const smtpDriver = { async send(mail) { ... } }
const driver = simulatedDriver;

// mail: { to, subject, html, text, userId? } (userId: destinatario, si es un usuario registrado).
// Devuelve true si se "envió" y false si falló (sin lanzar).
async function sendMail(mail) {
  try {
    await driver.send(mail);
    return true;
  } catch (error) {
    console.error(`No se pudo guardar el correo simulado para ${mail.to} ("${mail.subject}"):`, error);
    return false;
  }
}

module.exports = { sendMail };
