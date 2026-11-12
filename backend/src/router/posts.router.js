const express = require('express');
const postsController = require('../controller/posts.controller');
const { authenticate } = require('../libs/auth.middleware');

// Montado en /api/posts. Todas las rutas necesitan sesión.
const router = express.Router();

router.use(authenticate);

router.get('/levels', postsController.getLevels);

router.get('/', postsController.getFeed); // ?cursor=&limit=
router.post('/', postsController.createPost);
router.patch('/:id', postsController.updatePost);
router.delete('/:id', postsController.deletePost);

router.post('/:id/like', postsController.toggleLike);

router.get('/:id/comments', postsController.getComments); // ?cursor=&limit=
router.post('/:id/comments', postsController.addComment);
router.delete('/comments/:commentId', postsController.deleteComment);

module.exports = router;
