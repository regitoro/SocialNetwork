const express = require('express');
const groupsController = require('../controller/groups.controller');
const postsController = require('../controller/posts.controller');
const { authenticate } = require('../libs/auth.middleware');
const { uploadImages } = require('../libs/upload');
const { MAX_POST_IMAGES } = require('../service/posts.service');

// Montado en /api/groups. Todas las rutas necesitan sesión.
// Los permisos dentro de cada grupo (admin principal, admins, miembros, Administrador de la plataforma) se validan
// en el service con getGroupPermissions.
const router = express.Router();

router.use(authenticate);

// Grupos
router.get('/', groupsController.getGroups); // ?scope=mine|discover&q=&type=&cursor=&limit=
router.post('/', groupsController.createGroup); // { name, description?, type?, is_private? }
router.get('/unread-count', groupsController.getUnreadCount); // antes que /:id
router.get('/:id', groupsController.getGroup);
router.patch('/:id', groupsController.updateGroup); // { name?, description?, is_private? }
router.delete('/:id', groupsController.deleteGroup);

// Entrar y salir
router.post('/:id/join', groupsController.joinGroup);
router.delete('/:id/join', groupsController.cancelJoinRequest);
router.post('/:id/leave', groupsController.leaveGroup);

// Miembros
router.get('/:id/members', groupsController.getMembers); // ?status=active|pending
router.post('/:id/members', groupsController.addMember); // { user_id }
router.post('/:id/members/:userId/approve', groupsController.approveRequest);
router.patch('/:id/members/:userId/role', groupsController.setMemberRole); // { role }
router.delete('/:id/members/:userId', groupsController.removeMember);

// Publicaciones (las maneja posts: los likes, comentarios, edición y borrado siguen en /posts)
// Los eventos del grupo están en /calendar/events?group_id=
router.get('/:id/posts', postsController.getGroupPosts); // ?cursor=&limit=
// multipart/form-data con hasta 4 imágenes en el campo "images"
router.post('/:id/posts', uploadImages('images', MAX_POST_IMAGES), postsController.createGroupPost);

// Chat del grupo
router.get('/:id/messages', groupsController.getMessages); // ?cursor=&limit=
router.post('/:id/messages', groupsController.sendMessage); // { content, client_id? }
router.patch('/:id/read', groupsController.markAsRead);

module.exports = router;
