const express = require('express');
const adminController = require('../controller/admin.controller');
const reportsController = require('../controller/reports.controller');
const { authenticate, authorize } = require('../libs/auth.middleware');
const { ROLES } = require('../libs/roles');

// Montado en /api/admin. Sesión + rol Administrador se exigen UNA vez para todas las rutas de aquí.
const router = express.Router();

router.use(authenticate, authorize(ROLES.ADMINISTRADOR));

router.get('/stats', adminController.getStats);
router.get('/users', adminController.listUsers); // ?q=&role=&status=&page=&limit=
router.patch('/users/:id/role', adminController.changeRole); // { role }
router.patch('/users/:id/status', adminController.setStatus); // { is_active }

// Reportes (dominio reports; aquí solo se montan para heredar authorize)
router.get('/reports', reportsController.listReports); // ?status=&type=&category=&page=&limit=
router.get('/reports/pending-count', reportsController.getPendingCount);
router.patch('/reports/:id', reportsController.resolveReport); // { action }

module.exports = router;
