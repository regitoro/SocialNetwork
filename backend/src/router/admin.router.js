const express = require('express');
const adminController = require('../controller/admin.controller');
const reportsController = require('../controller/reports.controller');
const moderationController = require('../controller/moderation.controller');
const { authenticate, authorize } = require('../libs/auth.middleware');
const { ROLES } = require('../libs/roles');

// Montado en /api/admin. Sesión + rol Administrador se exigen UNA vez para todas las rutas de aquí.
const router = express.Router();

router.use(authenticate, authorize(ROLES.ADMINISTRADOR));

router.get('/stats', adminController.getStats);
router.get('/users', adminController.listUsers); // ?q=&role=&status=active|suspended|pending&page=&limit=
router.post('/users', adminController.createUser); // { username, email, role } → { user, temp_password }
router.get('/users/pending-count', adminController.getPendingCount);
router.patch('/users/:id/approve', adminController.approveUser);
router.delete('/users/:id/reject', adminController.rejectUser);
router.post('/users/:id/reset-password', adminController.resetUserPassword); // → { user, temp_password }
router.patch('/users/:id/role', adminController.changeRole); // { role }
router.patch('/users/:id/status', adminController.setStatus); // { is_active }
router.patch('/users/:id/name', adminController.renameUser); // { full_name } (corregir el nombre completo)
router.get('/users/:id/moderation', moderationController.getUserHistory); // historial de avisos de moderación

// Correos simulados (la plataforma no envía correos reales: libs/mailer.js)
router.get('/emails', adminController.listEmails); // ?q=&page=&limit=
router.get('/emails/:id', adminController.getEmail);

// Reportes (dominio reports; aquí solo se montan para heredar authorize)
router.get('/reports', reportsController.listReports); // ?status=&type=&category=&page=&limit=
router.get('/reports/pending-count', reportsController.getPendingCount);
router.get('/reports/:id/content', reportsController.getReportContent); // vista de moderación del contenido reportado
router.patch('/reports/:id', reportsController.resolveReport); // { action, reason_category?, message?, also_warn? }

module.exports = router;
