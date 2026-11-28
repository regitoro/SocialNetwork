const express = require('express');
const usersController = require('../controller/users.controller');
const moderationController = require('../controller/moderation.controller');
const { authenticate } = require('../libs/auth.middleware');
const { uploadImages } = require('../libs/upload');

// Montado en /api/users. Todas las rutas necesitan sesión.
const router = express.Router();

router.use(authenticate);

// IMPORTANTE: las rutas fijas (/search, /me...) van ANTES que /:username.
// Si no, Express tomaría "search" o "me" como si fueran un nombre de usuario.
// (Por eso tampoco se permite registrarse con esos nombres; ver auth.controller.)
router.get('/search', usersController.search); // ?q=

router.patch('/me', usersController.updateMe);
router.patch('/me/privacy', usersController.updatePrivacy);
router.put('/me/avatar', uploadImages('avatar', 1), usersController.setAvatar);
router.delete('/me/avatar', usersController.removeAvatar);

// Mis avisos de moderación (dominio moderation)
router.get('/me/moderation', moderationController.getMine);
router.get('/me/moderation/pending', moderationController.getMyPending);
router.patch('/me/moderation/:id/acknowledge', moderationController.acknowledge);

// Amistades: primero las rutas fijas (/me/..., /friend-requests/...), después las que llevan :id
router.get('/me/friends', usersController.getMyFriends); // ?cursor=&limit=
router.get('/me/friend-requests/count', usersController.countFriendRequests);
router.get('/me/friend-requests', usersController.getFriendRequests); // ?type=received|sent
router.post('/friend-requests/:requestId/accept', usersController.acceptFriendRequest);
router.delete('/friend-requests/:requestId', usersController.deleteFriendRequest); // rechazar o cancelar
router.post('/:id/friend-request', usersController.sendFriendRequest);
router.delete('/:id/friend', usersController.removeFriend);

router.get('/:username', usersController.getProfile);
router.get('/:username/posts', usersController.getUserPosts); // ?cursor=&limit=

module.exports = router;
