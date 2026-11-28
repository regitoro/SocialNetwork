// Prueba de extremo a extremo de Deportes (/api/sports): partidos, canchas y apartados con sus permisos, choques de
// horario, aprobación con rechazo automático, notificaciones y fechas como texto.
// Requisitos: el backend corriendo (npm run dev) y el seed aplicado (npm run seed; crea las canchas iniciales).
// Uso: npm run test:sports
// Crea usuarios y canchas temporales y al final los borra (los apartados se borran en cascada con las canchas).
const { Court, SportsGame } = require('./src/models');
const { ROLES } = require('./src/libs/roles');
const { NOTIFICATION_TYPES } = require('./src/libs/notificationTypes');
const { today, currentTime, addDays, weekdayOf } = require('./src/libs/calendar');
const { DEFAULT_COURTS, AUTO_REJECT_REASON, MAX_ADVANCE_DAYS, COURT_HOURS, COURT_DAYS, CLOSED_DAY_MESSAGE } = require('./src/libs/sports');
const { suffix, call, check, show, createUser, loginAdmin, run } = require('./test-helpers');

const createdCourts = [];
const createdGames = [];

const reserve = (user, data) =>
  call('POST', '/sports/reservations', user.token, { purpose: 'Partido amistoso de prueba', ...data });
const notificationsOf = async (user) => (await call('GET', '/notifications?limit=50', user.token)).data.notifications;
const findNotification = (list, type, referenceId) => list.find((n) => n.type === type && n.reference_id === referenceId);
const isOpenDay = (date) => COURT_DAYS.includes(weekdayOf(date));
// El primer día con canchas abiertas desde date (avanzando o retrocediendo): así las pruebas no caen en domingo
const openDayFrom = (date, step = 1) => (isOpenDay(date) ? date : openDayFrom(addDays(date, step), step));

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
  const D = openDayFrom(addDays(day, 1)); // desde mañana: todas sus horas están en el futuro (nunca domingo)
  const D2 = openDayFrom(addDays(D, 1));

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
    time: '18:00',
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
  check('la fecha del partido no se desplaza (texto) y la hora es HH:MM', game.date === '2026-12-31' && game.time === '18:00', `${game.date} ${game.time}`);
  check('mismo equipo de los dos lados → 400', (await call('POST', '/sports/games', carla.token, { ...gameData, away_team: 'ingeniería' })).status === 400);
  check('sin título → 400', (await call('POST', '/sports/games', carla.token, { ...gameData, title: '' })).status === 400);
  const { time: _omit, ...withoutTime } = gameData;
  void _omit;
  const noTimeGame = await call('POST', '/sports/games', carla.token, withoutTime);
  check('sin hora de inicio → 400 (es obligatoria)', noTimeGame.status === 400, noTimeGame.data.message);
  const clearTime = await call('PATCH', `/sports/games/${game.id}`, carla.token, { time: null });
  check('quitarle la hora a un partido → 400', clearTime.status === 400, clearTime.data.message);

  const noScore = await call('PATCH', `/sports/games/${game.id}`, carla.token, { status: 'finished' });
  check('terminar sin marcador → 400', noScore.status === 400, noScore.data.message);
  const futureScore = await call('PATCH', `/sports/games/${game.id}`, carla.token, { status: 'finished', home_score: 3, away_score: 1 });
  check(
    'cargar el resultado de un partido futuro → 400',
    futureScore.status === 400 && futureScore.data.message === 'Solo puedes cargar el resultado de partidos que ya se jugaron o son hoy',
    futureScore.data.message
  );
  check('un Alumno no edita partidos → 403', (await call('PATCH', `/sports/games/${game.id}`, ana.token, { title: 'Hackeado' })).status === 403);

  // Partidos con fecha pasada: se pueden crear (sin cancha: no se aparta nada), incluso con su marcador
  const yesterday = addDays(day, -1);
  const pastData = { ...gameData, title: 'Amistoso de la semana pasada', date: addDays(day, -7), court_id: null };
  const pastGame = await call('POST', '/sports/games', carla.token, pastData);
  if (pastGame.data.game) createdGames.push(pastGame.data.game.id);
  check(
    'crear un partido con fecha pasada → 201 con result_pending',
    pastGame.status === 201 && pastGame.data.game.status === 'scheduled' && pastGame.data.game.result_pending === true
  );
  const pastScored = await call('POST', '/sports/games', carla.token, { ...pastData, title: 'Partido ya jugado', status: 'finished', home_score: 2, away_score: 2 });
  if (pastScored.data.game) createdGames.push(pastScored.data.game.id);
  check(
    'crear un partido pasado con su marcador en la misma petición → finished 2-2',
    pastScored.status === 201 && pastScored.data.game.status === 'finished' && pastScored.data.game.home_score === 2 && pastScored.data.game.result_pending === false
  );
  check(
    'crear un partido futuro con marcador → 400',
    (await call('POST', '/sports/games', carla.token, { ...gameData, court_id: null, status: 'finished', home_score: 1, away_score: 0 })).status === 400
  );
  const scored = await call('PATCH', `/sports/games/${pastGame.data.game.id}`, carla.token, { status: 'finished', home_score: 3, away_score: 1 });
  show('PATCH /sports/games/:id (cargar marcador)', scored);
  check(
    'cargar el marcador de un partido pasado → finished 3-1, sin result_pending',
    scored.status === 200 && scored.data.game.status === 'finished' && scored.data.game.home_score === 3 && scored.data.game.away_score === 1 && scored.data.game.result_pending === false
  );
  const todayGame = await call('POST', '/sports/games', carla.token, { ...gameData, title: 'Partido de hoy', date: day, time: '07:00', court_id: null });
  if (todayGame.data.game) createdGames.push(todayGame.data.game.id);
  check(
    'un partido de hoy acepta el resultado',
    (await call('PATCH', `/sports/games/${todayGame.data.game.id}`, carla.token, { status: 'finished', home_score: 0, away_score: 1 })).status === 200
  );
  check('pasar a terminado con una fecha futura → 400', (await call('PATCH', `/sports/games/${todayGame.data.game.id}`, carla.token, { date: addDays(day, 3) })).status === 400);
  const pendingGame = await call('POST', '/sports/games', carla.token, { ...pastData, title: 'Sin resultado', date: yesterday });
  if (pendingGame.data.game) createdGames.push(pendingGame.data.game.id);
  const futureCancelled = await call('POST', '/sports/games', carla.token, { ...gameData, title: 'Cancelado a futuro', date: D2, court_id: null });
  if (futureCancelled.data.game) createdGames.push(futureCancelled.data.game.id);
  check(
    'cancelar un partido futuro se permite',
    (await call('PATCH', `/sports/games/${futureCancelled.data.game.id}`, carla.token, { status: 'cancelled' })).data?.game?.status === 'cancelled'
  );

  const results = await call('GET', '/sports/games?when=results&sport=futbol&limit=50', ana.token);
  const upcoming = await call('GET', '/sports/games?when=upcoming&limit=50', ana.token);
  const inResults = (id) => results.data.games.some((g) => g.id === id);
  const inUpcoming = (id) => upcoming.data.games.some((g) => g.id === id);
  const finishedId = pastGame.data.game.id;
  check('terminado: aparece en Resultados y no en Próximos', inResults(finishedId) && !inUpcoming(finishedId));
  check(
    'programado con fecha pasada: en Resultados con result_pending',
    inResults(pendingGame.data.game.id) && !inUpcoming(pendingGame.data.game.id) && results.data.games.find((g) => g.id === pendingGame.data.game.id).result_pending === true
  );
  check('cancelado (aunque sea futuro): en Resultados y no en Próximos', inResults(futureCancelled.data.game.id) && !inUpcoming(futureCancelled.data.game.id));
  check('programado futuro: en Próximos con result_pending false', inUpcoming(game.id) && upcoming.data.games.find((g) => g.id === game.id).result_pending === false);
  check('el Alumno ve el partido con can_edit false', results.data.games.find((g) => g.id === finishedId)?.can_edit === false);

  const nextGame = await call('POST', '/sports/games', admin.token, { ...gameData, title: 'Semifinal', date: D2, time: '12:00', court_id: null });
  createdGames.push(nextGame.data.game.id);
  const laterGame = await call('POST', '/sports/games', admin.token, { ...gameData, title: 'Cuartos', date: D, time: '10:00' });
  createdGames.push(laterGame.data.game.id);
  const up = (await call('GET', '/sports/games?when=upcoming&limit=50', ana.token)).data.games.map((g) => g.id);
  check(
    'Próximos: ordenados por fecha ascendente',
    up.includes(nextGame.data.game.id) && up.indexOf(laterGame.data.game.id) < up.indexOf(nextGame.data.game.id)
  );
  check('when inválido → 400', (await call('GET', '/sports/games?when=ayer', ana.token)).status === 400);
  check('reabrir un partido (scheduled) borra el marcador', (await call('PATCH', `/sports/games/${finishedId}`, carla.token, { status: 'scheduled' })).data.game.home_score === null);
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
  let sunday = addDays(day, 1);
  while (weekdayOf(sunday) !== 0) sunday = addDays(sunday, 1);
  const closed = await reserve(ana, { ...slot, date: sunday });
  show(`POST /sports/reservations en domingo (${sunday})`, closed);
  check('solicitar un domingo → 400 "La universidad no abre los domingos"', closed.status === 400 && closed.data.message === CLOSED_DAY_MESSAGE, closed.data.message);
  const sundayGame = await call('POST', '/sports/games', carla.token, { ...gameData, title: 'Domingo', date: sunday, time: '10:00' });
  if (sundayGame.data.game) createdGames.push(sundayGame.data.game.id);
  check('un partido con cancha en domingo → 400 (no se aparta)', sundayGame.status === 400 && sundayGame.data.message === CLOSED_DAY_MESSAGE, sundayGame.data.message);
  const now = currentTime();
  if (now >= '08:00' && now < COURT_HOURS.close) {
    const past = await reserve(ana, { ...slot, date: day, start_time: '07:00', end_time: '08:00' });
    check('hoy, con una hora de inicio que ya pasó → 400', past.status === 400, past.data.message);
  } else {
    console.log(`(se omite "hora de hoy que ya pasó": son las ${now})`);
  }
  const lastDay = openDayFrom(addDays(day, MAX_ADVANCE_DAYS), -1);
  const limit30 = await reserve(admin, { ...slot, date: lastDay });
  check(`el último día hábil dentro de ${MAX_ADVANCE_DAYS} días sí se puede → 201`, limit30.status === 201, limit30.data.message);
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

  const anaDetail = await call('GET', `/sports/reservations/${anaReservation.id}`, ana.token);
  show('GET /sports/reservations/:id (Ana, su solicitud)', anaDetail);
  const detail = anaDetail.data.reservation;
  check(
    'detalle para el solicitante: cancha, horario, duración, propósito, estado y solicitante con rol y avatar',
    anaDetail.status === 200 && detail.court.id === court.id && detail.date === D && detail.start_time === '09:00' &&
      detail.end_time === '11:00' && detail.duration_hours === 2 && detail.status === 'pending' && Boolean(detail.created_at) &&
      detail.user.id === ana.user.id && detail.user.role === ROLES.ALUMNO && 'avatar_url' in detail.user
  );
  check('el solicitante NO recibe las solicitudes que chocan', !('conflicts' in detail));
  check('otro usuario no ve la solicitud → 404', (await call('GET', `/sports/reservations/${anaReservation.id}`, beto.token)).status === 404);
  check('una solicitud que no existe → 404', (await call('GET', '/sports/reservations/999999999', carla.token)).status === 404);
  const managerDetail = (await call('GET', `/sports/reservations/${anaReservation.id}`, carla.token)).data.reservation;
  check(
    'detalle para un responsable: las otras pendientes que chocan (la de Beto)',
    managerDetail?.conflicts?.length === 1 && managerDetail.conflicts[0].id === betoReservation.id && managerDetail.conflicts[0].user.username === beto.username,
    JSON.stringify(managerDetail?.conflicts)
  );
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

  // =====================================================================================
  // Los responsables no mandan solicitud: su apartado queda aprobado al crearlo
  // =====================================================================================
  const D3 = openDayFrom(addDays(D2, 1));
  const betoPending = await reserve(beto, { ...slot, date: D3, start_time: '16:00', end_time: '18:00' });
  const managerRes = await reserve(carla, { ...slot, date: D3, start_time: '17:00', end_time: '19:00', purpose: 'Entrenamiento de la selección' });
  show('POST /sports/reservations (Administrativo)', managerRes);
  check(
    'un responsable aparta → 201 aprobado de una vez, revisado por él mismo',
    managerRes.status === 201 && managerRes.data.reservation.status === 'approved' && managerRes.data.reservation.reviewed_by?.id === carla.user.id,
    JSON.stringify(managerRes.data.reservation?.reviewed_by)
  );
  const betoAfter = (await call('GET', `/sports/reservations/${betoPending.data.reservation.id}`, beto.token)).data.reservation;
  check(
    'la pendiente que chocaba se rechaza sola ("Horario ocupado") y Beto recibe court_rejected',
    betoAfter.status === 'rejected' && betoAfter.rejection_reason === AUTO_REJECT_REASON &&
      Boolean(findNotification(await notificationsOf(beto), NOTIFICATION_TYPES.COURT_REJECTED, betoAfter.id))
  );
  check(
    'no se avisa court_request a los responsables',
    !findNotification(await notificationsOf(admin), NOTIFICATION_TYPES.COURT_REQUEST, managerRes.data.reservation.id)
  );
  const managerClash = await reserve(admin, { ...slot, date: D3, start_time: '18:00', end_time: '19:00' });
  check('un responsable tampoco aparta encima de un aprobado → 409', managerClash.status === 409, managerClash.data.message);
  const managerMany = [];
  for (const start of ['08', '09', '10', '11']) {
    managerMany.push(await reserve(carla, { ...slot, date: D3, start_time: `${start}:00`, end_time: `${Number(start) + 1}:00`.padStart(5, '0') }));
  }
  check('el límite de 3 pendientes no aplica a los responsables (4 apartados → 201)', managerMany.every((r) => r.status === 201));

  await gameReservations({ ana, beto, dani, carla, admin, court, D, D2 });
  await calendarReservations({ ana, beto, carla, court, D, before: before.data.reservation });

  // Borrar una cancha borra sus apartados y deja sus partidos sin cancha
  check('un Alumno no borra canchas → 403', (await call('DELETE', `/sports/courts/${court.id}`, ana.token)).status === 403);
  const deletedCourt = await call('DELETE', `/sports/courts/${court.id}`, carla.token);
  check('borrar la cancha → 204', deletedCourt.status === 204);
  check('su partido queda sin cancha', (await call('GET', `/sports/games/${game.id}`, ana.token)).data.game.court === null);
  check('sus apartados ya no existen (mis apartados vacío para esa cancha)', !(await call('GET', '/sports/reservations/mine', ana.token)).data.reservations.some((r) => r.id === anaReservation.id));
}

// =====================================================================================
// Parte 3: un partido con cancha y hora aparta la cancha solo (2 horas) y se mueve con el partido
// =====================================================================================
async function gameReservations({ dani, carla, admin, court, D, D2 }) {
  const scheduleOf = async (user, date) => (await call('GET', `/sports/courts/${court.id}/schedule?from=${date}&to=${date}`, user.token)).data;
  const gameSlot = (schedule, gameId) => schedule.approved.find((r) => r.game?.id === gameId);
  const base = { sport: 'futbol', home_team: 'Medicina', away_team: 'Contaduría', court_id: court.id };

  // Dani tenía una solicitud pendiente que va a chocar con el partido
  const daniPending = await reserve(dani, { court_id: court.id, date: D, start_time: '17:00', end_time: '18:00' });
  check('Dani solicita 17-18 (pendiente)', daniPending.status === 201, daniPending.data.message);

  const created = await call('POST', '/sports/games', carla.token, { ...base, title: 'Semifinal con cancha', date: D, time: '16:00' });
  show('POST /sports/games con cancha y hora', created);
  const gameId = created.data.game?.id;
  if (gameId) createdGames.push(gameId);
  const slot = gameSlot(await scheduleOf(dani, D), gameId);
  check(
    'crear un partido con cancha y hora aparta la cancha 2 horas (aprobado, ligado al partido)',
    created.status === 201 && slot?.start_time === '16:00' && slot.end_time === '18:00' && slot.purpose === 'Partido: Semifinal con cancha',
    JSON.stringify(slot)
  );
  const daniAfter = (await call('GET', '/sports/reservations/mine', dani.token)).data.reservations.find((r) => r.id === daniPending.data.reservation.id);
  check('la pendiente que chocaba se rechaza sola con "Horario ocupado"', daniAfter?.status === 'rejected' && daniAfter.rejection_reason === AUTO_REJECT_REASON);
  check('y Dani recibe court_rejected', Boolean(findNotification(await notificationsOf(dani), NOTIFICATION_TYPES.COURT_REJECTED, daniPending.data.reservation.id)));
  check(
    'el apartado del partido no sale en "Mis apartados" de quien creó el partido',
    !(await call('GET', '/sports/reservations/mine', carla.token)).data.reservations.some((r) => r.game?.id === gameId)
  );
  const gameReservation = (await call('GET', '/sports/reservations?status=approved&court_id=' + court.id + '&limit=50', carla.token)).data.reservations.find((r) => r.game?.id === gameId);
  check('los responsables lo ven en la lista de aprobados, con su partido', gameReservation?.game?.title === 'Semifinal con cancha' && gameReservation.can_cancel === false);
  const directCancel = await call('PATCH', `/sports/reservations/${gameReservation.id}/cancel`, carla.token, { reason: 'Quiero liberarla' });
  check('el apartado de un partido no se cancela directo → 400', directCancel.status === 400, directCancel.data.message);

  // Choques, horas inválidas y el cierre
  const gamesBefore = await SportsGame.count();
  const clash = await call('POST', '/sports/games', admin.token, { ...base, title: 'Choca', date: D, time: '17:00' });
  check('un partido que choca con un apartado aprobado → 409 y no se crea', clash.status === 409 && (await SportsGame.count()) === gamesBefore, clash.data.message);
  const halfHour = await call('POST', '/sports/games', admin.token, { ...base, title: 'Media hora', date: D, time: '18:30' });
  check('con cancha y una hora no exacta → 400', halfHour.status === 400, halfHour.data.message);
  const late = await call('POST', '/sports/games', admin.token, { ...base, title: 'Nocturno', date: D2, time: '20:00' });
  if (late.data.game) createdGames.push(late.data.game.id);
  const lateSlot = gameSlot(await scheduleOf(dani, D2), late.data.game?.id);
  check('a las 20:00 el apartado termina al cierre (20-21)', late.status === 201 && lateSlot?.end_time === '21:00', JSON.stringify(lateSlot));
  const noTime = await call('POST', '/sports/games', admin.token, { ...base, title: 'Sin hora', date: D2 });
  if (noTime.data.game) createdGames.push(noTime.data.game.id);
  check('con cancha pero sin hora → 400 (la hora es obligatoria)', noTime.status === 400, noTime.data.message);

  // Se mueve con el partido
  const moved = await call('PATCH', `/sports/games/${gameId}`, carla.token, { time: '13:00' });
  const afterMove = await scheduleOf(dani, D);
  check(
    'cambiar la hora del partido mueve su apartado (13-15) y libera la hora anterior',
    moved.status === 200 && gameSlot(afterMove, gameId)?.start_time === '13:00' && !afterMove.approved.some((r) => r.start_time === '16:00'),
    JSON.stringify(gameSlot(afterMove, gameId))
  );
  const freed = await reserve(dani, { court_id: court.id, date: D, start_time: '16:00', end_time: '17:00' });
  check('la hora que dejó libre ya se puede solicitar → 201', freed.status === 201, freed.data.message);

  const cancelled = await call('PATCH', `/sports/games/${gameId}`, carla.token, { status: 'cancelled' });
  check('cancelar el partido libera la cancha', cancelled.status === 200 && !gameSlot(await scheduleOf(dani, D), gameId));
  const reopened = await call('PATCH', `/sports/games/${gameId}`, carla.token, { status: 'scheduled' });
  check('reprogramarlo la vuelve a apartar', reopened.status === 200 && gameSlot(await scheduleOf(dani, D), gameId)?.start_time === '13:00');

  const removed = await call('DELETE', `/sports/games/${gameId}`, carla.token);
  check('borrar el partido → 204 y su apartado desaparece', removed.status === 204 && !(await scheduleOf(dani, D)).approved.some((r) => r.purpose === 'Partido: Semifinal con cancha'));
}

// =====================================================================================
// Parte 3: los apartados aprobados aparecen en el calendario personal (kind: 'reservation')
// =====================================================================================
async function calendarReservations({ ana, beto, carla, court, D, before }) {
  const calendarOf = async (user) => (await call('GET', `/calendar?from=${D}&to=${D}`, user.token)).data.items;
  const reservationItem = (items, id) => items.find((i) => i.kind === 'reservation' && i.id === id);

  check('una solicitud PENDIENTE no aparece en el calendario', !reservationItem(await calendarOf(ana), before.id));
  await call('PATCH', `/sports/reservations/${before.id}/approve`, carla.token);
  const item = reservationItem(await calendarOf(ana), before.id);
  show('GET /calendar (Ana, con su apartado aprobado)', { status: 200, data: item });
  check(
    'aprobada: aparece en el calendario de Ana con la cancha, la fecha y las horas',
    item?.title === court.name && item.date === D && item.time === '08:00' && item.end_time === '09:00' && item.can_edit === false,
    JSON.stringify(item)
  );
  const colors = (await call('GET', '/calendar/colors', ana.token)).data;
  check('usa el color reservado de los apartados (reservation_color)', item?.color === colors.reservation_color && Boolean(colors.names[colors.reservation_color]));
  check('no aparece en el calendario de otro usuario', !reservationItem(await calendarOf(beto), before.id));
  const upcoming = (await call('GET', '/calendar/upcoming?days=7', ana.token)).data.items;
  check('y sí en "Próximos 7 días"', Boolean(reservationItem(upcoming, before.id)));
}

run(main);
