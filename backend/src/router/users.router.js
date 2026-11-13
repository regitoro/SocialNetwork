const express = require('express');
const usersController = require('../controller/users.controller');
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

router.get('/:username', usersController.getProfile);
router.get('/:username/posts', usersController.getUserPosts); // ?cursor=&limit=

module.exports = router;
