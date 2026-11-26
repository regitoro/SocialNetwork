const express = require('express');
const sportsController = require('../controller/sports.controller');
const { authenticate } = require('../libs/auth.middleware');

// Montado en /api/sports. Todas las rutas necesitan sesión.
// Los permisos (partidos, canchas, revisar y cancelar apartados) se validan en sports.service.
const router = express.Router();

router.use(authenticate);

// Partidos (crear, editar y borrar: Administrador y Administrativo)
router.get('/games', sportsController.listGames); // ?sport=&when=upcoming|results&page=&limit=
router.post('/games', sportsController.createGame);
router.get('/games/:id', sportsController.getGame);
router.patch('/games/:id', sportsController.updateGame); // también cargar el marcador y cambiar status
router.delete('/games/:id', sportsController.deleteGame);

// Canchas (crear, editar y borrar: Administrador y Administrativo; todos ven las activas)
router.get('/courts', sportsController.listCourts); // ?include_inactive=true (solo responsables)
router.post('/courts', sportsController.createCourt); // { name, sport }
router.patch('/courts/:id', sportsController.updateCourt); // { name?, sport?, is_active? }
router.delete('/courts/:id', sportsController.deleteCourt);
router.get('/courts/:id/schedule', sportsController.getCourtSchedule); // ?from=&to= (máximo 14 días)

// Apartados. /mine y /pending-count van antes de las rutas con :id
router.post('/reservations', sportsController.createReservation); // { court_id, date, start_time, end_time, purpose }
router.get('/reservations/mine', sportsController.listMyReservations); // ?status=
router.get('/reservations/pending-count', sportsController.getPendingCount); // responsables
router.get('/reservations', sportsController.listReservations); // ?status=pending&court_id=&page= (responsables)
router.get('/reservations/:id', sportsController.getReservation); // el solicitante o un responsable
router.patch('/reservations/:id/approve', sportsController.approveReservation);
router.patch('/reservations/:id/reject', sportsController.rejectReservation); // { rejection_reason }
router.patch('/reservations/:id/cancel', sportsController.cancelReservation); // { reason? }

module.exports = router;
