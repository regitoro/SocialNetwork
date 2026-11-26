const express = require('express');
const postsController = require('../controller/posts.controller');
const { authenticate } = require('../libs/auth.middleware');
const { uploadImages } = require('../libs/upload');
const { MAX_POST_IMAGES } = require('../service/posts.service');
//multer
// Montado en /api/posts. Todas las rutas necesitan sesión.
const router = express.Router();

router.use(authenticate);

router.get('/levels', postsController.getLevels);

router.get('/', postsController.getFeed); // ?cursor=&limit=&filter=all|friends|official
// multipart/form-data con hasta 4 imágenes en el campo "images" (authenticate va antes: sin sesión no se reciben archivos)
router.post('/', uploadImages('images', MAX_POST_IMAGES), postsController.createPost);
router.get('/:id', postsController.getPost); // después de /levels: si no, "levels" se tomaría como :id
router.patch('/:id', postsController.updatePost);
router.delete('/:id', postsController.deletePost);

router.post('/:id/like', postsController.toggleLike);

router.get('/:id/comments', postsController.getComments); // ?cursor=&limit=
router.post('/:id/comments', postsController.addComment); // { content, parent_id? }
router.get('/comments/:commentId/replies', postsController.getReplies); // ?cursor=&limit=
router.delete('/comments/:commentId', postsController.deleteComment);

module.exports = router;
