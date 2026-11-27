const express = require('express');
const authRouter = require('./auth.router');
const postsRouter = require('./posts.router');
const usersRouter = require('./users.router');
const notificationsRouter = require('./notifications.router');
const chatRouter = require('./chat.router');
const adminRouter = require('./admin.router');
const reportsRouter = require('./reports.router');
const noticesRouter = require('./notices.router');
const groupsRouter = require('./groups.router');
const calendarRouter = require('./calendar.router');
const marketplaceRouter = require('./marketplace.router');
const sportsRouter = require('./sports.router');
const { notFoundHandler } = require('../libs/errors');

// Router principal. server.js lo monta en /api, así que aquí todo queda bajo /api/...
const router = express.Router();

router.use('/auth', authRouter); // /api/auth/...
router.use('/posts', postsRouter); // /api/posts/...
router.use('/users', usersRouter); // /api/users/...
router.use('/notifications', notificationsRouter); // /api/notifications/...
router.use('/chat', chatRouter); // /api/chat/...
router.use('/reports', reportsRouter); // /api/reports (crear reportes)
router.use('/notices', noticesRouter); // /api/notices/...
router.use('/groups', groupsRouter); // /api/groups/...
router.use('/calendar', calendarRouter); // /api/calendar/...
router.use('/marketplace', marketplaceRouter); // /api/marketplace/...
router.use('/sports', sportsRouter); // /api/sports/... (partidos, canchas y apartados)
router.use('/admin', adminRouter); // /api/admin/... (solo Administrador, también la revisión de reportes)

// Siempre al final: cualquier otra ruta bajo /api → 404 { message }
router.use(notFoundHandler);

module.exports = router;
