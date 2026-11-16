const express = require('express');
const notificationsController = require('../controller/notifications.controller');
const { authenticate } = require('../libs/auth.middleware');

// Montado en /api/notifications. Todas las rutas necesitan sesión y solo tocan las notificaciones propias.
const router = express.Router();

router.use(authenticate);

router.get('/', notificationsController.getNotifications); // ?cursor=&limit=
router.get('/unread-count', notificationsController.getUnreadCount);
router.patch('/read-all', notificationsController.markAllAsRead); // antes que /:id/read
router.patch('/:id/read', notificationsController.markAsRead);

module.exports = router;
