const express = require('express');
const marketplaceController = require('../controller/marketplace.controller');
const { authenticate } = require('../libs/auth.middleware');
const { uploadImages } = require('../libs/upload');
const { MAX_IMAGES } = require('../libs/marketplace');

// Montado en /api/marketplace. Todas las rutas necesitan sesión.
// Los permisos (editar: el vendedor; borrar: el vendedor o un Administrador) se validan en marketplace.service.
const router = express.Router();

router.use(authenticate);

router.get('/categories', marketplaceController.listCategories); // antes de /:id
router.get('/', marketplaceController.listProducts); // ?q=&category_id=&min_price=&max_price=&sort=&include_sold=&seller=me&liked=me&page=&limit=
// multipart/form-data con de 1 a 4 imágenes en el campo "images" (authenticate va antes: sin sesión no se reciben archivos)
router.post('/', uploadImages('images', MAX_IMAGES), marketplaceController.createProduct);
router.get('/:id', marketplaceController.getProduct);
router.patch('/:id', marketplaceController.updateProduct);
router.delete('/:id', marketplaceController.deleteProduct);
router.post('/:id/contact', marketplaceController.contactSeller); // → { conversation_id }

// "Me interesa" (likes) y preguntas al vendedor (comentarios)
router.post('/:id/like', marketplaceController.toggleLike);
router.get('/:id/comments', marketplaceController.getComments); // ?cursor=&limit=
router.post('/:id/comments', marketplaceController.addComment); // { content, parent_id? }
router.get('/comments/:commentId/replies', marketplaceController.getReplies); // ?cursor=&limit=
router.delete('/comments/:commentId', marketplaceController.deleteComment);

module.exports = router;
