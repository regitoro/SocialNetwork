const express = require('express');
const authRouter = require('./auth.router');
const postsRouter = require('./posts.router');
const usersRouter = require('./users.router');
const notificationsRouter = require('./notifications.router');
const chatRouter = require('./chat.router');
const adminRouter = require('./admin.router');
const reportsRouter = require('./reports.router');

// Router principal. server.js lo monta en /api, así que aquí todo queda bajo /api/...
const router = express.Router();

router.use('/auth', authRouter); // /api/auth/...
router.use('/posts', postsRouter); // /api/posts/...
router.use('/users', usersRouter); // /api/users/...
router.use('/notifications', notificationsRouter); // /api/notifications/...
router.use('/chat', chatRouter); // /api/chat/...
router.use('/reports', reportsRouter); // /api/reports (crear reportes)
router.use('/admin', adminRouter); // /api/admin/... (solo Administrador, también la revisión de reportes)

module.exports = router;
