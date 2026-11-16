const express = require('express');
const chatController = require('../controller/chat.controller');
const { authenticate } = require('../libs/auth.middleware');

// Montado en /api/chat. Todas las rutas necesitan sesión; solo los dos participantes ven una conversación.
const router = express.Router();

router.use(authenticate);

router.get('/unread-count', chatController.getUnreadCount);

router.get('/conversations', chatController.getConversations); // ?cursor=&limit=
router.post('/conversations', chatController.getOrCreateConversation); // { user_id }
router.get('/conversations/:id', chatController.getConversation);
router.get('/conversations/:id/messages', chatController.getMessages); // ?cursor=&limit=
router.post('/conversations/:id/messages', chatController.sendMessage); // { content, client_id }
router.patch('/conversations/:id/read', chatController.markAsRead);

module.exports = router;
