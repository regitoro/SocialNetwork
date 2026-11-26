// Prueba de extremo a extremo de Deportes (/api/sports): partidos, canchas y apartados con sus permisos, choques de
// horario, aprobación con rechazo automático, notificaciones y fechas como texto.
// Requisitos: el backend corriendo (npm run dev) y el seed aplicado (npm run seed; crea las canchas iniciales).
// Uso: npm run test:sports
// Crea usuarios y canchas temporales y al final los borra (los apartados se borran en cascada con las canchas).
const { Court, SportsGame } = require('./src/models');
const { ROLES } = require('./src/libs/roles');
const { NOTIFICATION_TYPES } = require('./src/libs/notificationTypes');
const { today, currentTime, addDays } = require('./src/libs/calendar');
const { DEFAULT_COURTS, AUTO_REJECT_REASON, MAX_ADVANCE_DAYS, COURT_HOURS } = require('./src/libs/sports');
const { suffix, call, check, show, createUser, loginAdmin, run } = require('./test-helpers');

const createdCourts = [];
const createdGames = [];

const reserve = (user, data) =>
  call('POST', '/sports/reservations', user.token, { purpose: 'Partido amistoso de prueba', ...data });
const notificationsOf = async (user) => (await call('GET', '/notifications?limit=50', user.token)).data.notifications;
const findNotification = (list, type, referenceId) => list.find((n) => n.type === type && n.reference_id === referenceId);

async function main() {
  try {
    await tests();
  } finally {
    // created_by de sports_games es RESTRICT: los partidos se borran antes que los usuarios
    if (createdGames.length) await SportsGame.destroy({ where: { id: createdGames } });
    if (createdCourts.length) await Court.destroy({ where: { id: createdCourts } });
  }
}

async function tests() {
  const ana = await createUser('s_ana');
  const beto = await createUser('s_beto');
  const dani = await createUser('s_dani');
  const carla = await createUser('s_carla', ROLES.ADMINISTRATIVO);
  const admin = await loginAdmin();

  const day = today();
  const D = addDays(day, 1); // mañana: todas sus horas están en el futuro
  const D2 = addDays(day, 2);

  // =====================================================================================
  // Canchas
  // =====================================================================================
  const courts = await call('GET', '/sports/courts', ana.token);
  show('GET /sports/courts', courts);
  check(
    'el seed creó las 3 canchas iniciales y todos las ven',
    courts.status === 200 && DEFAULT_COURTS.every((c) => courts.data.courts.some((x) => x.name === c.name && x.sport === c.sport))
  );
  check('un Alumno no crea canchas → 403', (await call('POST', '/sports/courts', ana.token, { name: `Cancha ${suffix}`, sport: 'futbol' })).status === 403);
  const courtRes = await call('POST', '/sports/courts', carla.token, { name: `  Cancha prueba ${suffix}  `, sport: 'futbol' });
  show('POST /sports/courts (Administrativo)', courtRes);
  const court = courtRes.data.court;
  if (court) createdCourts.push(court.id);
  check('un Administrativo crea una cancha → 201 con trim', courtRes.status === 201 && court.name === `Cancha prueba ${suffix}` && court.is_active === true);
  check('nombre repetido → 409', (await call('POST', '/sports/courts', carla.token, { name: `Cancha prueba ${suffix}`, sport: 'otro' })).status === 409);
  check('deporte inválido → 400', (await call('POST', '/sports/courts', carla.token, { name: `Otra ${suffix}`, sport: 'tenis' })).status === 400);

  const inactiveRes = await call('POST', '/sports/courts', admin.token, { name: `Cancha cerrada ${suffix}`, sport: 'voleibol' });
  const inactive = inactiveRes.data.court;
  createdCourts.push(inactive.id);
  const deactivated = await call('PATCH', `/sports/courts/${inactive.id}`, carla.token, { is_active: false });
  check('desactivar una cancha → 200 con is_active false', deactivated.status === 200 && deactivated.data.court.is_active === false);
  check('los usuarios ya no ven la inactiva', !(await call('GET', '/sports/courts', ana.token)).data.courts.some((c) => c.id === inactive.id));
  check(
    'los responsables la ven con include_inactive=true',
    (await call('GET', '/sports/courts?include_inactive=true', carla.token)).data.courts.some((c) => c.id === inactive.id)
  );
  check('solicitar una cancha inactiva → 404', (await reserve(ana, { court_id: inactive.id, date: D, start_time: '09:00', end_time: '10:00' })).status === 404);

  // =====================================================================================
  // Partidos
  // =====================================================================================
  const gameData = {
    sport: 'futbol',
    title: 'Final del torneo interfacultades',
    home_team: 'Ingeniería',
    away_team: 'Derecho',
    date: '2026-12-31',
    time: '18:30',
    location: 'Campo principal',
    court_id: court.id,
  };
  const alumnoGame = await call('POST', '/sports/games', ana.token, gameData);
  show('POST /sports/games (Alumno)', alumnoGame);
  check('un Alumno crea un partido → 403', alumnoGame.status === 403);

  const gameRes = await call('POST', '/sports/games', carla.token, gameData);
  show('POST /sports/games (Administrativo)', gameRes);
  const game = gameRes.data.game;
  if (game) createdGames.push(game.id);
  check(
    'un Administrativo crea un partido → 201 (programado, sin marcador)',
    gameRes.status === 201 && game.status === 'scheduled' && game.home_score === null && game.court?.id === court.id
  );
  check('la fecha del partido no se desplaza (texto) y la hora es HH:MM', game.date === '2026-12-31' && game.time === '18:30', `${game.date} ${game.time}`);
  check('mismo equipo de los dos lados → 400', (await call('POST', '/sports/games', carla.token, { ...gameData, away_team: 'ingeniería' })).status === 400);
  check('sin título → 400', (await call('POST', '/sports/games', carla.token, { ...gameData, title: '' })).status === 400);

  const noScore = await call('PATCH', `/sports/games/${game.id}`, carla.token, { status: 'finished' });
  check('terminar sin marcador → 400', noScore.status === 400, noScore.data.message);
  const scored = await call('PATCH', `/sports/games/${game.id}`, carla.token, { status: 'finished', home_score: 3, away_score: 1 });
  show('PATCH /sports/games/:id (cargar marcador)', scored);
  check('cargar el marcador → finished 3-1', scored.status === 200 && scored.data.game.status === 'finished' && scored.data.game.home_score === 3 && scored.data.game.away_score === 1);
  check('un Alumno no edita partidos → 403', (await call('PATCH', `/sports/games/${game.id}`, ana.token, { title: 'Hackeado' })).status === 403);

  const results = await call('GET', '/sports/games?when=results&sport=futbol&limit=50', ana.token);
  const upcoming = await call('GET', '/sports/games?when=upcoming&limit=50', ana.token);
  check('terminado: aparece en Resultados y no en Próximos', results.data.games.some((g) => g.id === game.id) && !upcoming.data.games.some((g) => g.id === game.id));
  check('el Alumno ve el partido con can_edit false', results.data.games.find((g) => g.id === game.id)?.can_edit === false);

  const nextGame = await call('POST', '/sports/games', admin.token, { ...gameData, title: 'Semifinal', date: D2, time: null });
  createdGames.push(nextGame.data.game.id);
  const laterGame = await call('POST', '/sports/games', admin.token, { ...gameData, title: 'Cuartos', date: D, time: '10:00' });
  createdGames.push(laterGame.data.game.id);
  const up = (await call('GET', '/sports/games?when=upcoming&limit=50', ana.token)).data.games.map((g) => g.id);
  check(
    'Próximos: ordenados por fecha ascendente',
    up.includes(nextGame.data.game.id) && up.indexOf(laterGame.data.game.id) < up.indexOf(nextGame.data.game.id)
  );
  check('when inválido → 400', (await call('GET', '/sports/games?when=ayer', ana.token)).status === 400);
  check('reabrir un partido (scheduled) borra el marcador', (await call('PATCH', `/sports/games/${game.id}`, carla.token, { status: 'scheduled' })).data.game.home_score === null);
  check('borrar partido (Administrativo) → 204', (await call('DELETE', `/sports/games/${laterGame.data.game.id}`, carla.token)).status === 204);
  check('el partido borrado → 404', (await call('GET', `/sports/games/${laterGame.data.game.id}`, ana.token)).status === 404);

  // =====================================================================================
  // Solicitudes inválidas
  // =====================================================================================
  const slot = { court_id: court.id, date: D, start_time: '09:00', end_time: '10:00' };
  const invalid = [
    ['fecha pasada', { ...slot, date: addDays(day, -1) }],
    [`hora antes de abrir (${COURT_HOURS.open})`, { ...slot, start_time: '06:00', end_time: '07:00' }],
    [`hora después de cerrar (${COURT_HOURS.close})`, { ...slot, start_time: '20:00', end_time: '22:00' }],
    ['4 horas', { ...slot, start_time: '08:00', end_time: '12:00' }],
    ['minutos no exactos', { ...slot, start_time: '08:30', end_time: '09:30' }],
    [`más de ${MAX_ADVANCE_DAYS} días`, { ...slot, date: addDays(day, MAX_ADVANCE_DAYS + 1) }],
    ['fin antes del inicio', { ...slot, start_time: '10:00', end_time: '09:00' }],
    ['propósito muy corto', { ...slot, purpose: '  hola ' }],
    ['fecha inexistente', { ...slot, date: '2026-02-30' }],
  ];
  for (const [label, data] of invalid) {
    const res = await reserve(ana, data);
    check(`solicitud con ${label} → 400`, res.status === 400, res.data.message);
  }
  const now = currentTime();
  if (now >= '08:00' && now < COURT_HOURS.close) {
    const past = await reserve(ana, { ...slot, date: day, start_time: '07:00', end_time: '08:00' });
    check('hoy, con una hora de inicio que ya pasó → 400', past.status === 400, past.data.message);
  } else {
    console.log(`(se omite "hora de hoy que ya pasó": son las ${now})`);
  }
  const limit30 = await reserve(admin, { ...slot, date: addDays(day, MAX_ADVANCE_DAYS) });
  check(`a ${MAX_ADVANCE_DAYS} días exactos sí se puede → 201`, limit30.status === 201, limit30.data.message);
  await call('PATCH', `/sports/reservations/${limit30.data.reservation.id}/cancel`, admin.token);

  // =====================================================================================
  // Dos usuarios piden el mismo horario; se aprueba uno → el otro se rechaza solo
  // =====================================================================================
  const anaRes = await reserve(ana, { ...slot, start_time: '09:00', end_time: '11:00', purpose: '  Partido amistoso de Ingeniería  ' });
  show('POST /sports/reservations (Ana, 09:00-11:00)', anaRes);
  const anaReservation = anaRes.data.reservation;
  check(
    'solicitud → 201 pendiente, con trim, fecha y horas como texto',
    anaRes.status === 201 && anaReservation.status === 'pending' && anaReservation.purpose === 'Partido amistoso de Ingeniería' &&
      anaReservation.date === D && anaReservation.start_time === '09:00' && anaReservation.end_time === '11:00'
  );
  const betoRes = await reserve(beto, { ...slot, start_time: '10:00', end_time: '11:00' });
  check('otra solicitud PENDIENTE que choca sí se puede (solo choca con aprobados)', betoRes.status === 201);
  const betoReservation = betoRes.data.reservation;

  const carlaNotifications = await notificationsOf(carla);
  const request = findNotification(carlaNotifications, NOTIFICATION_TYPES.COURT_REQUEST, anaReservation.id);
  check(
    'los responsables reciben court_request con cancha, fecha y horas en preview',
    request?.actor?.id === ana.user.id && request.preview?.court === court.name && request.preview?.date === D &&
      request.preview?.start_time === '09:00' && request.preview?.end_time === '11:00',
    JSON.stringify(request?.preview)
  );
  check('el Administrador también la recibe', Boolean(findNotification(await notificationsOf(admin), NOTIFICATION_TYPES.COURT_REQUEST, anaReservation.id)));
  const pendingCount = await call('GET', '/sports/reservations/pending-count', carla.token);
  check('GET /reservations/pending-count (responsable) ≥ 2', pendingCount.status === 200 && pendingCount.data.pending_count >= 2);
  check('un Alumno no ve el contador → 403', (await call('GET', '/sports/reservations/pending-count', ana.token)).status === 403);
  check('un Alumno no ve la lista de solicitudes → 403', (await call('GET', '/sports/reservations', ana.token)).status === 403);
  const list = await call('GET', `/sports/reservations?status=pending&court_id=${court.id}`, carla.token);
  check(
    'lista de pendientes por cancha (responsable), con el solicitante',
    list.status === 200 && list.data.total === 2 && list.data.reservations.every((r) => r.court.id === court.id && r.user?.username)
  );

  check('un Alumno intenta aprobar → 403', (await call('PATCH', `/sports/reservations/${anaReservation.id}/approve`, beto.token)).status === 403);
  const approved = await call('PATCH', `/sports/reservations/${anaReservation.id}/approve`, carla.token);
  show('PATCH /sports/reservations/:id/approve', approved);
  check(
    'aprobar → approved con reviewed_by y reviewed_at',
    approved.status === 200 && approved.data.reservation.status === 'approved' &&
      approved.data.reservation.reviewed_by?.id === carla.user.id && Boolean(approved.data.reservation.reviewed_at)
  );
  const betoMine = (await call('GET', '/sports/reservations/mine', beto.token)).data.reservations.find((r) => r.id === betoReservation.id);
  check('la otra queda rechazada sola con "Horario ocupado"', betoMine?.status === 'rejected' && betoMine.rejection_reason === AUTO_REJECT_REASON, JSON.stringify(betoMine));
  check('aprobar de nuevo → 409', (await call('PATCH', `/sports/reservations/${anaReservation.id}/approve`, carla.token)).status === 409);
  check('aprobar la rechazada → 409', (await call('PATCH', `/sports/reservations/${betoReservation.id}/approve`, carla.token)).status === 409);

  const anaApproved = findNotification(await notificationsOf(ana), NOTIFICATION_TYPES.COURT_APPROVED, anaReservation.id);
  check('Ana recibe court_approved (con la fecha sin desplazar)', anaApproved?.preview?.date === D && anaApproved.actor?.id === carla.user.id, JSON.stringify(anaApproved?.preview));
  check('Beto recibe court_rejected', Boolean(findNotification(await notificationsOf(beto), NOTIFICATION_TYPES.COURT_REJECTED, betoReservation.id)));
  check(
    'al resolverse, se quita el court_request a los responsables',
    !findNotification(await notificationsOf(carla), NOTIFICATION_TYPES.COURT_REQUEST, anaReservation.id) &&
      !findNotification(await notificationsOf(carla), NOTIFICATION_TYPES.COURT_REQUEST, betoReservation.id)
  );

  // =====================================================================================
  // Choques con un aprobado y horarios contiguos
  // =====================================================================================
  const clash = await reserve(beto, { ...slot, start_time: '10:00', end_time: '12:00' });
  show('POST /sports/reservations que choca con uno aprobado', clash);
  check('solicitar un horario que choca con uno aprobado → 409 "Ese horario ya está apartado"', clash.status === 409 && clash.data.message === 'Ese horario ya está apartado');
  const after = await reserve(beto, { ...slot, start_time: '11:00', end_time: '12:00' });
  const before = await reserve(ana, { ...slot, start_time: '08:00', end_time: '09:00' });
  check('horarios contiguos (11-12 y 8-9 junto a 9-11) NO chocan → 201', after.status === 201 && before.status === 201);
  const afterApproved = await call('PATCH', `/sports/reservations/${after.data.reservation.id}/approve`, admin.token);
  check('aprobar el contiguo (11-12) → 200', afterApproved.status === 200);

  // Dos responsables aprueban al mismo tiempo dos solicitudes que chocan: solo una pasa (FOR UPDATE)
  const race1 = await reserve(ana, { ...slot, date: D2, start_time: '14:00', end_time: '16:00' });
  const race2 = await reserve(beto, { ...slot, date: D2, start_time: '15:00', end_time: '16:00' });
  const raced = await Promise.all([
    call('PATCH', `/sports/reservations/${race1.data.reservation.id}/approve`, carla.token),
    call('PATCH', `/sports/reservations/${race2.data.reservation.id}/approve`, admin.token),
  ]);
  const statuses = raced.map((r) => r.status).sort();
  check('dos aprobaciones simultáneas que chocan → una 200 y otra 409', JSON.stringify(statuses) === '[200,409]', statuses.join(', '));

  // =====================================================================================
  // schedule: aprobados para todos, pendientes solo para su dueño
  // =====================================================================================
  const anaSchedule = await call('GET', `/sports/courts/${court.id}/schedule?from=${D}&to=${D}`, ana.token);
  show('GET /sports/courts/:id/schedule (Ana)', anaSchedule);
  const approvedIds = anaSchedule.data.approved.map((r) => r.id);
  check(
    'schedule: los aprobados con fecha, horas, propósito y username',
    approvedIds.includes(anaReservation.id) && approvedIds.includes(after.data.reservation.id) &&
      anaSchedule.data.approved.every((r) => r.date === D && r.user.username && r.purpose && /^\d\d:00$/.test(r.start_time))
  );
  check('schedule: Ana ve su pendiente (8-9)', anaSchedule.data.my_pending.some((r) => r.id === before.data.reservation.id && r.is_mine));
  const betoSchedule = await call('GET', `/sports/courts/${court.id}/schedule?from=${D}&to=${D}`, beto.token);
  check(
    'schedule: Beto ve los mismos aprobados, pero no la pendiente de Ana',
    JSON.stringify(betoSchedule.data.approved.map((r) => r.id)) === JSON.stringify(approvedIds) &&
      !betoSchedule.data.my_pending.some((r) => r.id === before.data.reservation.id)
  );
  check('schedule: rechazadas y canceladas no aparecen', !approvedIds.includes(betoReservation.id));
  check('schedule de más de 14 días → 400', (await call('GET', `/sports/courts/${court.id}/schedule?from=${D}&to=${addDays(D, 14)}`, ana.token)).status === 400);
  check('schedule de 14 días → 200', (await call('GET', `/sports/courts/${court.id}/schedule?from=${D}&to=${addDays(D, 13)}`, ana.token)).status === 200);

  // =====================================================================================
  // Máximo 3 pendientes por usuario
  // =====================================================================================
  for (const start of ['08', '09', '10']) {
    await reserve(dani, { ...slot, date: D2, start_time: `${start}:00`, end_time: `${Number(start) + 1}:00`.padStart(5, '0') });
  }
  const fourth = await reserve(dani, { ...slot, date: D2, start_time: '11:00', end_time: '12:00' });
  show('POST /sports/reservations (cuarta pendiente)', fourth);
  check('la cuarta solicitud pendiente → 400', fourth.status === 400, fourth.data.message);

  // =====================================================================================
  // Rechazar y cancelar
  // =====================================================================================
  const daniMine = (await call('GET', '/sports/reservations/mine?status=pending', dani.token)).data.reservations;
  check('mine?status=pending: las 3 de Dani', daniMine.length === 3 && daniMine.every((r) => r.can_cancel));
  check('rechazar sin motivo → 400', (await call('PATCH', `/sports/reservations/${daniMine[0].id}/reject`, carla.token, {})).status === 400);
  const rejected = await call('PATCH', `/sports/reservations/${daniMine[0].id}/reject`, carla.token, { rejection_reason: 'Hay mantenimiento' });
  check('rechazar con motivo → rejected con el motivo', rejected.data.reservation?.status === 'rejected' && rejected.data.reservation.rejection_reason === 'Hay mantenimiento');
  check('Dani recibe court_rejected', Boolean(findNotification(await notificationsOf(dani), NOTIFICATION_TYPES.COURT_REJECTED, daniMine[0].id)));

  check('otro usuario no cancela un apartado ajeno → 403', (await call('PATCH', `/sports/reservations/${anaReservation.id}/cancel`, beto.token)).status === 403);
  const managerNoReason = await call('PATCH', `/sports/reservations/${daniMine[1].id}/cancel`, carla.token);
  check('un responsable cancela uno ajeno sin motivo → 400', managerNoReason.status === 400, managerNoReason.data.message);
  const managerCancel = await call('PATCH', `/sports/reservations/${daniMine[1].id}/cancel`, carla.token, { reason: 'Evento institucional' });
  check('con motivo → cancelled', managerCancel.data.reservation?.status === 'cancelled' && managerCancel.data.reservation.rejection_reason === 'Evento institucional');

  const cancelled = await call('PATCH', `/sports/reservations/${anaReservation.id}/cancel`, ana.token);
  show('PATCH /sports/reservations/:id/cancel (Ana, su apartado aprobado)', cancelled);
  check('el solicitante cancela su apartado aprobado → cancelled', cancelled.status === 200 && cancelled.data.reservation.status === 'cancelled');
  check('cancelar de nuevo → 400', (await call('PATCH', `/sports/reservations/${anaReservation.id}/cancel`, ana.token)).status === 400);
  const freeAgain = await reserve(beto, { ...slot, start_time: '10:00', end_time: '11:00' });
  check('el horario vuelve a estar libre: Beto lo solicita → 201', freeAgain.status === 201, freeAgain.data.message);
  check(
    'y ya no aparece en el schedule',
    !(await call('GET', `/sports/courts/${court.id}/schedule?from=${D}&to=${D}`, beto.token)).data.approved.some((r) => r.id === anaReservation.id)
  );

  // Borrar una cancha borra sus apartados y deja sus partidos sin cancha
  check('un Alumno no borra canchas → 403', (await call('DELETE', `/sports/courts/${court.id}`, ana.token)).status === 403);
  const deletedCourt = await call('DELETE', `/sports/courts/${court.id}`, carla.token);
  check('borrar la cancha → 204', deletedCourt.status === 204);
  check('su partido queda sin cancha', (await call('GET', `/sports/games/${game.id}`, ana.token)).data.game.court === null);
  check('sus apartados ya no existen (mis apartados vacío para esa cancha)', !(await call('GET', '/sports/reservations/mine', ana.token)).data.reservations.some((r) => r.id === anaReservation.id));
}

run(main);
