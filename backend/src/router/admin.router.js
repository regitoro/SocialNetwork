const express = require('express');
const adminController = require('../controller/admin.controller');
const { authenticate, authorize } = require('../libs/auth.middleware');
const { ROLES } = require('../libs/roles');

// Montado en /api/admin. Sesión + rol Administrador se exigen UNA vez para todas las rutas de aquí.
const router = express.Router();

router.use(authenticate, authorize(ROLES.ADMINISTRADOR));

router.get('/stats', adminController.getStats);
router.get('/users', adminController.listUsers); // ?q=&role=&status=&page=&limit=
router.patch('/users/:id/role', adminController.changeRole); // { role }
router.patch('/users/:id/status', adminController.setStatus); // { is_active }

// TODO: reportes (siguiente paso)

module.exports = router;
