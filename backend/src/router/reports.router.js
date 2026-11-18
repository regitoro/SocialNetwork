const express = require('express');
const reportsController = require('../controller/reports.controller');
const { authenticate } = require('../libs/auth.middleware');

// Montado en /api/reports. Cualquier usuario con sesión puede reportar lo que puede ver.
// La revisión de los reportes está en /api/admin/reports (solo Administrador).
const router = express.Router();

router.use(authenticate);

router.post('/', reportsController.createReport); // { target_type, target_id, category, details? }

module.exports = router;
