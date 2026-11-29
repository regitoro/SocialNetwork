const express = require('express');
const healthController = require('../controller/health.controller');

// Montado en /api/health. Pública (sin authenticate): solo dice si el servidor y la base de datos responden.
const router = express.Router();

router.get('/', healthController.getHealth);

module.exports = router;
