const express = require('express');
const calendarController = require('../controller/calendar.controller');
const { authenticate } = require('../libs/auth.middleware');

// Montado en /api/calendar. Todas las rutas necesitan sesión.
// Los permisos (eventos escolares, eventos de grupo, tareas y categorías) se validan en calendar.service.
const router = express.Router();

router.use(authenticate);

// Calendario personal (eventos escolares agregados + eventos de mis grupos + mis tareas)
router.get('/', calendarController.getCalendar); // ?from=YYYY-MM-DD&to=YYYY-MM-DD (máximo 93 días)
router.get('/upcoming', calendarController.getUpcoming); // ?days=7

// Eventos (escolares y de grupo)
router.get('/events', calendarController.listEvents); // ?from=&to=&category_id=&group_id=
router.post('/events', calendarController.createEvent);
router.get('/events/:id', calendarController.getEvent);
router.patch('/events/:id', calendarController.updateEvent);
router.delete('/events/:id', calendarController.deleteEvent);
router.post('/events/:id/add', calendarController.addToCalendar); // solo eventos escolares
router.delete('/events/:id/add', calendarController.removeFromCalendar);

// Tareas personales
router.post('/tasks', calendarController.createTask); // { title, event_date, color? }
router.patch('/tasks/:id', calendarController.updateTask); // { title?, event_date?, color?, is_completed? }
router.delete('/tasks/:id', calendarController.deleteTask);

// Paletas de colores (categorías, tareas y eventos de grupo; no comparten colores)
router.get('/colors', calendarController.getColors);

// Categorías (crear, editar y borrar: Administrativo y Administrador)
router.get('/categories', calendarController.listCategories);
router.post('/categories', calendarController.createCategory); // { name, color? }
router.patch('/categories/:id', calendarController.updateCategory); // { name?, color? }
router.delete('/categories/:id', calendarController.deleteCategory);

module.exports = router;
