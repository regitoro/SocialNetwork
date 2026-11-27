const express = require('express');
const authController = require('../controller/auth.controller');
const { authenticateAllowingPasswordChange } = require('../libs/auth.middleware');
const { rateLimit } = require('../libs/rateLimit');
const { FORGOT_PASSWORD_LIMIT, LOGIN_LIMIT, REGISTER_LIMIT } = require('../libs/auth');

const router = express.Router();

router.get('/config', authController.getConfig); // pública → { allowed_email_domains }
// Máximo 5 registros por hora desde la misma IP (contra la creación de cuentas falsas en masa)
router.post('/register', rateLimit(REGISTER_LIMIT), authController.register); // → 201 { pending: true }
// Máximo 10 intentos fallidos cada 15 minutos por IP y correo (contra adivinar contraseñas)
router.post('/login', rateLimit(LOGIN_LIMIT), authController.login);
// Las dos únicas rutas que puede usar alguien con contraseña temporal (must_change_password)
router.get('/me', authenticateAllowingPasswordChange, authController.me);
router.post('/change-password', authenticateAllowingPasswordChange, authController.changePassword);

// Recuperar contraseña (sin sesión). Máximo 5 solicitudes cada 15 minutos por IP.
router.post('/forgot-password', rateLimit(FORGOT_PASSWORD_LIMIT), authController.forgotPassword);
router.get('/reset-password/:token', authController.checkResetToken);
router.post('/reset-password/:token', authController.resetPassword);

module.exports = router;
