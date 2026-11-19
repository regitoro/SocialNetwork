const express = require('express');
const noticesController = require('../controller/notices.controller');
const { authenticate, authorize } = require('../libs/auth.middleware');
const { NOTICE_PUBLISHER_ROLES } = require('../libs/notices');

// Montado en /api/notices. Todas las rutas necesitan sesión; leer lo puede hacer cualquiera.
// Editar y borrar (autor o Administrador) se validan en el service con assertCanManageNotice.
const router = express.Router();

router.use(authenticate);

router.get('/', noticesController.getNotices); // ?cursor=&limit=&priority=&q=
router.get('/highlighted', noticesController.getHighlighted); // antes que /:id
router.get('/:id', noticesController.getNotice);
router.post('/', authorize(...NOTICE_PUBLISHER_ROLES), noticesController.createNotice); // { title, content, priority? }
router.patch('/:id', noticesController.updateNotice); // { title?, content?, priority? }
router.delete('/:id', noticesController.deleteNotice);

module.exports = router;
