const express = require('express');
const usersController = require('../controller/users.controller');
const { authenticate } = require('../libs/auth.middleware');

// Montado en /api/users. Todas las rutas necesitan sesión.
const router = express.Router();

router.use(authenticate);

router.patch('/me/privacy', usersController.updatePrivacy);

module.exports = router;
