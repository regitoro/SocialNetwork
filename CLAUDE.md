# CLAUDE.md — Red Social Institucional

Contexto permanente del proyecto. Léelo completo antes de hacer cualquier cambio.

## Qué es

Proyecto escolar: una red social **privada** que conecta a alumnos, docentes, personal administrativo y administradores en un entorno seguro, enfocado en la vida académica. Todo requiere iniciar sesión.

Módulos: Feed, Perfil, Amistades, Notificaciones y Chat en tiempo real, Equipos (grupos), Noticias, Calendario, Marketplace y Panel de administración.

## Stack

| Parte | Tecnología |
|---|---|
| Backend (`backend/`) | Node.js + JavaScript (CommonJS) + Express + Sequelize + PostgreSQL (`pg`) |
| Autenticación | JWT (`jsonwebtoken`) + `bcryptjs` |
| Imágenes | `multer` (memoryStorage) + `sharp` → WEBP, máximo 1600 px, sin EXIF |
| Correos | **Simulados** (`libs/mailer.js`: consola del servidor + tabla `simulated_emails`); no se envían correos reales |
| Tiempo real | Socket.IO (`libs/socket.js` en el backend, `socket.io-client` en el frontend; misma conexión y puerto que la API) |
| Frontend (`frontend/`) | React + Vite + React Router + Axios + Tailwind CSS (`@tailwindcss/vite`) |
| Iconos | `lucide-react` |
| Animaciones | `framer-motion` (solo los indicadores que se deslizan: menú, barra inferior y `SegmentedControl`) |
| Calendario | FullCalendar 6.1 (`@fullcalendar/react`, `core`, `daygrid`, `list`, `interaction`; todos en la misma versión) |
| Linter | oxlint (`npm run lint` en `frontend/`, configuración en `.oxlintrc.json`) |
| Despliegue | Servidor propio **regi-server** (Ubuntu + PM2 + PostgreSQL local + Tailscale Funnel): un solo proceso Node en el puerto 4000 que sirve la API, Socket.IO y el frontend compilado; imágenes en disco (`backend/uploads/`). Ver "Despliegue (regi-server)" y `DEPLOY-SERVER.md` |

Puertos en desarrollo: backend `3000` (API en `/api`), frontend `5173`. En producción, todo en el `4000`.

## Estructura del backend (respetarla; no crear carpetas nuevas)

```
backend/
├── src/
│   ├── controller/   # recibe req, valida la entrada, llama al service y responde. Sin consultas a la BD
│   ├── libs/         # código reutilizable: sequelize, jwt, middlewares, errores, roles, niveles, upload, storage, seed
│   ├── models/       # UN archivo por tabla + index.js con las asociaciones
│   ├── router/       # solo rutas y middlewares; index.js monta todo bajo /api
│   └── service/      # lógica de negocio y consultas Sequelize. No conoce req ni res
├── uploads/          # solo archivos subidos (no es código; está en .gitignore)
├── server.js
└── .env / .env.example
```

Flujo: `router` → `controller` → `service` → `models`.

### Reglas para no repetir código
- `router/`, `controller/` y `service/` se agrupan **por dominio, no por tabla**:

| Dominio | Tablas |
|---|---|
| auth | users, roles, profiles, recovers |
| users | users, profiles, friends |
| media | images, albums |
| posts | posts, levels, post_images, likes, comments |
| marketplace | marketplace_posts, marketplace_categories, marketplace_images, marketplace_comments, marketplace_likes |
| notices | notices |
| calendar | calendar_categories, school_events, user_calendar |
| sports | sports_games, courts, court_reservations |
| groups | user_groups, group_members, group_messages |
| chat | conversations, messages |
| notifications | notifications |
| reports | reports |
| admin | users, roles, simulated_emails (más conteos de otras tablas para estadísticas) |

- Errores: los services lanzan `HttpError(status, message)`, los controllers van envueltos en `asyncHandler` y un único `errorHandler` responde `{ message }` (también JSON mal formado → 400 y body de más de 100 KB → 413). Una ruta inexistente bajo `/api` → 404 `{ message: 'Ruta no encontrada' }` (`notFoundHandler`, al final de `router/index.js`).
- Los ids de la URL y del body se leen con `readPositiveInt` (`libs/validators.js`): de 1 a `MAX_INT` (2147483647, el máximo de un `integer` de PostgreSQL); uno más grande → 400.
- Dentro de una transacción, las consultas van **una tras otra** (no `Promise.all`): comparten la misma conexión y `pg` no permite consultas simultáneas en ella.
- Nunca escribir a mano nombres ni ids de roles o niveles: usar las constantes `ROLES` y `LEVELS` (en `libs/` y en `frontend/src/constants/`).
- Las reglas de permisos y visibilidad viven en **una sola función** cada una (`getAllowedLevels`, `buildVisibilityFilter`, `assertCanView`).
- Las respuestas se formatean con funciones únicas (`formatUser`, `formatPost`).
- Los conteos (likes, comentarios) se calculan en la misma consulta: **evitar consultas N+1**.
- Todo lo relacionado con dónde se guardan los archivos está **solo** en `libs/storage.js` (también en producción se guardan en el disco del servidor; si algún día se usa un servicio externo, solo cambia ese archivo).
- Las imágenes se crean y limpian con `media.service.js` (`createImages`, `deleteImagesIfUnused`).
- Antes de escribir código, revisar el estilo de módulos que ya usa el proyecto (CommonJS o ES Modules) y seguirlo.

## Estructura del frontend

```
frontend/src/
├── api/          # axios.js (baseURL + interceptor JWT + 401 → logout) y un archivo por dominio
├── components/   # layout/, posts/, users/, notifications/, chat/, notices/, admin/, ui/ (reutilizables: Modal, ConfirmDialog, DelayedSkeleton, ImageViewer, ImageCarousel, Avatar, Switch, Toast...)
├── constants/    # roles.js, levels.js, navigation.js, notifications.js, chat.js...
├── context/      # AuthContext, SocketContext, NotificationsContext, FriendRequestsContext, ChatContext
├── hooks/        # useFeed, useCursorList, useChatMessages, useInfiniteScroll, usePageTitle, useDebounce...
├── pages/
├── routes/       # ProtectedRoute (sesión + roles opcionales)
└── utils/        # timeAgo, chatDates, notificationText, etc.
```

- El menú se genera desde `constants/navigation.js` con `getNavItems(role)`.
- Las rutas protegidas se anidan en `ProtectedRoute` → `MainLayout` (`<Outlet />`).
- El frontend oculta botones según los permisos, pero **el backend es quien valida**.
- **Sistema de diseño (rediseño, fase 1):** documentado en `frontend/DESIGN.md` (tokens, acentos por sección con `data-accent` → `--accent` y las utilidades `accent-solid`/`accent-text`/`accent-soft`/`accent-line`/`accent-fill`, `glass`, `border-line`, radios, layout y componentes compartidos: `PageHeader`, `ui/SegmentedControl`, `ui/Card`, `ui/Badge`, `ui/Button`, `ui/EmptyState`). Léelo antes de rediseñar una página.
- **Tema oscuro (gris):** toda la paleta vive en el `@theme` de `src/index.css`. Las escalas `gray`, `red`, `amber`, `green`, `blue`, `sky`, `violet` y `fuchsia` están **invertidas** para fondo oscuro (gray 50-300 = fondos y bordes, 400-950 = textos; en los colores, 50-300 = tintes oscuros, 400-600 = el color vivo, 700-950 = el color claro para texto sobre su tinte), así que las clases de siempre (`text-gray-900`, `bg-red-50 text-red-700`...) siguen funcionando. Reglas al escribir componentes nuevos:
  - Tarjetas, menús, modales y campos: `bg-surface` (**no** `bg-white`); fondo de la página: `bg-page`.
  - Texto o iconos en el color principal: `text-link` (más claro); `bg-primary` / `border-primary` / `ring-primary` para botones y bordes.
  - `white` y `black` no cambian: `text-white` sobre botones de color y capas sobre fotos con `bg-black/70` (no `bg-gray-900/…`, que ahora es claro). `neutral` tampoco cambia: un color fijo oscuro sobre algo blanco (p. ej. `text-neutral-800` en la flecha blanca del carrusel).
  - Los colores que manda el backend (categorías, `GROUP_EVENT_COLOR`, `RESERVATION_COLOR`) no se tocaron; FullCalendar usa las variables `--fc-*` del mismo archivo.

## Base de datos

Convenciones: PK `id`, tablas en plural y snake_case, `underscored: true`, `timestamps: true` (`created_at`, `updated_at`), booleanos como `boolean`, FKs hijas con `ON DELETE CASCADE`. El esquema completo (31 tablas, más `moderation_action_images`) está en el archivo de dbdiagram.io del proyecto.

Sincronización del esquema:
- `server.js` usa `sequelize.sync()` normal, que crea las tablas nuevas pero **no modifica columnas** de las tablas que ya existen.
- **No usar `sync({ alter: true })`:** con estos modelos genera SQL inválido (columnas con `defaultValue` + `references`) y duplica las restricciones `UNIQUE` en cada arranque.
- Si un paso cambia columnas de una tabla existente, en desarrollo se corre `npm run db:reset` (borra y recrea las tablas y vuelve a sembrar; **borra los datos de prueba** y solo funciona con `NODE_ENV=development`). Hay que avisarme cuando sea necesario.
- **En producción también se usa `sync()` + seed** (decisión del despliegue en regi-server). `db:reset` nunca en el servidor. **TODO:** migraciones (ver la deuda técnica).

### Seeds (`npm run seed`, idempotente, en este orden)
1. **roles:** `Alumno` (id 1), `Docente`, `Administrativo`, `Administrador`. Los nombres son exactos, con mayúscula inicial.
2. **levels:** `Institucional`, `Amigos`, `Privado`.
3. Usuario `Administrador` inicial, con datos de `.env` (`ADMIN_EMAIL`, `ADMIN_FULL_NAME`, `ADMIN_PASSWORD`; su usuario sale del correo; sin `ADMIN_FULL_NAME` usa "Administrador del sistema" y avisa), ya aprobado (`is_approved = true`). Si `ADMIN_EMAIL` no es institucional (`isAllowedEmail`), el seed se detiene con un error.
   - **El proyecto debe tener al menos dos administradores activos:** un administrador no ve los reportes sobre sí mismo, así que si el único administrador es reportado, nadie puede revisar ese reporte. El futuro seed de datos de demostración debe crear **dos** administradores, y **todos** sus usuarios con correos `@uvaq.edu.mx`, nombres completos ficticios y correos coherentes con el nombre (`ana.martinez@uvaq.edu.mx` → `@ana.martinez`; `DEMO.md` debe listar esos correos). Se correrá con `npm run seed:demo`; solo **agrega** datos (nunca borra) y con `NODE_ENV=production` debe negarse salvo que reciba `--allow-production` (así lo documenta `DEPLOY-SERVER.md`, paso 7). **Todavía no existen** ni el seed de demostración ni `DEMO.md`.
4. Categorías del marketplace y del calendario, y las canchas de Deportes (`DEFAULT_COURTS`: Cancha de fútbol, Cancha de básquetbol y Cancha de voleibol).

## Reglas de negocio acordadas

### Roles
- Al registrarse, todos son `Alumno`; el usuario **no** elige su rol. La cuenta queda **pendiente** hasta que un `Administrador` la apruebe (ver "Cuentas").
- **Solo correos institucionales** (ver "Correos institucionales", en "Cuentas"): se suma a la aprobación del `Administrador`.
- El usuario escribe su **nombre completo**; el **nombre de usuario** se genera del correo (ver "Identidad: nombre completo y nombre de usuario").
- Solo un `Administrador` cambia roles o suspende cuentas (`users.is_active`).
- Hasta Noticias, `Docente` y `Alumno` tenían los mismos permisos. A partir de Grupos se distinguen: el `Docente` crea grupos de **Clase**. Los eventos de un grupo los crea **cualquier admin de ese grupo**, sea cual sea su rol (también un `Alumno`), y el `Administrador` de la plataforma (ver "Permisos por rol").

### Permisos por rol
Resumen de quién puede hacer qué. Las reglas detalladas siguen en la sección de cada módulo; si algo no coincide, manda la sección del módulo y hay que corregir esta tabla. ⏳ = decidido, pendiente de implementar.

| Acción | Alumno | Docente | Administrativo | Administrador |
|---|---|---|---|---|
| **Feed** | | | | |
| Publicar con nivel Amigos o Privado | ✅ | ✅ | ✅ | ✅ |
| Publicar con nivel Institucional ("Oficial") | ❌ | ❌ | ✅ | ✅ |
| Nivel por defecto | Amigos | Amigos | Institucional | Institucional |
| Editar un post (contenido y nivel) | Solo los suyos | Solo los suyos | Solo los suyos | Solo los suyos |
| Borrar un post | Solo los suyos | Solo los suyos | Solo los suyos | Cualquiera (aunque ya no lo vea) |
| Borrar un comentario | Los suyos y los de sus posts | Los suyos y los de sus posts | Los suyos y los de sus posts | Cualquiera (aunque ya no lo vea) |
| **Noticias** | | | | |
| Leer | ✅ | ✅ | ✅ | ✅ |
| Crear | ❌ | ❌ | ✅ | ✅ |
| Editar y borrar | ❌ | ❌ | Solo las suyas (mientras conserve el rol) | Cualquiera |
| **Chat privado** | | | | |
| Escribir a otro usuario | Según `canMessage` | Según `canMessage` | Según `canMessage` | Según `canMessage` |
| Borrar un mensaje ajeno | ❌ | ❌ | ❌ | ✅ (desde los reportes) |
| **Reportes y administración** | | | | |
| Reportar post, comentario, usuario, mensaje, mensaje de grupo o producto (no lo propio) | ✅ | ✅ | ✅ | ✅ |
| Revisar reportes y aplicar acciones | ❌ | ❌ | ❌ | ✅ (menos los reportes sobre sí mismo: los revisan los demás administradores) |
| Ver el contenido reportado aunque la visibilidad no lo deje (vista de moderación, solo lectura) | ❌ | ❌ | ❌ | ✅ Solo lo reportado (no sobre sí mismo) |
| Enviar una advertencia desde un reporte (motivo obligatorio, mensaje opcional) | ❌ | ❌ | ❌ | ✅ |
| Borrar contenido ajeno como moderador (con motivo obligatorio; el autor recibe un aviso) | ❌ | ❌ | ❌ | ✅ (posts, comentarios, productos, preguntas, noticias; mensajes solo desde un reporte) |
| Borrar la publicación de otro miembro en un grupo (con motivo; el autor recibe un aviso) | Si es admin del grupo | Si es admin del grupo | Si es admin del grupo | ✅ En cualquier grupo |
| Ver sus propios avisos de moderación (`/avisos-moderacion`) y confirmarlos ("Entendido") | ✅ | ✅ | ✅ | ✅ |
| Ver el historial de avisos y el número de advertencias de cualquier usuario | ❌ | ❌ | ❌ | ✅ |
| Panel `/admin`: estadísticas, cambiar roles, suspender o reactivar | ❌ | ❌ | ❌ | ✅ (no a sí mismo ni al último administrador activo) |
| Corregir el nombre completo de un usuario (el usuario y el correo no los cambia nadie) | ❌ | ❌ | ❌ | ✅ (no el propio) |
| Cambiar su propio nombre completo, usuario o correo | ❌ | ❌ | ❌ | ❌ |
| Aprobar o rechazar cuentas, crear usuarios, restablecer contraseñas (no la propia) y ver los correos simulados | ❌ | ❌ | ❌ | ✅ |
| **Grupos** | | | | |
| Crear grupo de **Trabajo** (`type = work`) | ✅ | ✅ | ✅ | ✅ |
| Crear grupo de **Clase** (`type = class`) | ❌ | ✅ | ❌ | ✅ |
| Elegir si el grupo es público o privado al crearlo | ✅ | ✅ | ✅ | ✅ |
| Ver grupos en la lista y la búsqueda (también privados: nombre, descripción, tipo y nº de miembros) | ✅ | ✅ | ✅ | ✅ |
| Unirse a un grupo **público** | ✅ Directo | ✅ Directo | ✅ Directo | ✅ Directo |
| Unirse a un grupo **privado** | Solicitud (`pending`) | Solicitud (`pending`) | Solicitud (`pending`) | ✅ Directo (ya gestiona sus miembros) |
| Ver publicaciones y eventos del grupo | Si es miembro activo | Si es miembro activo | Si es miembro activo | ✅ En cualquier grupo (como moderador) |
| Ver el chat del grupo | Si es miembro activo | Si es miembro activo | Si es miembro activo | Si es miembro activo (si no, solo los mensajes reportados) |
| Publicar en el grupo (`can_post`; Trabajo y Clase) | Si es admin del grupo | Si es admin del grupo | Si es admin del grupo | Si es admin del grupo (como moderador no publica) |
| Dar like y comentar en el grupo, usar su chat | Si es miembro activo | Si es miembro activo | Si es miembro activo | Si es miembro activo |
| Agregar miembros, aprobar o rechazar solicitudes, eliminar **miembros normales**, borrar publicaciones del grupo | Si es admin del grupo | Si es admin del grupo | Si es admin del grupo | ✅ En cualquier grupo |
| Borrar comentarios en posts de grupo | Los suyos y los de sus posts | Los suyos y los de sus posts | Los suyos y los de sus posts | Cualquiera (los admins del grupo no borran comentarios ajenos) |
| Nombrar o quitar admins del grupo | Solo el admin principal | Solo el admin principal | Solo el admin principal | ✅ En cualquier grupo |
| Eliminar a un admin (que no sea el principal) | Solo el admin principal | Solo el admin principal | Solo el admin principal | ✅ En cualquier grupo |
| Editar el grupo (nombre, descripción, público o privado; el tipo **no** cambia) | Solo el admin principal | Solo el admin principal | Solo el admin principal | ✅ En cualquier grupo |
| Borrar el grupo | Solo el admin principal | Solo el admin principal | Solo el admin principal | ✅ En cualquier grupo |
| Expulsar al admin principal | ❌ | ❌ | ❌ | ❌ |
| Salir del grupo | ✅ (menos el admin principal) | ✅ (menos el admin principal) | ✅ (menos el admin principal) | ✅ (menos el admin principal) |
| **Calendario** | | | | |
| Ver eventos escolares (globales) | ✅ | ✅ | ✅ | ✅ |
| Crear evento **escolar** (`group_id = null`) | ❌ | ❌ | ✅ | ✅ |
| Editar o borrar un evento escolar | ❌ | ❌ | Solo los suyos | Cualquiera |
| Agregar un evento escolar a su calendario (`user_calendar`) | ✅ | ✅ | ✅ | ✅ |
| Crear, editar o borrar eventos **de grupo** (`group_id` con valor; Trabajo o Clase) | Si es admin de ese grupo | Si es admin de ese grupo | Si es admin de ese grupo | ✅ En cualquier grupo |
| Ver eventos de grupo | Automático si es miembro activo | Automático si es miembro activo | Automático si es miembro activo | Automático si es miembro activo; en otros grupos, como moderador |
| Tareas personales | Solo las suyas | Solo las suyas | Solo las suyas | Solo las suyas |
| Crear, editar o borrar categorías | ❌ | ❌ | ✅ | ✅ |
| **Marketplace** | | | | |
| Ver productos (no los de vendedores suspendidos) | ✅ | ✅ | ✅ | ✅ |
| Publicar un producto | ✅ | ✅ | ✅ | ✅ |
| Editar un producto (y marcarlo como vendido o disponible) | Solo los suyos | Solo los suyos | Solo los suyos | Solo los suyos |
| Borrar un producto | Solo los suyos | Solo los suyos | Solo los suyos | Cualquiera (aunque el vendedor esté suspendido) |
| Contactar al vendedor (producto disponible, no propio) | ✅ | ✅ | ✅ | ✅ |
| Reportar un producto (no el propio) | ✅ | ✅ | ✅ | ✅ |
| **Deportes** | | | | |
| Ver partidos y resultados | ✅ | ✅ | ✅ | ✅ |
| Crear, editar, cargar resultado y borrar partidos (el resultado, solo si ya se jugó o es hoy) | ❌ | ❌ | ✅ | ✅ |
| Ver las canchas activas y su horario (apartados aprobados) | ✅ | ✅ | ✅ | ✅ |
| Crear, renombrar y activar o desactivar canchas | ❌ | ❌ | ✅ | ✅ |
| Solicitar un apartado (máximo 3 pendientes) | ✅ | ✅ | ✅ Aprobado de una vez, sin límite | ✅ Aprobado de una vez, sin límite |
| Ver sus solicitudes pendientes en el horario | Solo las suyas | Solo las suyas | Solo las suyas | Solo las suyas |
| Cancelar un apartado (pendiente o aprobado) | Los suyos, antes de que empiece | Los suyos, antes de que empiece | Los suyos; cualquiera antes de que termine (con motivo) | Los suyos; cualquiera antes de que termine (con motivo) |
| Ver, aprobar o rechazar (con motivo) las solicitudes | ❌ | ❌ | ✅ | ✅ |
| Ver el detalle de una solicitud | Solo las suyas | Solo las suyas | Todas (con las que chocan) | Todas (con las que chocan) |
| Apartar en domingo | ❌ | ❌ | ❌ | ❌ |

"Admin principal" = el creador del grupo (`user_groups.created_by`).

### Grupos / Equipos
- `user_groups` tiene una columna nueva `type` (enum `group_type`: `work`, `class`; por defecto `work`).
  - Grupo de **Trabajo**: lo puede crear cualquier rol.
  - Grupo de **Clase**: solo `Docente` y `Administrador`.
- Quien crea el grupo es su administrador (`group_members.role = 'admin'`).

**Columnas nuevas**
- `user_groups.is_private boolean [not null, default: false]`. Por defecto, los de Clase se crean privados y los de Trabajo públicos, pero el creador puede elegir.
- `group_members.status` (enum `member_status`: `pending`, `active`; por defecto `active`). Una fila `pending` es una solicitud de ingreso.

**Admins del grupo**
- **Admin principal** = quien creó el grupo (`user_groups.created_by`):
  - No puede quitarse el rol de admin, nadie puede expulsarlo y no puede salir del grupo (sí puede borrarlo).
  - Es el **único miembro** que puede nombrar o quitar admins, y el único que edita el grupo.
  - Puede expulsar a otro admin directamente, sin quitarle el rol primero (al borrar la membresía se pierde el rol).
- **Admins** (`group_members.role = 'admin'`, incluido el principal): son los **únicos que publican** en el grupo (`can_post`, en los dos tipos), agregan miembros, aprueban o rechazan solicitudes, eliminan a **miembros normales** (no a otros admins) y borran publicaciones del grupo. **No** editan el grupo.
- **Miembros normales:** ven el contenido, dan like, comentan y usan el chat, pero **no publican** (403 "Solo los administradores del grupo pueden publicar"). En lugar del composer ven el texto "Solo los administradores del grupo pueden publicar".
- **`Administrador` de la plataforma:** puede hacer todo lo anterior en cualquier grupo, incluido nombrar, quitar y expulsar admins, editar y borrar el grupo. Lo único que no puede es expulsar al admin principal.
- Cualquier admin del grupo (de cualquier rol, incluido un `Alumno`) crea, edita y borra los eventos de ese grupo. Un miembro normal no, aunque sea `Docente` o `Administrativo`.

**Editar el grupo** (solo el admin principal y el `Administrador` de la plataforma)
- Se pueden cambiar nombre, descripción y público/privado.
- El **tipo** (Trabajo o Clase) **no** se cambia después de crearlo, para no saltarse la restricción de quién crea grupos de Clase.
- Privado → público: las solicitudes pendientes se aprueban automáticamente.
- Público → privado: los miembros actuales se quedan.

**`Administrador` de la plataforma como moderador** (en grupos de los que no es miembro)
- **Ve** las publicaciones y los eventos de cualquier grupo, para poder moderar.
- **No ve el chat** (igual que en el chat privado; solo los mensajes que le reporten).
- **No puede publicar ni comentar.**
- En el frontend se muestra el aviso "Estás viendo este grupo como moderador".
- Para los demás roles se mantiene: solo los miembros activos ven el contenido.

**Ingreso: grupos públicos y privados**
- **Público:** cualquiera se une directamente (fila `active`).
- **Privado:** el usuario envía una solicitud (fila `pending`) y un admin la aprueba o la rechaza. Se notifica a los admins; si hace falta un tipo de notificación nuevo, se deja un `TODO`.
- En los dos tipos, los admins pueden agregar o eliminar personas directamente (se notifica con el tipo `group_invite`).
- **En ambos tipos, el contenido del grupo (publicaciones, chat y eventos) solo lo ven los miembros activos** (excepción: el `Administrador` de la plataforma como moderador, ver arriba). "Público" solo significa que el ingreso es libre.
- Los grupos privados sí aparecen en la búsqueda y en la lista de grupos (nombre, descripción, tipo y número de miembros) para poder solicitar el ingreso.

**Implementación**
- Permisos en **una sola función** `getGroupPermissions(user, group, membership)` (`groups.service.js`) → `{ is_member, is_admin, is_owner, is_platform_admin, can_view_content, can_view_chat, can_post, can_edit_group, can_delete_group, can_manage_members, can_manage_admins, can_create_events, can_leave }`, más `canRemoveMember(user, group, target, membership)` para expulsar o rechazar. `GET /groups/:id` devuelve `{ group, permissions }` y el frontend muestra todo según `permissions`. La versión SQL de "¿es miembro activo?" es `activeMemberSql` (`libs/groups.js`), para usarla dentro de otras consultas.
- Constantes en `libs/groups.js` y `frontend/src/constants/groups.js`: `GROUP_TYPES`, `GROUP_ROLES`, `MEMBER_STATUS`, `CLASS_CREATOR_ROLES`, `DEFAULT_PRIVACY`, límites (nombre 3 a 150, descripción hasta 1000), `GROUP_EVENTS`, `GROUP_REMOVED_REASONS` y `groupRoom(id)`.
- `user_groups.created_by` es `RESTRICT` (no se borra un usuario que creó grupos). `last_read_at` se pone en "ahora" al entrar (el historial anterior no cuenta como no leído).
- Endpoints (`/groups`, todos con `authenticate`): `GET /` (`?scope=mine|discover&q=&type=&cursor=`; `mine` por actividad reciente con `unread_count`, `discover` del más nuevo al más viejo), `POST /`, `GET /unread-count`, `GET|PATCH|DELETE /:id` (`PATCH` con `type` → 400), `POST|DELETE /:id/join`, `POST /:id/leave`, `GET /:id/members?status=active|pending` (sin paginación; los activos los ve quien ve el contenido, las solicitudes quien gestiona miembros), `POST /:id/members { user_id }`, `POST /:id/members/:userId/approve`, `PATCH /:id/members/:userId/role { role }`, `DELETE /:id/members/:userId`, `GET|POST /:id/posts`, `GET|POST /:id/messages`, `PATCH /:id/read`. Sin acceso al contenido o al chat → 404; dar like o comentar sin ser miembro → 403; publicar sin ser admin del grupo → 403.
- Notificaciones (`reference_id` = id del grupo, `preview` = nombre del grupo): `group_join_request` (a los admins, con `notifyMany`; se borra de todos al aprobar, rechazar o cancelar con `removeNotificationsByActor`), `group_join_accepted` (al aprobar o al pasar a público) y `group_invite` (agregado directo).
- Publicaciones: reutilizan `posts.service` (`getPosts` y `createPost` con `groupId`, que exige `can_post`; el nivel se ignora y se guarda `Amigos`; `formatPost` agrega `group: { id, name }` e `is_official: false`; en todos los posts, `can_interact`: `false` si quien lo ve no puede dar like ni comentar, calculado en la misma consulta). `buildVisibilityFilter`, `canView`, `getViewablePost`, `getViewableComment`, `getPost`, `toggleLike`, `getComments` y `addComment` reciben el **usuario completo** (por su rol). Borrar un grupo borra sus posts, mensajes y miembros en cascada, sus avisos y luego las imágenes con `deleteImagesIfUnused`.
- Chat del grupo: comparte con el privado `readMessageContent`, `readClientId` y `formatChatMessage` (`libs/chat.js`). Eventos: `group:message:new` `{ message, group_id, client_id }` a la sala `group:<id>`, `group:message:deleted` `{ group_id, message_id }`, `group:unread-count` `{ unread_count }` (grupos con mensajes sin leer; un solo `SQL` para todos los miembros con `countUnreadGroups`) y `group:removed` `{ group_id, group_name, reason }` (`removed`, `left` o `deleted`). Los mensajes no crean notificaciones. Al conectarse, cada socket entra a las salas de sus grupos (`libs/socket.js`, una consulta); al entrar o salir se usan `addUserToRoom` / `removeUserFromRoom`.

### Calendario
Tablas (sintaxis dbdiagram.io), tal como están en los modelos:
```
Table calendar_categories {
  id int [pk, increment]
  name varchar(100) [unique, not null]
  color varchar(7) [not null, default: '#2563EB']   // uno de CATEGORY_COLORS
  created_by int [not null]
  created_at timestamp
  updated_at timestamp
}

Table school_events {
  id int [pk, increment]
  title varchar(200) [not null]
  description text [null]
  event_date date [not null]
  end_date date [null]          // para eventos de varios días; si existe, >= event_date
  event_time time [null]        // null = todo el día
  location varchar(200) [null]
  category_id int [null]
  group_id int [null]           // null = evento escolar global; con valor = evento del grupo
  created_by int [not null]
  created_at timestamp
  updated_at timestamp
  indexes { event_date  group_id }
}

// Regla (validar en el service): si event_id es null es una tarea personal y title y event_date son obligatorios
Table user_calendar {
  id int [pk, increment]
  user_id int [not null]
  event_id int [null]           // con valor = evento escolar agregado; null = tarea personal
  title varchar(200) [null]
  event_date date [null]
  color varchar(7) [null]       // solo tareas: uno de TASK_COLORS (por defecto DEFAULT_TASK_COLOR); null en los eventos agregados
  is_completed boolean [not null, default: false]
  created_at timestamp
  updated_at timestamp
  indexes {
    (user_id, event_id) [unique]   // PostgreSQL permite varios null, así que las tareas no chocan
    (user_id, event_date)
  }
}

Ref: calendar_categories.created_by > users.id [delete: restrict]
Ref: school_events.category_id > calendar_categories.id [delete: set null]
Ref: school_events.group_id > user_groups.id [delete: cascade]
Ref: school_events.created_by > users.id [delete: restrict]
Ref: user_calendar.user_id > users.id [delete: cascade]
Ref: user_calendar.event_id > school_events.id [delete: cascade]
```

**Fechas (regla obligatoria):** `event_date` y `end_date` son `DATEONLY` y se manejan **como texto `YYYY-MM-DD`** en todo el backend y el frontend; **nunca** se convierten con `new Date()` (un evento del 25 aparecería el 24 por la zona horaria). `event_time` se devuelve como `HH:MM` (null = todo el día). "Hoy" se calcula con `America/Mexico_City` en una sola función: `today()` de `libs/calendar.js` (y su equivalente en `frontend/src/utils/`). `libs/calendar.js` también tiene `isValidDate`, `addDays` y `daysBetween` (cuentas en UTC que devuelven texto).

**Reglas**
- `school_events` tiene una columna nueva `group_id` (nullable, FK a `user_groups.id` con `ON DELETE CASCADE`).
- `group_id = null` → evento **global**: solo lo crean `Administrativo` y `Administrador`; cada usuario decide si lo agrega a su calendario (fila en `user_calendar`).
- `group_id` con valor → evento **de grupo**, en **cualquier tipo de grupo** (Trabajo o Clase). La restricción está en el rol de la persona, no en el tipo de grupo:
  - Lo crean **los admins del grupo, sin importar su rol** en la plataforma (`Alumno`, `Docente`, `Administrativo` o `Administrador`), y el `Administrador` de la plataforma en cualquier grupo (`can_create_events = is_admin || is_platform_admin`).
  - Un miembro normal no crea eventos, aunque sea `Docente` o `Administrativo`; si un admin principal lo nombra admin del grupo, ya puede.
  - Aparece **automáticamente** en el calendario de todos los miembros activos del grupo, sin fila en `user_calendar`.
  - Lo crean, editan y borran quienes tengan `can_create_events` en ese grupo (de `getGroupPermissions`, sin duplicar la regla). Lo ven quienes tengan `can_view_content` (miembros activos y el `Administrador` como moderador).
  - Al **crearlo** se avisa a los miembros activos (menos al creador) con `notifyMany`, tipo `event`, `reference_id` = id del evento y `preview` = `{ title, group, date }` (objeto). Borrar el evento (o el grupo) borra sus notificaciones. Los eventos escolares **no** notifican.
- Eventos escolares: los crean `Administrativo` y `Administrador`; los editan o borran su creador o un `Administrador`. Solo se pueden **agregar** a mi calendario eventos escolares (los de grupo → 400; dos veces → 409).
- Tareas personales (`user_calendar` con `event_id = null`): solo las ve y modifica su dueño (las de otro → 404).
- Categorías: las administran `Administrativo` y `Administrador` (`CATEGORY_MANAGER_ROLES`); color de `CATEGORY_COLORS` (se compara y se guarda en mayúsculas; otro → 400); nombre repetido → 409. Borrar una categoría deja sus eventos sin categoría.

**Colores (tres paletas que no comparten ningún color)**
- En `libs/calendar.js`: `CATEGORY_COLORS` (10, para las categorías escolares; `DEFAULT_CATEGORY_COLOR` es el primero y también el de un evento escolar sin categoría), `TASK_COLORS` (4, para las tareas; `DEFAULT_TASK_COLOR` es el primero), `GROUP_EVENT_COLOR` (reservado para los eventos de grupo) y `RESERVATION_COLOR` (reservado para los apartados de canchas, azul marino), más `COLOR_NAMES` (nombre en español de cada color, para la interfaz). `test-calendar.js` comprueba que no se repiten entre sí.
- `calendar_categories.color` solo acepta `CATEGORY_COLORS` y `user_calendar.color` (solo tareas) solo `TASK_COLORS` → si no, 400 (`readPaletteColor` en el controller). Una tarea sin color usa `DEFAULT_TASK_COLOR`; en los eventos agregados la columna se ignora (`null`).
- El frontend **no** tiene las paletas escritas: las pide a `GET /calendar/colors` con el hook `useCalendarColors` (una sola petición compartida, como `useLevels`). Los selectores (`calendar/ColorPicker`, círculos sin selector libre) muestran solo la paleta que corresponde.
- Estilo en `CalendarView`: los **eventos** (escolares y de grupo) son bloques de color sólido; las **tareas**, borde del color, fondo claro (el color al 12 %) y una casilla ☐ / ☑ (completada). La leyenda de "Mi calendario" lo explica.
- Las reglas viven en `canManageEvent`, `assertCanManageEvent` y `assertCanViewEvent` (`calendar.service.js`). En las listas, `can_edit` se calcula con las membresías del usuario cargadas en una consulta y `getGroupPermissions` (sin consultas por evento).
- Constantes en `libs/calendar.js`: `EVENT_KINDS` (`school`, `group`, `task`, `reservation`), las paletas de colores (ver arriba), `DEFAULT_CATEGORIES` (las siembra el seed con el administrador del seed como `created_by` y colores de `CATEGORY_COLORS`: Académico, Exámenes, Cultural, Deportivo, Administrativo y Otro; si ya existen con un color fuera de la paleta, se lo corrige), `SCHOOL_EVENT_CREATOR_ROLES`, `CATEGORY_MANAGER_ROLES`, límites (título 3 a 200, lugar 200, descripción 5000, nombre de categoría 100) y `MAX_RANGE_DAYS` (93).
- Endpoints (`/calendar`, todos con `authenticate`):
  - `GET /?from=&to=` (rango obligatorio, máximo 93 días): calendario personal = eventos escolares agregados + eventos de mis grupos activos + mis tareas + mis apartados de canchas **aprobados** (`kind: 'reservation'`, no los automáticos de los partidos). Cada elemento: `{ id, kind, title, date, end_date, time, location, color, is_completed, group, category, can_edit }` (`color`: el de la categoría, `GROUP_EVENT_COLOR`, el de la tarea o `RESERVATION_COLOR`) (los ids se repiten entre tipos: la llave es `kind` + `id`). Los apartados traen además `end_time` y `description` (el propósito), `title` = `location` = la cancha y `can_edit: false`. Un evento de varios días aparece si cualquier parte cae en el rango. Cuatro consultas en total.
  - `GET /upcoming?days=7` (máximo 31): desde hoy, sin tareas completadas, ordenado.
  - `GET /events?from=&to=&category_id=&group_id=`: sin `group_id`, todos los eventos escolares con `added` (fuente del calendario institucional); con `group_id`, los del grupo (404 si no puede verlos). Sin `from` ni `to`: desde hoy y los siguientes 93 días.
  - `GET|PATCH|DELETE /events/:id` (detalle con `description` y `creator`; `PATCH` con `group_id` → 400), `POST /events`, `POST|DELETE /events/:id/add`.
  - `POST /tasks` (`title`, `event_date`, `color?`), `PATCH /tasks/:id` (`title`, `event_date`, `color`, `is_completed`), `DELETE /tasks/:id`.
  - `GET|POST /categories`, `PATCH|DELETE /categories/:id`.
  - `GET /colors` → `{ category_colors, default_category_color, task_colors, default_task_color, group_event_color, reservation_color, names }`.

**Calendario institucional** (pestaña de `/calendario?tab=institucional`, reemplaza a la antigua lista "Eventos escolares")
- `calendar/InstitutionalCalendar`: el mismo `CalendarView` que "Mi calendario" con **todos** los eventos escolares (`GET /calendar/events?from=&to=` según el rango visible, con filtro por categoría), visible para todos.
- Todos: al tocar un evento se abre `EventDetailModal` con "Agregar a mi calendario" / "Quitar de mi calendario". Los eventos con `added = true` llevan un ✓. Al agregar o quitar solo se actualiza ese evento (`onUpdated` del modal → `updateItem` del `ref` de `CalendarView`), sin recargar.
- `Administrador` y `Administrativo`: al tocar un día se abre `EventFormModal` con esa fecha para crear un evento institucional; en el detalle editan o borran según `can_edit`.
- `CalendarView` recibe la función de carga (`fetchItems`) y las acciones (`onItemClick`, `onDateClick`) como props; no se duplica el componente.
- **Descargar / Imprimir** (para todos): botón en la pestaña que abre `/calendario/institucional/imprimir?mes=YYYY-MM` (`INSTITUTIONAL_PRINT_PATH`, `institutionalPrintPath`) con el mes visible (`CalendarView` avisa el mes con `onMonthChange`, desde `datesSet`). La página `InstitutionalCalendarPrint` va **fuera de `MainLayout`** (dentro de `ProtectedRoute`) y es una hoja carta horizontal: barra solo de pantalla (`print:hidden`: mes anterior/siguiente, "Imprimir o guardar como PDF" con `window.print()`, "Volver" a `institutionalCalendarPath(mes)` y la nota de "Guardar como PDF"); hoja 1 con encabezado (`APP_NAME`, "Calendario institucional", "Diciembre 2026"), `calendar/PrintMonthGrid` (cuadrícula propia de lunes a domingo, sin FullCalendar: barra de color, etiqueta corta, hora y título recortado; los de varios días en cada día con "(continúa)"; máximo 3 por día y "+N más (ver lista)"; días de otros meses vacíos y atenuados), leyenda con **todas** las categorías (más "Sin categoría" si algún evento no tiene) y pie "Generado el … desde …"; después, `calendar/PrintEventList` (lista agrupada por día, desde una hoja nueva). Mes vacío → "No hay eventos institucionales este mes" y una sola hoja. `document.title` = "Calendario institucional - Mayo 2027" (nombre del PDF).
  - Reutiliza `GET /calendar/events?from=&to=` y `GET /calendar/categories`. Como la lista no trae `description`, la página pide `GET /calendar/events/:id` de cada evento del mes (6 a la vez) solo para la lista; mientras, el botón dice "Preparando...".
  - Funciones puras en `utils/calendarPrint.js` (`buildCategoryCodes`: etiqueta corta y única por categoría, p. ej. EXA para Exámenes, estable por id; `monthWeeks`, `eventsOn`, `groupEventsByDay`, `compareEvents`) y meses como texto `YYYY-MM` en `utils/calendarDates.js` (`isValidMonth`, `monthOf`, `monthRange`, `addMonths`, `formatMonthLabel`). `CALENDAR_TABS` y las rutas en `constants/calendar.js`.
  - Estilos en `index.css`: `@page { size: letter landscape; margin: 1cm }`, `.print-sheet` (papel blanco en pantalla, `print-color-adjust: exact`), `.print-page` (alto fijo de 19.3 cm: la cuadrícula siempre cabe en una hoja), `.print-list` (`break-before: page`) y `.print-day` (`break-inside: avoid`). Colores fijos (`white`, `black`, `neutral`).
- Por eso Grupos va **antes** que Calendario: los eventos de grupo dependen de los grupos.

### Marketplace
Tablas (sintaxis dbdiagram.io), tal como están en los modelos:
```
Table marketplace_categories {
  id int [pk, increment]
  name varchar(100) [unique, not null]
  created_at timestamp
  updated_at timestamp
}

Table marketplace_posts {
  id int [pk, increment]
  user_id int [not null]
  category_id int [not null]
  title varchar(200) [not null]
  description text [null]
  price decimal(10,2) [not null, default: 0]   // 0 = gratis
  is_available boolean [not null, default: true]   // false = vendido o no disponible
  created_at timestamp
  updated_at timestamp
  indexes { category_id  is_available  created_at }
}

Table marketplace_images {
  id int [pk, increment]
  marketplace_post_id int [not null]
  image_id int [not null]
  created_at timestamp
  updated_at timestamp
  indexes { (marketplace_post_id, image_id) [unique] }
}

// Cambio en una tabla existente:
Table conversations {
  ...
  marketplace_post_id int [null]   // la conversación se inició desde este producto (null si se borró)
  from_marketplace boolean [not null, default: false]   // se inició para contactar a un vendedor; nunca vuelve a false
}

Ref: marketplace_posts.user_id > users.id [delete: cascade]
Ref: marketplace_posts.category_id > marketplace_categories.id [delete: restrict]
Ref: marketplace_images.marketplace_post_id > marketplace_posts.id [delete: cascade]
Ref: marketplace_images.image_id > images.id [delete: cascade]
Ref: conversations.marketplace_post_id > marketplace_posts.id [delete: set null]
```
- `from_marketplace` no estaba en el esquema original: se agregó porque `marketplace_post_id` queda en `null` al borrar el producto y la conversación debe seguir funcionando.

**Reglas**
- **Publicar:** cualquier rol. Título con `trim` de 3 a 200, descripción opcional (máximo 2000, conserva los saltos de línea), precio de 0 a 999,999.99 con máximo 2 decimales (0 = gratis), categoría existente y **de 1 a 4 imágenes** (`uploadImages` + `media.createImages` en una transacción, igual que los posts).
- **Editar** (título, descripción, precio, categoría y disponibilidad): solo el vendedor. Las imágenes no se editan.
- **Borrar:** el vendedor o un `Administrador` (este, aunque el vendedor esté suspendido). Después, `deleteImagesIfUnused` (que ya revisa `marketplace_images`).
- **Ver:** todos los usuarios con sesión. Los productos de usuarios suspendidos no los ve nadie (404 en el detalle).
- Permisos en **una sola función** `assertCanManageProduct(user, product, action)` (`PRODUCT_ACTIONS`: `edit`, `delete`) en `marketplace.service.js`.
- **Contactar al vendedor** (`contactSeller`): el producto debe verse y estar disponible (vendido → 400) y no puede ser tuyo (400). Reutiliza `chatService.getOrCreateConversation(userId, sellerId, { marketplacePostId })`: si ya hay una conversación entre los dos se reutiliza (se marca `from_marketplace` y se le asigna `marketplace_post_id` si no tenía uno); si no, se crea con los dos campos.
- `canMessage` / `canMessageSql` (`libs/chat.js`) reciben `viaMarketplace` (booleano o condición SQL): además de amigos y cuentas públicas, se permite si la conversación tiene `from_marketplace` (aunque el producto ya se haya vendido o borrado). Nunca a uno mismo ni a un suspendido.
- Precio: Sequelize devuelve los `decimal` como texto; se convierte con `toPrice` (`libs/marketplace.js`). `formatPriceText` lo escribe en pesos ("Gratis" si es 0) para el snapshot de los reportes.

**Implementación**
- Constantes en `libs/marketplace.js` (y `frontend/src/constants/marketplace.js`): límites, `MIN_IMAGES` / `MAX_IMAGES`, `MAX_PRICE`, `DEFAULT_PAGE_SIZE` (12) / `MAX_PAGE_SIZE` (48), `PRODUCT_SORTS` (`recent`, `price_asc`, `price_desc`) y `DEFAULT_MARKETPLACE_CATEGORIES` (las siembra el seed: Libros y apuntes, Electrónica, Útiles escolares, Ropa y accesorios, Comida, Servicios y asesorías, y Otros).
- `formatProduct(p, images)` → `{ id, title, description, price, is_free, is_available, category: { id, name }, images: [{ id, url }], seller: { id, username, role, avatar_url }, is_edited, created_at }`. Las imágenes de toda la página se cargan con una sola consulta (`loadImagesByProduct`).
- Endpoints (`/marketplace`, todos con `authenticate`): `GET /categories`, `GET /?q=&category_id=&min_price=&max_price=&sort=&include_sold=false&seller=me&page=&limit=` (por página → `{ products, total, page, total_pages }`; por defecto solo los disponibles; `seller=me` = los tuyos, incluidos los vendidos; `q` con `ILIKE` en título y descripción), `GET /:id`, `POST /` (multipart, campo `images`, 201), `PATCH /:id` (solo lo que cambió), `DELETE /:id` (204) y `POST /:id/contact` → `{ conversation_id }`.
- Chat: la bandeja y la conversación incluyen `marketplace_post: { id, title, price, image_url, is_available } | null` (subconsulta en la misma consulta).
- Reportes: `marketplace_post` ya se puede reportar (`getReportTarget`: snapshot con título, precio, descripción e imágenes; `target_link` → `/marketplace/:id`; `delete_content` reutiliza `deleteProduct`). `marketplace_comment`: ver "Me interesa y preguntas".
- La descripción se guarda con saltos de línea `\n` (en multipart el navegador los manda como `\r\n`; el controller los normaliza).

**"Me interesa" y preguntas al vendedor** (likes y comentarios del Marketplace)
```
Table marketplace_likes {
  id int [pk, increment]
  user_id int [not null]
  marketplace_post_id int [not null]
  created_at timestamp
  updated_at timestamp
  indexes { (user_id, marketplace_post_id) [unique] }
}

Table marketplace_comments {
  id int [pk, increment]
  user_id int [not null]
  marketplace_post_id int [not null]
  content varchar(500) [not null]
  created_at timestamp
  updated_at timestamp
  indexes { marketplace_post_id }
}

Ref: marketplace_likes.user_id > users.id [delete: cascade]
Ref: marketplace_likes.marketplace_post_id > marketplace_posts.id [delete: cascade]
Ref: marketplace_comments.user_id > users.id [delete: cascade]
Ref: marketplace_comments.marketplace_post_id > marketplace_posts.id [delete: cascade]
```
- **Like = "Me interesa" / guardar:** lo da cualquiera que vea el producto, menos el vendedor (400); también en uno vendido. Los guardados se listan con `GET /marketplace?liked=me` (incluidos los vendidos).
- **Comentarios = preguntas públicas al vendedor:** las hace cualquiera que vea el producto, **solo si está disponible** (vendido → 400 "Este producto ya no está disponible"); las anteriores se siguen viendo. Texto con `trim`, de 1 a 500 (`MAX_COMMENT`). Las borran su autor, el vendedor o un `Administrador` (este, cualquiera, aunque ya no la vea).
- Los likes y comentarios de usuarios suspendidos no se ven ni se cuentan.
- `formatProduct` agrega `likes_count`, `comments_count` y `liked_by_me`, calculados en la misma consulta del listado y del detalle.
- Endpoints: `POST /marketplace/:id/like` → `{ liked, likes_count }`; `GET /marketplace/:id/comments` (cursor, del más antiguo al más nuevo); `POST /marketplace/:id/comments` → 201 `{ comment, comments_count }`; `DELETE /marketplace/comments/:commentId` → `{ comments_count }`. `comment` = `{ id, marketplace_post_id, parent_id, content, mentions, author: { id, username, role, avatar_url }, created_at }` (más `replies_count` y `replies` en las raíz). Respuestas y menciones: ver su sección.
- Notificaciones al vendedor (`notify` / `removeNotification`, `reference_id` = id del producto, `preview` = título; `MARKETPLACE_NOTIFICATION_TYPES` en `libs/notificationTypes.js`): `marketplace_like` (quitar el like borra el aviso: no se acumulan) y `marketplace_comment`. Borrar el producto borra sus avisos.
- Reportes: `marketplace_comment` (`getCommentReportTarget`: snapshot = el texto; `target_link` → `/marketplace/:id` de su producto; `delete_content` reutiliza `deleteComment`). Con esto ya se pueden reportar todos los tipos.

**Lógica compartida con los posts (`libs/engagement.js`)**
- `createEngagement(config)` recibe los modelos del like y del comentario, la llave foránea, los nombres de las tablas, el alias de la tabla principal, los tipos de notificación y las funciones de permisos (`getTarget`, `ownerIdOf`, `assertCanLike`, `assertCanComment`, `findCommentToDelete`, `commentOwnerIdOf`, `pageSize`), y devuelve `countAttributes`, `countLikes`, `countComments`, `toggleLike`, `getComments`, `getReplies`, `addComment` y `deleteComment`. También vive aquí la lógica de respuestas y menciones (ver "Respuestas a comentarios y menciones").
- `posts.service` y `marketplace.service` la configuran una vez cada uno con sus reglas (en los posts: `getViewablePost` y `assertCanInteract`; en el Marketplace: el vendedor no se da like y solo se pregunta si está disponible). No hay código de likes ni comentarios copiado.
- Cambio de comportamiento al unificar: el `likes_count` de los **posts** ya tampoco cuenta los likes de cuentas suspendidas (antes solo `comments_count` los excluía).
- Frontend:
  - `marketplace/InterestButton`: corazón "Me interesa" optimista (como el like de los posts; ignora respuestas viejas y revierte si falla), en la esquina de la imagen de `ProductCard` (`variant="overlay"`, fuera del enlace) y en `ProductDetail` (`variant="full"`, con "A N personas les interesa"). Nunca en tus propios productos. La cuadrícula actualiza solo esa tarjeta (`onProductChange` → `updateData`).
  - Pestaña **"Guardados"** en `/marketplace` (`?tab=guardados`, `liked=me`). Si le quitas el corazón a uno, se queda en la página hasta recargarla (así se puede deshacer).
  - `posts/CommentSection` es genérico: recibe `targetId`, `api` (`{ list, add, replies, remove }`: `postCommentsApi` en `api/posts.js`, `productCommentsApi` en `api/marketplace.js`), `canDelete(comment)`, `reportType`, `closedMessage`, `authorBadge(comment)`, `placeholder`, `emptyText` y `maxLength`. Lo usan `PostCard` y "Preguntas al vendedor" en `ProductDetail` (insignia "Vendedor"; si está vendido: "Este producto ya no acepta preguntas"; "Reportar" en las ajenas con `REPORT_TARGETS.MARKETPLACE_COMMENT`). `canDeleteProductComment` en `utils/permissions.js`.
  - `notificationText.js`: `marketplace_like` ("A {actor} le interesa tu producto {título}") y `marketplace_comment` ("{actor} preguntó sobre tu producto {título}") → `/marketplace/:id`.

**Frontend**
- `/marketplace` (`pages/Marketplace.jsx`): pestañas "Explorar" y "Mis publicaciones" (`?tab=mias`). Los filtros y la página viven en la URL (`q`, `categoria`, `min`, `max`, `orden`, `vendidos=1`, `pagina`) con `useUrlFilters`: cambiar un filtro usa `replace` y regresa a la página 1; cambiar de página agrega una entrada al historial. Búsqueda y rango de precio con `useDebounce`. En celular, los filtros van en un panel que se abre con el botón "Filtros".
- `marketplace/ProductGrid` (cuadrícula de 2 columnas en celular, 3 en tablet y 4 en escritorio, con skeletons, vacío "No hay productos con estos filtros", error y `Pagination`; la usan las dos pestañas con `usePageQuery`), `marketplace/ProductCard` (imagen cuadrada con `loading="lazy"`, etiqueta "Vendido", precio, título en 2 líneas, categoría y tiempo relativo; `actions` opcional), `marketplace/ProductFilters` y `marketplace/ProductFormModal` (crear con `ImagePicker` de 1 a 4 imágenes; editar sin cambiar las imágenes y con el interruptor "Disponible"; "Gratis" pone el precio en 0). Al publicar se abre el detalle.
- `/marketplace/:id` (`pages/ProductDetail.jsx`): galería con `ui/ImageCarousel` (proporción fija 4:3, `fit="contain"`, etiqueta "Vendido" encima) y miniaturas que llaman a `goTo`, precio, estado, categoría, descripción con saltos de línea, tarjeta del vendedor, "Contactar al vendedor" (deshabilitado si está vendido; lleva a `/chat/:id` con `state.draft` = "Hola, me interesa tu producto: {título}", sin enviarlo), acciones del vendedor (vendido o disponible, editar, eliminar) y Eliminar para el `Administrador`, "Reportar" en el menú "⋯" y 404 "Este producto no existe o fue eliminado". "Volver" regresa con el historial (y así conserva los filtros).
- Chat: `ChatWindow` muestra `chat/ProductBar` (miniatura, título, precio y "Vendido") si la conversación tiene `marketplace_post`, y pasa el borrador a `MessageInput` (`initialValue`; se quita del historial para que no se repita). `ConversationList` marca con un icono de etiqueta las conversaciones de un producto.
- Reutilizables nuevos: `utils/formatPrice.js` (`Intl.NumberFormat('es-MX', MXN)`, 0 → "Gratis"), `hooks/useMarketplaceCategories` (una sola petición compartida), `canEditProduct` / `canDeleteProduct` (`utils/permissions.js`), `constants/marketplace.js` (`productPath`, `contactDraft`, `SORT_OPTIONS`...). `MainLayout` da más ancho a `/marketplace`. `REPORT_TARGETS.MARKETPLACE_POST` en `constants/reports.js` y `ReportDialog` ("Reportar producto").

### Respuestas a comentarios y menciones (posts y Marketplace)
```
Table comments {
  ...
  parent_id int [null]   // comentario RAÍZ al que responde; null = comentario principal
}
Table marketplace_comments {
  ...
  parent_id int [null]
}
Ref: comments.parent_id > comments.id [delete: cascade]
Ref: marketplace_comments.parent_id > marketplace_comments.id [delete: cascade]
```
- **Un solo nivel de respuestas**, como Instagram: responder a una respuesta la deja en el mismo hilo (`parent_id` = la raíz). El `POST .../comments` recibe `parent_id` = el comentario al que respondes (raíz o respuesta) y debe ser del mismo post o producto (si no, 400). El backend **no** agrega el `@usuario`: lo escribe el frontend en la caja.
- `comments_count` cuenta comentarios y respuestas (sin las de autores suspendidos ni las de un hilo cuyo raíz es de un suspendido). Borrar un raíz borra sus respuestas (cascade).
- **Menciones:** `extractMentions(text)` (`libs/engagement.js`, la única regla; el frontend usa la misma en `constants/mentions.js`): un `@` que no va pegado a una letra o número, seguido de letras, números, `_`, `.` o `-` (sin los `.`/`-` del final). Los usernames con espacios u otros símbolos no se pueden mencionar.
- **Avisos al comentar** (`commentRecipients`): máximo **uno** por persona y nunca a uno mismo; solo a usuarios activos que **pueden ver** el contenido (se reutiliza `getTarget`: `getViewablePost` / `getViewableProduct`).
  - Autor del comentario al que respondes → `comment_reply` / `marketplace_comment_reply` (le gana a la mención).
  - Los demás `@usuario` (máximo `MAX_MENTIONS` = 10) → `mention` / `marketplace_mention`.
  - Dueño del post o producto → `comment` / `marketplace_comment`, salvo que ya reciba otro aviso por ese comentario.
- Se usan **4 tipos** (y no 2) porque `reference_id` no dice a qué tabla apunta: `comment_reply` y `mention` → id del post (en `POST_NOTIFICATION_TYPES`, que se borran con el post o el grupo); `marketplace_comment_reply` y `marketplace_mention` → id del producto (en `MARKETPLACE_NOTIFICATION_TYPES`; `preview` = título).
- `GET .../comments` devuelve **solo los raíz**, cada uno con `replies_count` y sus `PREVIEW_REPLIES` (2) primeras respuestas, con consultas fijas por página (raíces, `ROW_NUMBER()` para las primeras respuestas, esas respuestas y las menciones). `GET /posts/comments/:commentId/replies?cursor=` y `GET /marketplace/comments/:commentId/replies?cursor=` → `{ replies, nextCursor }` (404 si no es raíz o no ves el contenido).
- Cada comentario trae `parent_id` y `mentions: [{ id, username }]` (los `@` que existen y están activos, con una consulta por lista).
- Frontend:
  - `posts/CommentSection`: "Responder" en cada comentario (si se puede escribir) → la caja se enfoca con `@usuario ` (no si es un comentario tuyo) y la barra "Respondiendo a @usuario ✕" (Esc también cancela). Las respuestas van debajo de su raíz con sangría y avatar `xs`; "Ver N respuestas más" pide las siguientes desde `repliesCursor` (la última que llegó del servidor; las que escribes se agregan sin moverlo). Borrar un raíz con respuestas avisa que también se borran. `api` ahora es `{ list, add(targetId, content, parentId?), replies, remove }`.
  - `ui/RichText` (reutilizable): respeta saltos de línea y convierte en enlace al perfil los `@usuario` que vienen en `mentions`.
  - Autocompletado: `hooks/useMentionAutocomplete` + `posts/MentionSuggestions`. Con `@` y 2 letras busca con `searchUsers` (250 ms, cancela la anterior; solo usernames mencionables); ↑ ↓, Enter o Tab eligen, Esc cierra, clic también.
  - `notificationText.js`: `comment_reply` ("{actor} respondió a tu comentario") y `mention` ("{actor} te mencionó en un comentario") → `/posts/:id`; `marketplace_comment_reply` ("… respondió a tu comentario en {título}") y `marketplace_mention` ("… te mencionó en un comentario de {título}") → `/marketplace/:id`.

### Deportes (paso 18)
Tablas (sintaxis dbdiagram.io), tal como están en los modelos:
```
Enum sport_type { futbol  basquetbol  voleibol  ajedrez  otro }
Enum game_status { scheduled  finished  cancelled }
Enum reservation_status { pending  approved  rejected  cancelled }
Enum venue_type { court  auditorium  uvaq_other  external }   // VENUE_TYPES: Cancha, Auditorio, Otro lugar de la UVAQ, Externo

Table sports_games {
  id int [pk, increment]
  sport sport_type [not null]
  title varchar(200) [not null]          // p. ej. "Final del torneo interfacultades"
  home_team varchar(100) [not null]
  away_team varchar(100) [not null]
  game_date date [not null]
  game_time time [not null]              // hora de inicio (obligatoria)
  end_time time [null]                   // hora de fin: obligatoria si venue_type = court; null en los demás
  venue_type venue_type [not null, default: 'court']
  location varchar(200) [null]           // obligatorio si uvaq_other (3 a 200); opcional si external; null en court y auditorium
  court_id int [null]                    // obligatorio si venue_type = court (cancha activa); null en los demás
  status game_status [not null, default: 'scheduled']
  home_score int [null]                  // solo con status = finished
  away_score int [null]
  description text [null]
  created_by int [not null]
  created_at timestamp
  updated_at timestamp
  indexes { game_date  sport }
}

Table courts {
  id int [pk, increment]
  name varchar(100) [unique, not null]
  sport sport_type [not null]
  is_active boolean [not null, default: true]
  created_at timestamp
  updated_at timestamp
}

Table court_reservations {
  id int [pk, increment]
  court_id int [not null]
  user_id int [not null]                 // solicitante
  reservation_date date [not null]
  start_time time [not null]             // horas exactas
  end_time time [not null]
  purpose varchar(300) [not null]        // p. ej. "Partido amistoso de Ingeniería"
  status reservation_status [not null, default: 'pending']
  reviewed_by int [null]
  reviewed_at timestamp [null]
  rejection_reason varchar(300) [null]   // también el motivo cuando un responsable cancela uno ajeno
  game_id int [null, unique]             // apartado creado automáticamente por un partido; null = solicitud normal
  created_at timestamp
  updated_at timestamp
  indexes { (court_id, reservation_date, status)  user_id }
}

Ref: sports_games.court_id > courts.id [delete: set null]
Ref: sports_games.created_by > users.id [delete: restrict]
Ref: court_reservations.court_id > courts.id [delete: cascade]
Ref: court_reservations.user_id > users.id [delete: cascade]
Ref: court_reservations.reviewed_by > users.id [delete: set null]
Ref: court_reservations.game_id > sports_games.id [delete: cascade]
```
- `notification_type` agrega `court_request` (a los responsables, con `notifyMany`), `court_approved`, `court_rejected` y `court_cancelled_by_game` (al solicitante; este, cuando un partido oficial le quita su apartado aprobado). `reference_id` = id del apartado; `preview` = `{ court, date, start_time, end_time }` (objeto, como `event`; `COURT_NOTIFICATION_TYPES`).

**Constantes** (`libs/sports.js`; el frontend tendrá las mismas en `constants/sports.js`): `SPORTS` (valor → nombre en español; el icono lo pone el frontend), `SPORT_TYPES`, `GAME_STATUS`, `RESERVATION_STATUS`, `GAME_WHEN` (`upcoming`, `results`), `SPORTS_MANAGER_ROLES` (`Administrativo`, `Administrador`), `COURT_HOURS = { open: '07:00', close: '21:00' }`, `COURT_DAYS` (lunes a sábado, con los números de `getUTCDay`: `[1, 2, 3, 4, 5, 6]`; la universidad no abre los domingos, `CLOSED_DAY_MESSAGE`), `SLOT_MINUTES` (60), duración de 1 a 3 horas (`MAX_RESERVATION_HOURS`; un partido en cancha, de 1 a `MAX_GAME_HOURS` = 6), `MAX_ADVANCE_DAYS` (30), `MAX_PENDING_PER_USER` (3), `MAX_SCHEDULE_DAYS` (14), `AUTO_REJECT_REASON` ("Horario ocupado"), `GAME_AUTO_REJECT_REASON` ("Horario ocupado por un partido oficial"), `VENUE_TYPES` (`{ COURT: { value: 'court', label: 'Cancha' }, AUDITORIUM, UVAQ_OTHER, EXTERNAL }`, más `VENUE_TYPE_VALUES` y `VENUE_PLACES`; en el frontend también con su icono), límites (título 3 a 200, equipo 100, lugar 3 a 200 en `uvaq_other`, descripción 5000, marcador 0 a 999, cancha 3 a 100, propósito 5 a 300, motivo 3 a 300), `DEFAULT_COURTS` y `SPORTS_EVENTS`.
- **Fechas y horas:** misma regla que el Calendario (`DATEONLY` y texto `YYYY-MM-DD`, horas `HH:MM`). "Hoy" y "ahora" en `America/Mexico_City` con `today()` y `currentTime()` (`libs/calendar.js`, el único lugar con la zona horaria).
- **Choques:** una sola función `overlaps(aStart, aEnd, bStart, bEnd)` (intervalos semiabiertos: de 9 a 10 y de 10 a 11 **no** chocan) y `slotProblem(start, end, { maxHours, subject })` para el horario de las canchas. En el service, `assertCourtSlot(date, start, end, { maxHours })` (domingo, fin después del inicio y `slotProblem`) es la **única** validación del horario: la usan las solicitudes (`assertValidSlot`, que además revisa los 30 días y la hora que ya pasó) y los partidos en cancha (con `MAX_GAME_HOURS`).

**Permisos** (en `sports.service.js`)
- `canManageSports` / `assertCanManageSports(user, SPORTS_ACTIONS.X)`: `Administrador` y `Administrativo` crean, editan, cargan resultado y borran partidos, gestionan canchas y revisan solicitudes. Todos ven los partidos y las canchas activas (las inactivas → 404 para los demás; los responsables las piden con `?include_inactive=true`).
- `canCancelReservation` / `assertCanCancelReservation`: un apartado pendiente o aprobado lo cancela su solicitante **antes de que empiece**, o un responsable **antes de que termine** (con motivo obligatorio si es ajeno, guardado en `rejection_reason`). Otro usuario → 403; ya no se puede → 400. Las respuestas traen `can_cancel`.

**Solicitudes** (`createReservation`, en una transacción con la fila de la cancha bloqueada)
- Cancha activa; fecha desde hoy hasta 30 días; nunca en domingo (`assertCourtDay` con `COURT_DAYS` y `weekdayOf` de `libs/calendar.js` → 400 "La universidad no abre los domingos"); si es hoy, la hora de inicio todavía no pasa; horas exactas dentro de `COURT_HOURS`, de 1 a 3 horas; `purpose` con `trim` de 5 a 300. Si no → 400.
- Máximo 3 pendientes por usuario (las de días pasados no cuentan) → 400.
- Choca con un apartado **aprobado** de esa cancha → 409 "Ese horario ya está apartado". Dos solicitudes **pendientes** sí pueden chocar.
- Al crearla: `notifyMany` con `court_request` a los responsables activos y `reservations:pending-count` `{ pending_count }` (`SPORTS_EVENTS.PENDING_COUNT`, el mismo número para todos).
- **Los responsables no mandan solicitud:** si quien aparta es `Administrador` o `Administrativo` (`canManageSports`), el apartado se crea **aprobado** (`reviewed_by` = él mismo), sin `court_request` y sin el límite de 3 pendientes, y rechaza solas las pendientes que chocan (`rejectClashingPending`: "Horario ocupado" + `court_rejected`). Las demás reglas (fecha, horario, domingo, 409 si choca con un aprobado) son las mismas. En el frontend, `ReservationFormModal` recibe `autoApprove` (solo cambia los textos: botón "Apartar") y el aviso depende del `status` que responde el backend.
- **Aprobar** (`approveReservation`): en una transacción, bloquea la cancha con `SELECT ... FOR UPDATE` (siempre primero la cancha y luego la solicitud), vuelve a revisar choques con los aprobados (409), la marca `approved` con `reviewed_by` / `reviewed_at`, **rechaza solas** las pendientes que chocan ("Horario ocupado") y, después del commit, avisa `court_approved` al solicitante y `court_rejected` a los rechazados. Una solicitud que ya no está pendiente → 409; una hora que ya pasó → 400.
- **Rechazar:** `rejection_reason` obligatorio (3 a 300) → `court_rejected`.
- Al aprobar, rechazar o cancelar se quita el `court_request` a todos los responsables (`removeManyByReference`). Borrar una cancha borra sus apartados (cascade) y sus avisos; sus partidos quedan sin cancha.
- TODO: no hay tipo de notificación para avisarle al solicitante cuando un responsable cancela su apartado.

**Partidos**
- **Lugar del partido** (`venue_type`, reglas en `normalizeVenue`; lo que no corresponde al tipo se guarda como `null`):
  - `court`: `court_id` (cancha existente; para apartarla, activa) y `end_time` obligatorios; inicio y fin en horas exactas dentro de `COURT_HOURS`, de lunes a sábado y de 1 a 6 horas (`assertCourtSlot`). Sin `location`.
  - `auditorium`: sin `court_id` ni `location`. `uvaq_other`: `location` obligatorio (3 a 200). `external`: `location` opcional.
  - `end_time` solo en `court`. Sin `venue_type` al crear → `court`.
- `formatGame` → `{ id, sport, title, home_team, away_team, date, time, end_time, venue_type, court: { id, name } | null, location, venue_label, status, result_pending, home_score, away_score, description, creator, can_edit, created_at }`. `venue_label` (`venueLabel` de `libs/sports.js`): "UVAQ · Cancha de fútbol", "UVAQ · Auditorio", "UVAQ · {location}", "Externo · {location}" o "Externo". Los equipos deben ser distintos; con `status = finished` los dos marcadores son obligatorios; con otro estado se borran.
- **Resultados:** cargar el marcador (`status = finished`) solo si `game_date <= today()` (`America/Mexico_City`); si no → 400 "Solo puedes cargar el resultado de partidos que ya se jugaron o son hoy" (`FUTURE_RESULT_MESSAGE`, en `normalizeGame`). Crear un partido con fecha pasada sí se permite, y en la misma petición se puede mandar el marcador. Cancelar se permite siempre. `result_pending: true` = programado con fecha pasada (nadie cargó el resultado).
- La hora de inicio (`game_time`) es **obligatoria**: sin ella (al crear) o quitándola (`PATCH { time: null }`) → 400 "La hora de inicio del partido es obligatoria" (en el controller y en `normalizeGame`).
- `when=upcoming`: programados con fecha de hoy en adelante, fecha y hora ascendentes. `when=results`: terminados, cancelados (aunque sean futuros) y programados con fecha pasada (con `result_pending`), fecha descendente. No se repiten entre sí y juntas cubren todos.

**Endpoints** (`/sports`, todos con `authenticate`)
- Partidos: `GET /games?sport=&when=upcoming|results&page=&limit=` → `{ games, total, page, total_pages }`, `GET /games/:id`, `POST /games` (el cliente manda `date` y `time`, como en las respuestas; 201), `PATCH /games/:id` (solo lo que cambió, incluido el marcador y `status`), `DELETE /games/:id` (204).
- Canchas: `GET /courts?include_inactive=`, `POST /courts { name, sport }` (201; nombre repetido → 409), `PATCH /courts/:id { name?, sport?, is_active? }`, `DELETE /courts/:id` (204).
- Disponibilidad: `GET /courts/:id/schedule?from=&to=` (máximo 14 días) → `{ court, from, to, approved, my_pending }`: los aprobados (los ven todos) y mis pendientes, en una sola consulta; cada uno `{ id, date, start_time, end_time, purpose, status, user: { id, username }, is_mine }`.
- Solicitudes: `POST /reservations { court_id, date, start_time, end_time, purpose }` (201), `GET /reservations/mine?status=`, `PATCH /reservations/:id/cancel { reason? }`.
- Detalle: `GET /reservations/:id` (`getReservation`; el solicitante o un responsable, los demás → 404) → `{ reservation }` = `formatReservation` + `duration_hours` y, **solo para los responsables**, `conflicts`: las OTRAS solicitudes pendientes de esa cancha y ese día que chocan con su horario (para decidir cuál aprobar). Dos consultas.
- El solicitante (`user`) viene con `formatUserSummary` → `{ id, username, role, avatar_url }` en las listas, el detalle y la cuadrícula (`schedule`).
- Responsables: `GET /reservations?status=pending&court_id=&page=&limit=` (pendientes, la más próxima primero), `PATCH /reservations/:id/approve`, `PATCH /reservations/:id/reject { rejection_reason }`, `GET /reservations/pending-count`.
- `formatReservation` → `{ id, court: { id, name, sport }, date, start_time, end_time, purpose, status, rejection_reason, user, reviewed_by, reviewed_at, can_cancel, created_at }`.
- No se puede borrar un usuario que creó partidos (`created_by` es `RESTRICT`); `test-sports.js` los borra antes.

**Frontend**
- Menú: "Deportes" (trofeo, `SPORTS_PATH` = `/deportes`) con la insignia `NAV_BADGES.SPORTS` = solicitudes pendientes. La lleva `SportsContext` (montado en `MainLayout`; solo Administrador y Administrativo, los demás ven 0), que se actualiza con `reservations:pending-count`: el backend lo manda junto con cada `court_request` y al aprobar, rechazar o cancelar.
- `api/sports.js` (una función por endpoint), `constants/sports.js` (`SPORTS` con nombre e icono, `SPORT_OPTIONS`, estados con sus textos y colores, `COURT_HOURS`, `COURT_SLOTS`, `addHours`, `overlaps`, límites, `SPORTS_TABS` y `sportsPath(tab)`), `canManageSports` (`utils/permissions.js`), `hooks/useCourts` y, en `utils/calendarDates.js`, `currentTime()`, `startOfWeek()` y `formatDayParts()` (fechas siempre como texto).
- Página `Sports` (`/deportes?tab=partidos|canchas|mis-apartados|solicitudes`) con `ui/Tabs`:
  - **Partidos** (`sports/GamesTab`): chips por deporte y dos secciones paginadas ("Próximos" y "Resultados", `usePageQuery`). Al cambiar de deporte las secciones **no** se vuelven a montar (sin `key`): `usePageQuery` cancela la petición anterior y deja los resultados anteriores atenuados hasta que llegan los nuevos; los skeletons solo en la primera carga, el vacío solo cuando la carga terminó y `min-h-40` reserva el alto. La página vuelve a 1 al cambiar de deporte (se guarda junto con el deporte). `sports/GameCard` (icono, título, "A vs B", fecha y horario o el marcador grande, `venue_label` con el icono de su tipo, "Cancelado" tachado y la etiqueta ámbar "Resultado pendiente" si `result_pending`). `?partido=:id` (`gamePath`) abre `sports/GameDetailModal` (la misma `GameCard`, de solo lectura). Los responsables: "Nuevo partido" y Editar (`sports/GameFormModal`, también cambia el estado a Programado o Cancelado; sección **"¿Dónde se juega?"**: UVAQ (selector con las canchas activas, primero las del deporte elegido, "Auditorio" y "Otro" con "¿Dónde?" obligatorio) o Externo ("¿Dónde?" opcional); las horas son **horas exactas** (sin minutos): en cancha, inicio en `COURT_SLOTS` y fin de 1 a 6 horas después sin pasar del cierre, solo de lunes a sábado, con el indicador de `hooks/useCourtAvailability` ("✓ Disponible", "✗ Ocupado de 10:00 a 12:00 ({propósito})" si choca con otro partido o con un responsable, que no deja guardar; "Se cancelarán N apartados ya aprobados en ese horario" con el horario, el nombre y el propósito de los de Alumnos y Docentes (`canGameOverride` en `constants/sports.js`, la misma regla), y "Se rechazarán N solicitudes pendientes en ese horario"; pide el `schedule` del día y las pendientes de esa cancha solo al cambiar la cancha o la fecha) y el mensaje del 409 si el backend la encuentra ocupada; fuera de una cancha, inicio de 00:00 a 23:00 y sin fin; con una fecha pasada muestra "Esta fecha ya pasó" y los dos marcadores, opcionales: si se llenan, se guarda como Terminado en la misma petición), Cargar resultado (`sports/GameResultModal`; el botón solo aparece si la fecha ya pasó o es hoy, `canLoadResult`, y resaltado si el resultado está pendiente) y Eliminar (`ConfirmDialog`).
  - **Canchas** (`sports/CourtsTab` + `sports/CourtSchedule`): selector de cancha, la leyenda (Libre · Apartado · Tu solicitud pendiente · No disponible, con los mismos estilos que los bloques; en celular en dos líneas) y la cuadrícula semanal (**lunes a sábado**, `COURT_DAYS`; flechas de semana sin pasar de hoy + 30 días; en celular un día a la vez y las flechas se saltan el domingo). Al cambiar de cancha la cuadrícula no se vuelve a montar: se queda en la misma semana y lo anterior se ve atenuado y sin poder tocarse hasta que llega lo nuevo. Aprobados en bloque de color con el horario y el solicitante (`sports/RequesterLink`: avatar y @usuario con enlace a `/u/:username`); los de un partido, en violeta (`court-game`) con un trofeo y "Partido oficial: {título}", y al tocarlos abren el partido (`gamePath`); la leyenda incluye "Partido oficial"; el **propósito no va en el bloque** (se cortaba): se ve al tocarlo. Tus bloques (y todos, para los responsables) abren `sports/ReservationDetailModal`; los ajenos, `sports/ReservationBlockModal` (cancha, fecha, horario, propósito y quién lo apartó, con los datos del schedule, sin otra petición); tus pendientes con borde punteado; horas pasadas o fuera de rango en gris; una hora libre abre `sports/ReservationFormModal` (cancha, fecha e inicio ya llenos; duración de 1 a 3 horas sin pasar del cierre ni chocar con lo ocupado; propósito). Pide solo la semana visible y cancela la petición anterior.
  - **Mis apartados** (`sports/MyReservationsTab`): filtro por estado, `sports/ReservationItem` con `sports/ReservationStatusBadge` (y el motivo si se rechazó o canceló) y Cancelar si `can_cancel`. Tocar una fila abre el detalle.
  - **Detalle** (`sports/ReservationDetailModal`, desde Solicitudes, Mis apartados o un bloque de la cuadrícula): cancha, fecha, horario y duración, propósito, estado, cuándo se pidió, el solicitante con avatar, rol y enlace al perfil, quién la revisó y cuándo, y el motivo. Los responsables ven las otras pendientes que chocan (con "Ver" para saltar a cada una) y Aprobar, Rechazar (motivo con `ReasonDialog`) y Cancelar (con motivo si es ajeno); el solicitante, Cancelar si aplica. Si aprobar responde 409, muestra el mensaje y recarga.
  - **Solicitudes** (`sports/RequestsTab`, solo responsables, con la insignia en la pestaña): pendientes filtrables por cancha y paginadas, con el avatar y el @usuario del solicitante como enlace a su perfil y la fila que abre el detalle, Aprobar (si responde 409 muestra el mensaje y recarga) y Rechazar (`sports/ReasonDialog` pide el motivo); "Hay solicitudes nuevas · Mostrar" si el contador sube. Debajo, `sports/CourtsManager`: crear, renombrar y activar o desactivar canchas.
- Notificaciones (`notificationText.js`): `court_request` → "{actor} solicitó apartar {cancha} el {fecha} de {inicio} a {fin}" → `/deportes?tab=solicitudes`; `court_approved` / `court_rejected` → "Tu apartado de {cancha} el {fecha} … fue aprobado / rechazado" → `/deportes?tab=mis-apartados`; `court_cancelled_by_game` → "Tu apartado de {cancha} el {fecha} … se canceló por un partido oficial. Lo sentimos" → `/deportes?tab=mis-apartados` (ahí se ve con el motivo).
- Clases compartidas de los formularios en `components/sports/styles.js`. `MainLayout` da más ancho a `/deportes`.

**Parte 3: apartado automático de los partidos y apartados en el calendario** (con el lugar del partido, `venue_type`, `end_time` y `court_reservations.game_id`; requirió `npm run db:reset`)
- `syncGameReservation(game, user, { transaction })` (`sports.service`), dentro de la transacción de `createGame` y `updateGame` (el partido ya pasó por `normalizeGame`):
  - **Fecha pasada:** no se crea ni se modifica nada, salvo que el partido se movió al pasado y su apartado todavía es de hoy en adelante: ese se **borra** (libera la cancha). Un apartado cuya fecha ya pasó queda como historial.
  - **El lugar ya no es una cancha:** se **borra** su apartado.
  - **Cancelado:** se cancela su apartado; reprogramarlo lo vuelve a apartar. **Terminado:** no se toca.
  - **Programado, en cancha, de hoy en adelante:** un apartado **aprobado** (`game_id` = el partido, `user_id` = quien creó el partido, `reviewed_by` = quien lo guarda, `purpose` = "Partido: {título}" con `gamePurpose`) de esa cancha y ese día, de `game_time` a `end_time`. Bloquea la cancha (`FOR UPDATE`, primero la cancha y luego el apartado, igual que al aprobar); cancha inactiva → 400. Apartados **aprobados** que chocan (sin contar el suyo): los de **Alumnos y Docentes ceden** (regla única `canGameOverride`: sin `game_id` y el solicitante no es responsable; `cancelForGame` los cancela con `rejection_reason` = `GAME_OVERRIDE_REASON` "Cancelado por un partido oficial. Lo sentimos", `reviewed_by` = quien guarda el partido, y les avisa `court_cancelled_by_game` después del commit); si choca con **otro partido** o con el apartado de un **Administrador o Administrativo** → 409 "La cancha ya está apartada en ese horario: de 10:00 a 12:00 ({propósito})" y no se guarda nada (ni el partido). **No** aplica el límite de 30 días. Cambiar la fecha, las horas o la cancha **mueve** el mismo apartado. Rechaza solas las pendientes que chocan (`rejectClashingPending`, la misma que usa aprobar, con `reason` = `GAME_AUTO_REJECT_REASON` + `court_rejected` después del commit).
  - Borrar el partido borra su apartado (cascade): la cancha queda libre.
- Un apartado de partido no se cancela desde `/reservations/:id/cancel` (400 "Este apartado pertenece a un partido; edita o cancela el partido"; `can_cancel: false`), no sale en "Mis apartados" de nadie ni en el calendario personal, y nunca está pendiente. `formatReservation` y `schedule` traen `game: { id, title } | null`. En el frontend, `sports/GameLink` ("🏆 Partido oficial: {título}" con enlace al partido) se usa en `ReservationItem` (en lugar del propósito y sin botones), `ReservationDetailModal` y `ReservationBlockModal`.
- **Calendario personal:** los apartados **aprobados** del usuario salen con `kind: 'reservation'` (ver "Calendario → Endpoints"), color `RESERVATION_COLOR`, filtro "Apartados" y leyenda en "Mi calendario" y en "Próximos 7 días"; `CalendarView` los pinta como bloque sólido de la hora de inicio a la de fin (`end_time`); `EventDetailModal` los muestra sin pedir nada (propósito, cancha y horas) con "Ver en Mis apartados". `formatItemTime` (`utils/calendarDates.js`) escribe "08:00–09:00".
- Los filtros de "Mi calendario" ahora guardan los tipos **ocultos** (`calendarHiddenKinds` en `localStorage`), para que un tipo nuevo aparezca solo aunque ya hubiera filtros guardados.

### Identidad: nombre completo y nombre de usuario
```
Table users {
  ...
  full_name varchar(150) [not null]          // nombre principal en toda la app
  username varchar(100) [unique, not null]   // se genera del correo; nadie lo escribe ni lo cambia
}
```
- **Nombre completo** (`full_name`): lo escribe el usuario al registrarse (o el Administrador en "Crear usuario"). Regla única `readFullName` (`libs/auth.js`): `trim`, espacios dobles → uno, de 3 a 150 caracteres, solo letras (con acentos y ñ), espacios, apóstrofes y guiones; si no → 400 "Escribe tu nombre completo usando solo letras" (`FULL_NAME_MESSAGE`).
- **Nombre de usuario** (`username`): **ya no lo escribe el usuario.** Regla única `usernameFromEmail(email)` (`libs/auth.js`): la parte del correo antes de la `@`, en minúsculas (`regi123@uvaq.edu.mx` → `regi123`). Solo `a-z`, `0-9`, `.`, `-` y `_`, sin empezar ni terminar con punto, de 3 a 100 caracteres y sin `me` ni `search` (chocarían con `/users/me` y `/users/search`); si no → 400 "Este correo no se puede usar para crear una cuenta" (`EMAIL_NOT_USABLE_MESSAGE`). El frontend tendrá la misma regla para la vista previa.
- **Sufijo si ya existe:** con varios dominios permitidos, `regi123@uvaq.edu.mx` y `regi123@otro.edu.mx` darían el mismo usuario. `createAccount` (`availableUsername` en `auth.service`) agrega un sufijo numérico: `regi123-2`, `regi123-3`... (se compara en minúsculas). Dos registros exactamente simultáneos con el mismo usuario chocan con el índice `UNIQUE` (500): se puede reintentar o usar un índice en las migraciones.
- **No se pueden editar** desde el perfil: correo, nombre completo ni usuario (`PATCH /users/me` con `full_name`, `username` o `email` → 400). **Solo un `Administrador`** corrige el nombre completo: `PATCH /admin/users/:id/name { full_name }` (`renameUser`, `assertCanManageUser` con `ADMIN_ACTIONS.RENAME`: el propio → 400). El usuario y el correo no los cambia nadie.
- Registro: `POST /auth/register { full_name, email, password, birthdate? }` (un `username` que venga se ignora). Panel: `POST /admin/users { full_name, email, role }`.
- `full_name` va en **todos** los formatos de usuario: `formatUser`, `formatUserSummary` (autores, miembros, vendedores, solicitantes, moderadores, amigos, conversaciones...), `formatAuthor` (posts y comentarios), el actor de las notificaciones, el creador y quien revisó en Deportes, `formatAdminUser` y las menciones (`mentions: [{ id, username, full_name }]`). Cada `include` de `User` lleva `attributes: ['id', 'username', 'full_name', ...]`. El perfil público (`GET /users/:username`) agrega `email`; la búsqueda **no** devuelve el correo.
- **Búsqueda** (`userSearchQuery` en `users.service`, la usan `GET /users/search` y `GET /admin/users?q=`): `q` dentro del nombre completo, el usuario o el correo, sin distinguir mayúsculas **ni acentos** (`unaccent`: "gomez" encuentra "Gómez"). Primero los que empiezan con `q` (el nombre, cualquier palabra del nombre, el usuario o el correo); después el resto, por nombre.
- **Extensión `unaccent`** de PostgreSQL: `ensureExtensions()` (`libs/seed.js`) revisa si existe y, si no, hace `CREATE EXTENSION IF NOT EXISTS unaccent`, en el seed y al arrancar el servidor (en cualquier entorno). Sin permisos, se detiene con el comando exacto para activarla como superusuario. **Hay que incluirla en la migración inicial cuando existan migraciones.**
- Menciones: `extractMentions` acepta usuarios con `.`, `-` y `_`, quita la puntuación final ("gracias @regi123." → `regi123`) y los pasa a minúsculas.
- Correos simulados: saludan con el nombre completo (`name` en `libs/emailTemplates.js`).
- Frontend:
  - `ui/UserName` (reutilizable): **cómo se muestra un usuario en toda la app**: el nombre completo como nombre principal y `@usuario` en gris (`layout` inline o stacked, `link` al perfil, `size`, `showUsername`). Lo usan `PostCard`, comentarios y respuestas, el chat (encabezado y lista de conversaciones), el buscador del Navbar, `UserListItem` (amigos, solicitudes, miembros de grupos), sugerencias de menciones, el vendedor del producto, los reportes y la tabla del panel. En textos (títulos de diálogos, avisos, "está escribiendo...", notificaciones) se usa `displayName(user)` (`utils/username.js`: el nombre completo, o el username si no llegó). Las iniciales del `Avatar` salen del nombre completo (`name={user.full_name || user.username}`).
  - `utils/username.js`: `usernameFromEmail` (la misma regla del backend; `null` si no se puede) y `displayName`. `components/users/UsernamePreview`: "Tu usuario será **@regi123**" debajo del correo, en vivo (o "Este correo no se puede usar para crear una cuenta"). `utils/validators.js`: `validateFullName` y `normalizeFullName` (misma regla que `readFullName`); se quitó `validateUsername`.
  - Registro (`/registro`) y "Crear usuario" del panel: campo **Nombre completo** (ya no "Nombre de usuario") y la vista previa del usuario; si el correo no sirve para generar el usuario, se avisa antes de enviar.
  - Perfil: nombre completo, `@usuario` y el correo con un icono de sobre (enlace `mailto:`); los botones bajan si no caben junto al nombre. El modal de editar perfil muestra "Datos de tu cuenta" (nombre completo, usuario y correo) **solo como lectura**, con la nota "Estos datos no se pueden cambiar. Si tu nombre tiene un error, contacta a un administrador."
  - Panel: la columna Usuario muestra nombre, `@usuario` y (debajo, hasta `2xl`) el correo; la columna Email solo en `2xl`. Acción **"Corregir nombre"** (`RenameButton` + `admin/RenameUserModal`, `adminApi.renameUser`); no en tu propia fila. Buscador: "Buscar por nombre, usuario o correo". `TempPasswordNotice` recibe `user`.
  - Navbar: el buscador dice "Buscar por nombre, usuario o correo" y cada resultado muestra nombre, `@usuario` y rol; el menú del usuario muestra el nombre y `@usuario`. Las notificaciones usan el nombre completo del actor (`notificationText.js`). `FriendButton` recibe `name` (no `username`).

### Cuentas: aprobación, contraseñas temporales y recuperación (correos simulados)
**Decisión: esta plataforma NO envía correos reales.** Todos los correos son **simulados**: `libs/mailer.js` (`sendMail({ to, subject, html, text, userId })`) los imprime en la consola del servidor y los guarda en `simulated_emails`, que solo ven los administradores (pestaña "Correos simulados" del panel). No hay nodemailer ni SMTP; si algún día se quieren correos reales, basta con agregar otro "driver" dentro de `mailer.js` sin tocar el resto. `sendMail` nunca lanza: si falla guardar el correo, solo se registra y la acción principal sigue. Las plantillas (texto y HTML sencillo) viven solo en `libs/emailTemplates.js`: recuperar contraseña, cuenta aprobada y contraseña temporal. Los enlaces usan `FRONTEND_URL` (`.env`).

Tablas (sintaxis dbdiagram.io), tal como están en los modelos:
```
Table users {
  ...
  is_approved boolean [not null, default: false]           // false = pendiente de aprobación
  must_change_password boolean [not null, default: false]  // contraseña temporal
  password_changed_at timestamp [null]                     // invalida los tokens anteriores
}

Table simulated_emails {
  id int [pk, increment]
  user_id int [null]            // destinatario, si es un usuario registrado
  to_email varchar(150) [not null]
  subject varchar(200) [not null]
  body_text text [not null]
  body_html text [not null]
  created_at timestamp
  updated_at timestamp
  indexes { created_at }
}
Ref: simulated_emails.user_id > users.id [delete: set null]

// recovers (ya existía): token guarda SOLO el hash SHA-256 del token del enlace
Table recovers { id, user_id, token varchar(255) [unique], expires_at, used_at, created_at, updated_at }
```

**Correos institucionales** (se suma a la aprobación: el dominio filtra la entrada y el `Administrador` confirma que la persona sí es de la institución, porque sin correos reales no se puede comprobar que el correo sea de quien se registra)
- `ALLOWED_EMAIL_DOMAINS=uvaq.edu.mx` en `.env` / `.env.example` (lista separada por comas; sin la variable se usa `uvaq.edu.mx`; vacía → no se acepta ninguno).
- La regla vive **solo** en `isAllowedEmail(email, domains?)` (`libs/auth.js`, con `normalizeEmail`, `parseEmailDomains`, `getAllowedEmailDomains` y `emailDomainsMessage`): normaliza (`trim` + minúsculas) y compara **exactamente** lo que va después de la última `@` con la lista. `x@uvaq.edu.mx.otro.com`, `x@fakeuvaq.edu.mx` y `x@sub.uvaq.edu.mx` no pasan (salvo que ese dominio esté en la lista).
- Se usa en **todos** los lugares donde se crea una cuenta: `POST /auth/register` y `POST /admin/users` (con `readNewAccountEmail` en `auth.controller`, → 400 "Solo se permiten correos institucionales (@uvaq.edu.mx)" con los dominios de la configuración) y el seed (`ADMIN_EMAIL`). **Si algún día se agrega un endpoint para cambiar el email, también debe usar `isAllowedEmail`** (con `readNewAccountEmail`).
- Login y `forgot-password` solo validan el formato (`readEmail`): con un correo de otro dominio, `forgot-password` responde el mismo mensaje genérico de siempre.
- `GET /auth/config` (pública) → `{ allowed_email_domains }`. Se prefirió a una variable `VITE_*` para que la lista viva en un solo lugar (el `.env` del backend) y cambiarla no obligue a recompilar el frontend.
- Frontend: `hooks/useAuthConfig` (una sola petición compartida) y en `utils/validators.js` la misma regla y textos (`isAllowedEmail`, `emailDomainsMessage`, `emailDomainsHint`; `validateEmail(email, { allowedDomains })`). Registro y "Crear usuario" del panel muestran debajo del email "Usa tu correo institucional (@uvaq.edu.mx)" (`hint` de `FormField`) y validan antes de enviar con el mismo mensaje del backend (si la lista aún no llegó, solo valida el backend).
- Los scripts de prueba usan correos `@uvaq.edu.mx` (`createUser` de `test-helpers.js`); `test-auth.js` prueba los dominios (incluida una lista con dos dominios, llamando a la función directamente).

**Aprobación de cuentas**
- Registrarse crea la cuenta (`Alumno`) con `is_approved = false` y responde 201 `{ pending: true }` **sin token**. Login de una pendiente → 403 "Tu cuenta está pendiente de aprobación por un administrador" (distinto de "Cuenta suspendida"; mensajes en `AUTH_MESSAGES`, `libs/auth.js`).
- Al registrarse se avisa a los administradores activos con `account_request` (`notifyMany`, `reference_id` = id de quien se registró) y se emite `users:pending-count` `{ pending_count }` (`ADMIN_EVENTS.PENDING_USERS`).
- `PATCH /admin/users/:id/approve` (409 si ya estaba aprobada) → correo simulado "Tu cuenta fue aprobada" y se quita el aviso a todos los administradores. `DELETE /admin/users/:id/reject` borra la cuenta, **solo si nunca fue aprobada** (si no, 409). `GET /admin/users/pending-count`.
- Una cuenta pendiente no existe para los demás: no aparece en la búsqueda, su perfil da 404, no recibe solicitudes, mensajes, invitaciones a grupos, avisos masivos ni menciones, y no cuenta como administrador activo. Filtro `?status=pending` en `GET /admin/users` (`active` = aprobada y activa, `suspended` = aprobada y suspendida). `/admin/stats` → `users.pending_approval` (`total = active + suspended + pending_approval`).
- El seed crea al administrador ya aprobado.

**Contraseñas temporales** (`generateTempPassword`: 12 caracteres con `crypto.randomInt`)
- `POST /admin/users { username, email, role }` → 201 `{ user, temp_password }`: cuenta ya aprobada, con perfil y `must_change_password = true`. La contraseña se responde **una sola vez** y va también como correo simulado.
- `POST /admin/users/:id/reset-password` → `{ user, temp_password }`: misma regla de `assertCanManageUser` (no a uno mismo → 400; `ADMIN_ACTIONS.RESET_PASSWORD`). Cierra sus sesiones y desconecta sus sockets.
- Con `must_change_password` el login funciona, pero el backend solo deja `GET /auth/me` y `POST /auth/change-password` (`authenticateAllowingPasswordChange`); todo lo demás y el socket → 403.
- `POST /auth/change-password { current_password, new_password }` (mínimo 8, distinta de la actual; contraseña actual mal → **400**, no 401, para no cerrar la sesión) → `{ token, user }` con un token nuevo.

**Recuperar contraseña**
- `POST /auth/forgot-password { email }` responde **siempre** `{ message: FORGOT_PASSWORD_MESSAGE }` y **nunca** devuelve el enlace ni el token. Si el usuario existe, está activo y aprobado: token de `crypto.randomBytes(32)`, en `recovers` solo su hash SHA-256 (`hashToken`), vence en 1 hora, borra los anteriores sin usar y manda el correo simulado con `${FRONTEND_URL}/recuperar/:token`. Rate limit: 5 cada 15 minutos por IP (`libs/rateLimit.js`, en memoria).
- `GET /auth/reset-password/:token` → `{ valid: true }` o 400 "El enlace no es válido o ya expiró". `POST /auth/reset-password/:token { new_password }` lo marca usado (`used_at`, con `FOR UPDATE`), quita la contraseña temporal y cierra todas las sesiones.

**Límite de registros:** máximo 5 registros por hora desde la misma IP (`REGISTER_LIMIT` en `libs/auth.js`; cuentan todas las peticiones, también las que fallan) → 429 "Se crearon demasiadas cuentas desde esta conexión. Intenta de nuevo en una hora". En las pruebas, `call` de `test-helpers.js` le pone a cada registro su propio `X-Test-Rate-Key` (si no, el límite las bloquearía); `test-auth.js` prueba el límite con un contador fijo.

**Límite de intentos del login:** máximo 10 intentos **fallidos** (401) cada 15 minutos por IP y correo (`LOGIN_LIMIT` en `libs/auth.js`, con `rateLimit({ keyOf, countOnly })`); entrar bien no gasta intentos. Al pasarse → 429 "Demasiados intentos fallidos. Espera 15 minutos e intenta de nuevo" aunque la contraseña ya sea la correcta (el login lo muestra como cualquier error).

**Cerrar sesiones al cambiar la contraseña**
- `authService.getActiveUser(payload)` (la usan `authenticate` y el socket) rechaza con 401 los tokens con `iat` **anterior** a `password_changed_at`. `signToken` pone `iat` con milisegundos (`Date.now() / 1000`) para distinguir un token emitido en el mismo segundo que el cambio.
- Cambiar o restablecer la contraseña desconecta los sockets del usuario (`disconnectUser`).

**Bandeja de correos simulados** (dominio `admin`): `GET /admin/emails?q=&page=&limit=` (del más reciente al más antiguo; `q` en destinatario o asunto; por página) y `GET /admin/emails/:id` (completo, con `body_text` y `body_html`).

**Frontend**
- `/registro` termina en "¡Cuenta creada! Un administrador debe aprobarla antes de que puedas entrar" (no inicia sesión). `/login` muestra en ámbar el mensaje del 403 (pendiente o suspendida) y en verde el aviso de `location.state.message`.
- `/recuperar` (siempre el mismo mensaje) y `/recuperar/:token` (`ResetPassword`: valida el enlace al cargar; formulario con confirmación o "El enlace no es válido o ya expiró" con "Pedir otro enlace"; al terminar va a `/login` con el aviso de éxito). Rutas en `constants/auth.js`.
- Cambio obligatorio: `ProtectedRoute` manda a `/cambiar-contrasena` (`ChangePassword`, sin el layout, `ProtectedRoute allowPasswordChange`) si `user.must_change_password`; `SocketContext` no se conecta mientras tanto. `AuthContext.changePassword` guarda el token nuevo. El formulario es `users/ChangePasswordForm` (también en "Cambiar contraseña" del modal de editar perfil).
- Panel: "Crear usuario" (`admin/CreateUserModal`) y "Restablecer contraseña" muestran la contraseña con `admin/TempPassword` (copiar + "Guárdala ahora; no se volverá a mostrar"); filtro "Pendientes de aprobación" con Aprobar y Rechazar (`ConfirmDialog`); el filtro también se lee de `?status=` (`PENDING_USERS_PATH`). Pestaña **"Correos simulados"** (`admin/EmailsTab`: aviso, buscador, `Pagination` y el correo en un `<iframe sandbox>` con los enlaces clicables). `PendingUsersContext` lleva el contador (insignia de la pestaña Usuarios; la del menú, `NAV_BADGES.ADMIN`, suma reportes y cuentas por aprobar). En la tabla de escritorio, Registro y Posts solo se ven en pantallas `2xl` y los botones de acción son solo icono hasta `2xl`.
- `notificationText.js`: `account_request` → "{actor} solicitó una cuenta" → `/admin?tab=usuarios&status=pending` (sin enlace al perfil: todavía no existe).

### Niveles de publicación
| Nivel | Quién puede usarlo | Quién lo ve |
|---|---|---|
| Institucional | Administrador y Administrativo | Todos (insignia "Oficial") |
| Amigos | Todos los roles | Cuenta pública: todos. Cuenta privada: solo sus amigos |
| Privado | Todos los roles | Solo el autor |

- Nivel por defecto: **Institucional** para Administrador y Administrativo; **Amigos** para Docente y Alumno.
- La visibilidad se calcula al momento con la privacidad **actual** del autor (`profiles.is_private`, por defecto `true`).
- "Amigos" en una cuenta privada lo ven el autor y sus amigos (`status = accepted`). La regla "¿son amigos?" vive solo en `areFriendsSql` (`libs/friendship.js`), una subconsulta `EXISTS` dentro de la misma consulta.

### Amistades
- Una sola fila por pareja en `friends` (`pending` o `accepted`). Si B ya le había enviado solicitud a A y A le envía una, se acepta la de B.
- Rechazar, cancelar y eliminar amigo **borran la fila** (`rejected` queda sin usar). Solo el receptor acepta o rechaza; solo el emisor cancela.
- Cada acción responde `{ user_id, friendship_status, request_id }`; `friendship_status` ∈ `self | none | pending_sent | pending_received | friends` (constantes `FRIENDSHIP` en `libs/friendship.js` y `frontend/src/constants/friends.js`).
- Ver las solicitudes recibidas las marca como leídas (`is_read`); el contador del menú cuenta las no leídas.
- El feed general excluye los posts con `group_id`.
- Si un usuario no puede ver un post, la respuesta es **404**, no 403, para no revelar que existe.

### Publicaciones
- Debe haber contenido **o** al menos una imagen (máximo 4 imágenes, JPEG/PNG/WEBP). El contenido se guarda con `trim`.
- **Tamaño de las imágenes** (posts, Marketplace y avatar):
  - Al **elegirlas**, el frontend acepta hasta **20 MB** por imagen (`MAX_IMAGE_SIZE_MB` en `constants/posts.js`; mensaje ""foto.jpg" pesa 23.4 MB y el máximo es 20 MB por imagen.").
  - Antes de subirlas se **comprimen en el navegador** con `utils/compressImage.js` (`createImageBitmap` con `imageOrientation: 'from-image'` + `canvas`; máximo 1600 px por lado, WEBP calidad 0.85 o JPEG con fondo blanco si el navegador no crea WEBP; una por una). Si falla, se sube el original. `useImageSelection().prepareFiles()` las comprime al enviar y el botón muestra "Preparando imágenes...".
  - El backend (multer, `libs/upload.js`) acepta hasta **15 MB** como respaldo; `sharp` las procesa igual que antes.
- Con 2 o más imágenes, `PostImages` usa `ui/ImageCarousel` (como Instagram); con una sola se muestra completa.
- Solo el autor edita (contenido y nivel; las imágenes no se editan). El autor o un `Administrador` pueden borrar.
- Un comentario lo pueden borrar su autor, el autor del post o un `Administrador`.
- El `Administrador` borra **cualquier** post o comentario aunque ya no lo vea (`findPostToDelete` / `findCommentToDelete`): p. ej. uno reportado que después pasó a Privado o cuyo autor fue suspendido. Los demás solo borran lo que pueden ver.
- `is_edited` se calcula comparando `updated_at` con `created_at`.
- `DELETE /posts/:id` responde `204`. Comentar devuelve `{ comment, comments_count }` y borrar un comentario devuelve `200 { comments_count }`.
- `toggleLike` devuelve `{ liked, likes_count }`. En el frontend, el like es optimista.
- Paginación **por cursor** (`id < cursor`, `limit` 10 por defecto, máximo 30), devolviendo `{ posts, nextCursor }`.
- **Filtros del feed** (`GET /posts?filter=all|friends|official`, por defecto `all`; otro valor o repetido → 400; `FEED_FILTERS` en `posts.service` y `constants/posts.js`). Se **suman** a `buildVisibilityFilter` (con `Op.and` en `buildPostsWhere`, vía `feedFilterCondition`), nunca la reemplazan, y la paginación por cursor es la misma:
  - `all`: el feed de siempre.
  - `friends`: solo autores que son amigos aceptados (`areFriendsSql`, misma consulta); no incluye los propios ni los de cuentas públicas que no son amigas, y un post Privado de un amigo tampoco sale (lo impide la visibilidad).
  - `official`: solo nivel `Institucional` (`LEVELS`).
  - Frontend: pestañas **Todos · Amigos · Oficial** (`ui/Tabs`, `FEED_FILTER_OPTIONS`) debajo del composer; el filtro vive en la URL (`?filtro=amigos|oficial`, `feedFilterFromParam`; "Todos" sin parámetro). `useFeed(fetchPage, { filter, accepts })`: al cambiar el filtro vacía la lista y el cursor durante el render, muestra los skeletons y cancela la petición anterior con `AbortController` (`fetchPage` recibe `{ cursor, filter, signal }`). Al publicar, `postMatchesFeedFilter` decide si el post entra en la lista (en Amigos nunca: son tuyos; en Oficial solo los Institucionales); si no entra, `Toast` "Publicado. Cámbiate a Todos para verlo" con "Ver en Todos". Vacíos: Amigos sin amigos (se revisa con `getFriends({ limit: 1 })` solo si la lista quedó vacía) → "Aún no tienes amigos. Busca personas para conectar." con "Buscar personas", que enfoca la búsqueda del Navbar (`utils/userSearchFocus.js`: evento del navegador que escucha el Navbar; en celular abre el panel; `UserSearch` con `focusRequest`); Amigos con amigos → "Tus amigos aún no han publicado nada."; Oficial → "No hay publicaciones oficiales por ahora." `PostList` acepta `empty.action` (`{ label, icon, onClick }`).

### Notificaciones
- `libs/socket.js`: `initSocket(server)` autentica el JWT del handshake (`auth.token`, usuario existente y activo; si no, `"No autorizado"`) y mete cada socket en la sala `user:<id>` (todas las pestañas reciben los eventos). Los services solo usan `emitToUser(userId, event, payload)`, que nunca lanza.
- Tipos y eventos en constantes: `NOTIFICATION_TYPES` y `NOTIFICATION_EVENTS` (`libs/notificationTypes.js` y `frontend/src/constants/notifications.js`). El enum tiene 23 tipos; todos se usan menos `message`.
- `reference_id` según el tipo: `like`/`comment`/`comment_reply`/`mention` → id del post; los `marketplace_*` → id del producto; `friend_request` → id de la solicitud; `friend_accepted` → id de quien aceptó; `notice` → id de la noticia.
- `formatNotification` incluye `preview` (texto corto; para `notice`, el título de la noticia; los demás → `null`), calculado con una subconsulta en la misma consulta (`previewAttribute`).
- Avisos masivos: `notifyMany(userIds, { actorId, type, referenceId }, { transaction })` inserta todo con **un solo** `bulkCreate` y emite `notification:new` con `unread_count: null` (sin contar por usuario; el frontend suma 1). `removeManyByReference({ types, referenceId })` borra con un solo `DELETE ... RETURNING` y emite `notification:removed` `{ ids, unread_count: null, unread_removed }` (el frontend resta `unread_removed`).
- `notify(data, { transaction })` crea la notificación y la emite **después del commit**; no notifica si `userId === actorId`. `removeNotification(data)` la borra cuando se deshace la acción (quitar like, cancelar o rechazar solicitud, aceptar → se borra el `friend_request`). Así dar y quitar like no acumula avisos.
- Borrar un post borra sus avisos de `like` y `comment` (`removeNotificationsByReference`; `reference_id` no es FK).
- Eventos: `notification:new` `{ notification, unread_count }`, `notification:removed` `{ ids, unread_count, unread_removed? }`, `notification:count` `{ unread_count }` (al marcar como leídas, para las otras pestañas).
- Endpoints: `GET /notifications` (cursor), `GET /notifications/unread-count`, `PATCH /notifications/read-all`, `PATCH /notifications/:id/read` (responden `{ unread_count }`).
- Frontend: el texto y el enlace de cada tipo viven **solo** en `utils/notificationText.js` (devuelve también la frase partida alrededor del nombre). En `NotificationItem`, como en Instagram: la fila lleva al enlace de la notificación y el nombre o la foto del actor llevan a su perfil.

### Noticias
- Tabla `notices` (`user_id` autor con `ON DELETE RESTRICT`, `title` 200, `content` text, `priority` enum `low | medium | high` por defecto `medium`; índices en `created_at` y `priority`).
- Constantes en `libs/notices.js` y `frontend/src/constants/notices.js`: `NOTICE_PRIORITIES` (en la interfaz Baja, Media, Alta con su color: gris, ámbar, rojo), `NOTICE_PUBLISHER_ROLES`, límites y `HIGHLIGHT_DAYS` (3).
- Permisos en **una sola función** `assertCanManageNotice(user, notice?)`: crear → `Administrador` y `Administrativo`; editar y borrar → un `Administrador`, o el autor si todavía tiene un rol que puede publicar. Leer → cualquier usuario con sesión. En el frontend, `canCreateNotice` / `canManageNotice` (`utils/permissions.js`).
- `title` con `trim`, 3 a 200; `content` con `trim`, obligatorio, máximo 10000. `is_edited` comparando `updated_at` con `created_at`.
- Las noticias de autores suspendidos **sí se ven** (son comunicados oficiales).
- Solo al **crear** una de prioridad **alta** se notifica (`notice`) a todos los usuarios activos menos el autor con `notifyMany`. Editar no vuelve a notificar; borrar borra sus notificaciones (`removeManyByReference`).
- Endpoints (`/notices`, todos con `authenticate`): `GET /` (`?cursor=&limit=&priority=&q=`, del más reciente al más antiguo, `limit` 10 por defecto, máximo 30; `q` con `ILIKE` en título y contenido), `GET /highlighted` (la alta más reciente de los últimos 3 días, o `null`), `GET /:id`, `POST /` (`authorize` con `NOTICE_PUBLISHER_ROLES`, 201), `PATCH /:id` (solo lo que cambió), `DELETE /:id` (204).
- Frontend: notificación "Nuevo aviso importante: {título}" → `/noticias/:id`. El aviso del Feed se puede cerrar y recuerda los ids cerrados en `localStorage` (`DISMISSED_NOTICES_KEY`, con `try/catch`).

### Chat privado
- **Quién puede escribir:** la regla vive solo en `canMessage` / `canMessageSql` (`libs/chat.js`, reutiliza `areFriendsSql`). Nunca a uno mismo ni a un suspendido.
  - **Iniciar** una conversación: el otro es tu amigo o tiene cuenta pública.
  - **Enviar** dentro de una que ya existe (`reply: true`): además puedes contestar si TU cuenta es pública. Así una cuenta pública le responde a una privada que le escribió, pero nadie inicia un chat con una cuenta privada que no es su amiga.
  - **Marketplace:** también se puede si la conversación tiene `from_marketplace` (se inició para contactar a un vendedor), aunque no sean amigos y la cuenta sea privada (ver "Marketplace").
  - Se valida al crear la conversación y en **cada** mensaje. Si ya no se cumple, el historial se lee pero enviar → 403 "Ya no puedes enviar mensajes a este usuario".
- Una sola conversación por pareja (índice único + búsqueda en ambos sentidos con bloqueo por pareja). Solo los dos participantes la ven; cualquier otro → 404.
- Mensajes con `trim`, de 1 a 2000 caracteres (`MAX_MESSAGE_LENGTH`). **No crean filas en `notifications`.**
- Los mensajes se **envían por la API** y llegan por socket. Eventos (`CHAT_EVENTS`): `message:new` `{ message, conversation_id, client_id }` a los dos usuarios; `message:read` `{ conversation_id, reader_id }` al remitente; `chat:unread-count` `{ unread_count }` (conversaciones con no leídos); `chat:typing` (cliente → `{ conversation_id }`; servidor → `{ conversation_id, user_id }`, manejado en `controller/chat.socket.js` con caché en memoria por socket).
- Endpoints (`/chat`): `GET /conversations` (orden `updated_at` desc, cursor = id de la última, sin conversaciones vacías), `POST /conversations { user_id }` (201 si se crea, 200 si existía), `GET /conversations/:id`, `GET /conversations/:id/messages` (hacia atrás, `limit` 30), `POST /conversations/:id/messages { content, client_id }`, `PATCH /conversations/:id/read`, `GET /unread-count`. El perfil agrega `can_message`.
- Frontend: envío optimista con `client_id` (`useChatMessages` reemplaza el optimista por el real sin duplicar); "Enviado"/"Visto" bajo tu último mensaje; "escribiendo..." emitido máximo cada 2 s y oculto a los 3 s.
- Moderación: `deleteMessage(user, id)` (solo `Administrador`, desde los reportes) emite `message:deleted` `{ conversation_id, message_id }` a los dos participantes. `useChatMessages` quita el mensaje y `ConversationList` vuelve a pedir la conversación (vista previa con el mensaje anterior o "Mensaje eliminado").

### Reportes y moderación
Tabla (sintaxis dbdiagram.io), tal como está en `models/report.model.js`:
```
Enum report_target { post  comment  user  message  marketplace_post  marketplace_comment  group_message }
Enum report_category { spam  harassment  inappropriate  false_info  other }
Enum report_status { pending  reviewed  dismissed }

Table reports {
  id int [pk, increment]
  reporter_id int [not null]
  reported_user_id int [null]       // autor del contenido reportado; lo llena el backend
  target_type report_target [not null]
  target_id int [not null]          // no es FK: post → posts, comment → comments, user → users, message → messages
  category report_category [not null]
  details varchar(500) [null]       // con trim; vacío → null
  target_snapshot text [null]       // copia del contenido al reportar (lo llena el backend)
  status report_status [not null, default: 'pending']
  reviewed_by int [null]
  reviewed_at timestamp [null]
  created_at timestamp
  updated_at timestamp
  indexes {
    (reporter_id, target_type, target_id) [unique]   // no reportar lo mismo dos veces
    (target_type, target_id)
    status
  }
}

Ref: reports.reporter_id > users.id [delete: cascade]
Ref: reports.reported_user_id > users.id [delete: set null]
Ref: reports.reviewed_by > users.id [delete: set null]
```
- Constantes (`libs/reports.js` y `frontend/src/constants/reports.js`): `REPORT_TARGETS`, `REPORT_CATEGORIES` (en la interfaz: Spam, Acoso, Contenido inapropiado, Información falsa y Otro, cada una con su color), `REPORT_STATUS`, `REPORT_ACTIONS`, `REPORT_EVENTS`, `MAX_REPORT_DETAILS` (500).
- Se pueden reportar todos los tipos: `post`, `comment`, `user`, `message`, `group_message`, `marketplace_post` y `marketplace_comment`. Un `group_message` solo lo reportan los miembros activos del grupo (`findMemberMessage`); `delete_content` usa `deleteGroupMessage`.
- `resolveReportTarget(user, type, id)` (`reports.service.js`) es la **única** que busca el objetivo, valida que se puede ver y devuelve `{ reportedUserId, snapshot }`: posts con `getViewablePost`, comentarios con `getViewableComment` (según su post y con autor activo), mensajes con `findParticipantMessage` (solo participantes), usuarios activos. Si no → 404. Lo propio → 400. Duplicado → 409 "Ya reportaste este contenido". `reported_user_id` y `target_snapshot` nunca vienen del cliente. Snapshot: texto del post + `[N imágenes]`, el comentario, el mensaje, o `Usuario: <username>` + `Bio: <bio>`.
- Endpoints: `POST /reports { target_type, target_id, category, details? }` (201). Administrador (montados en `admin.router`, heredan `authorize`): `GET /admin/reports?status=&type=&category=&page=&limit=` (por página, `pending` por defecto, más reciente primero; `same_target_count`, `target_exists` y el post del comentario en la misma consulta; `target_link`: `/posts/:id` para posts y comentarios, `/u/:username` para usuarios, `null` para mensajes o si ya no existe; **solo como referencia**: el administrador ya no lo usa para ver el contenido, porque esas rutas aplican la visibilidad y pueden responderle 404), `GET /admin/reports/pending-count`, `PATCH /admin/reports/:id { action }` → `{ report, resolved_count, pending_count }` (si ya no está pendiente → 409). `GET /admin/stats` agrega `pending_reports`.
- **Vista de moderación** (`GET /admin/reports/:id/content`, `getReportContent` en `reports.service`): el contenido **actual y completo** del objetivo, **sin** `assertCanView`, para que el Administrador revise, por ejemplo, un post de nivel Amigos de una cuenta privada que no es su amiga (en `/posts/:id` le da 404). **Solo lo reportado:** no cambia las reglas del feed, los perfiles ni la búsqueda.
  - Respuesta: `{ exists: true, target_type, can_interact: false, ... }` con `post` (`formatPost` + `author_is_active`), `comment` + `post` (el post como contexto), `product` (`formatProduct` + `seller_is_active`), `comment` + `product`, `user` (perfil con bio, privacidad y `is_active`, **sin** sus publicaciones) o `message` (solo ese mensaje con su remitente y, si es de grupo, `group`; **nunca** la conversación). Todo de solo lectura (`can_interact: false`). Si ya se borró → `{ exists: false, target_type, target_snapshot }`.
  - Respeta `excludeOwnReports` (un reporte sobre el propio administrador → 404); un no administrador → 403 (`authorize` del router).
  - Las funciones que cargan sin visibilidad viven en cada dominio y **solo** las usa esta ruta: `findPostForModeration` / `findCommentForModeration` (`posts.service`) y `findProductForModeration` / `findCommentForModeration` (`marketplace.service`); usuarios y mensajes se cargan en `loadTargetContent` (`reports.service`).
- Acciones: `dismiss` → descartado; `review` → revisado; `warn` → advertencia al autor (ver "Avisos de moderación"); `delete_content` → con `reason_category` obligatoria, reutiliza `deletePost` / `deleteComment` / `deleteMessage` como Administrador y avisa al autor (si ya no existe, solo lo marca revisado; sobre un usuario → 400; `also_warn: true` agrega una advertencia); `suspend_user` → reutiliza `adminService.setStatus` (respeta `assertCanManageUser`). **Cada acción resuelve todos los pendientes del mismo contenido** con `reviewed_by` y `reviewed_at`.
- **Reportes sobre el propio administrador:** se le ocultan por completo (podría descartarlos y vería quién lo reportó); los revisan los demás administradores. La regla vive en `excludeOwnReportsSql` (`libs/reports.js`) y se usa con `excludeOwnReports(admin)` (`reports.service`) en la lista, `pending-count`, `same_target_count`, `pending_reports` de `/admin/stats` y `PATCH /admin/reports/:id` (sobre él → 404). Si el reporte es sobre el **único** administrador activo, se queda pendiente y el servidor muestra un aviso en la consola al crearlo.
- Eventos a los administradores activos: `report:new` `{ pending_count }` al crear (no se le envía al administrador reportado) y `report:count` `{ pending_count }` al resolver. El `pending_count` se calcula **por administrador** (cada uno ve un número distinto).
- Frontend (vista de moderación): en `admin/ReportDetail`, la sección **"Contenido reportado"** es `admin/ReportedContent` (reemplazó el enlace "Ver contenido"): pide `adminApi.getReportContent` y muestra el contenido con los componentes de la app: `PostCard` con `moderationView` (sin menú "⋯", sin like y sin abrir los comentarios; las imágenes con `PostImages` / `ImageCarousel`), el comentario con su post, un resumen del producto (galería con `ImageCarousel`, precio, estado, descripción y vendedor), el perfil (sin publicaciones) o el mensaje, con el aviso "Estás viendo este contenido como moderador porque fue reportado" y la copia del reporte en un `<details>`. Si `exists` es `false`, la copia de texto con la etiqueta "Contenido eliminado". Las acciones siguen debajo, como antes.
- Frontend: `ui/ReportDialog` (siempre montado: el aviso "Gracias. Revisaremos tu reporte." o "Ya reportaste este contenido" sigue tras cerrar), opción "Reportar" con `canReport` (`utils/permissions.js`) en el menú "⋯" del post, en cada comentario, en el menú "⋯" del perfil ("Reportar usuario") y en los mensajes ajenos del chat (al pasar el cursor o con pulsación larga). `ReportsContext` (contador de pendientes, solo Administrador) alimenta la insignia del menú (`NAV_BADGES.REPORTS`), la de la pestaña "Reportes" y la tarjeta del "Resumen".

### Avisos de moderación (advertencias y contenido eliminado)
Tabla (sintaxis dbdiagram.io), tal como está en `models/moderation_action.model.js`:
```
Enum moderation_type { warning  content_removed }

Table moderation_actions {
  id int [pk, increment]
  user_id int [not null]            // usuario que recibe el aviso
  moderator_id int [null]           // quien lo envía
  type moderation_type [not null]
  content_type varchar(50) [null]   // post, comment, marketplace_post, marketplace_comment, message, group_message, notice, user
  content_snapshot text [null]      // copia del contenido (porque puede haberse borrado)
  reason_category report_category [not null]   // mismas categorías que los reportes
  message varchar(500) [null]       // mensaje opcional del moderador
  report_id int [null]
  acknowledged_at timestamp [null]  // cuándo el usuario presionó "Entendido"
  created_at timestamp
  updated_at timestamp
  indexes { (user_id, acknowledged_at) }
}
Ref: moderation_actions.user_id > users.id [delete: cascade]
Ref: moderation_actions.moderator_id > users.id [delete: set null]
Ref: moderation_actions.report_id > reports.id [delete: set null]

// Imágenes del contenido de un aviso (posts y productos): se conservan aunque el contenido se borre
Table moderation_action_images {
  id int [pk, increment]
  moderation_action_id int [not null]
  image_id int [not null]
  created_at timestamp
  updated_at timestamp
  indexes { (moderation_action_id, image_id) [unique] }
}
Ref: moderation_action_images.moderation_action_id > moderation_actions.id [delete: cascade]
Ref: moderation_action_images.image_id > images.id [delete: cascade]
```
- `reason_category` usa los mismos valores que `report_category`, pero Sequelize crea su propio tipo enum por columna (`enum_moderation_actions_reason_category`).
- `notification_type` agrega `moderation_warning` y `content_removed` (`reference_id` = id de `moderation_actions`; `MODERATION_NOTIFICATION_TYPES`). Van con `actor_id = null`: la notificación no muestra ni a quien reportó ni al moderador.
- **Nunca se revela quién reportó.** Lo que ve el usuario (`formatOwnAction`) no trae `report_id`, `moderator` ni datos del reporte; el historial del administrador (`formatAdminAction`) agrega el moderador y el `report_id`, nunca quién reportó.
- Constantes en `libs/moderation.js` (`MODERATION_TYPES`, `MODERATION_CONTENT_TYPES`, que coinciden con `reports.target_type` más `notice`; `MAX_MODERATION_MESSAGE` = 500) y `readModeration(body, { required })`, que lee `reason_category` (una de `REPORT_CATEGORIES`; otra → 400) y `message` (con `trim`, máximo 500, vacío → `null`). La usan todos los controllers de borrado y `PATCH /admin/reports/:id`.
- `moderation.service.js`:
  - `createModerationAction({ userId, moderatorId, type, contentType, snapshot, reasonCategory, message, reportId }, { transaction })` es la **única** que crea avisos: guarda la fila y llama a `notify` (se emite después del commit).
  - `recordContentRemoval(moderator, { authorId, ownerId, contentType, snapshot }, moderation, { transaction })` es la **única** regla de "¿hay que avisar?". Se llama **antes** de borrar, dentro de la misma transacción. No hace nada si quien borra es el autor, o si es el dueño del post o producto donde está el comentario (`ownerId`). Si no, `reason_category` es obligatoria (400 "Indica el motivo (reason_category) para eliminar contenido de otro usuario") y crea `content_removed` para el autor con su snapshot.
  - `users.service` se carga diferido (`() => require(...)`) para evitar el ciclo users → posts → moderation → users.
- **Imágenes de los avisos** (`moderation_action_images`, modelo `moderation_action_image.model.js`; la crea `sync()`, sin `db:reset`):
  - `createModerationAction` recibe `imageIds` y crea sus filas **en la misma transacción** que el aviso (la de quien llama o una propia). `recordContentRemoval` recibe `imageIds` en el contenido.
  - Se guardan las de `post` (también de grupo) y `marketplace_post`, tomadas **antes** de borrar (`postImageIds` en `posts.service`, `productImageIds` en `marketplace.service`). Orden: aviso con sus imágenes → borrar el contenido → (después del commit) `deleteImagesIfUnused`. Aplica al borrado directo de un Administrador, al de un admin de grupo, a `delete_content` y a `warn` de los reportes (`targetImageIds` en `reports.service`; con `also_warn` se toman antes de borrar). Así una advertencia conserva las imágenes aunque después el autor borre su post.
  - `deleteImagesIfUnused` (`media.service`) **no** borra una imagen que esté en `moderation_action_images`.
  - `deleteModerationActions(where)` (`moderation.service`) borra avisos y después las imágenes que solo ellos conservaban (filas y archivos). Se usa antes de borrar a un usuario (`rejectUser`), porque el cascade de la BD no borra archivos.
  - Los avisos traen `images: [{ id, url }]` (en orden; una sola consulta para toda la lista con `loadImagesByAction`) en `GET /users/me/moderation`, `/pending`, `PATCH .../acknowledge` y `GET /admin/users/:id/moderation`. **Solo ahí**: no aparecen en el feed, los perfiles ni en ningún otro lugar.
- Funciones de borrado con `moderation = { reasonCategory, message, reportId }` como último argumento: `postsService.deletePost` (Administrador o admin del grupo), `deleteComment` de posts y del Marketplace (vía `libs/engagement.js`, con `config.moderation` y `config.commentContentType`), `marketplaceService.deleteProduct`, `noticesService.deleteNotice`, `chatService.deleteMessage` y `groupsService.deleteGroupMessage`. Los snapshots salen de `postSnapshot` (`posts.service`) y `productSnapshot` (`marketplace.service`), las mismas funciones que usan los reportes.
- Rutas de borrado con body opcional `{ reason_category, message }` (obligatorio el motivo si borra un moderador ajeno): `DELETE /posts/:id`, `DELETE /posts/comments/:commentId`, `DELETE /marketplace/:id`, `DELETE /marketplace/comments/:commentId`, `DELETE /notices/:id`. Los mensajes privados y de grupo no tienen ruta de borrado directo: solo se borran desde un reporte.
- Reportes (`PATCH /admin/reports/:id`): `warn` (nuevo) → `reason_category` obligatoria y `message` opcional; crea `warning` para `reported_user_id` con el `target_snapshot` del reporte y marca revisados todos los del mismo contenido, sin borrar nada. `delete_content` ahora también exige `reason_category` (y acepta `message`); el aviso `content_removed` lo crea la función de borrado de cada dominio con `reportId`. Con `also_warn: true` (solo en `delete_content`) se registra además una advertencia.
- Endpoints:
  - Usuario (`users.router`): `GET /users/me/moderation` → `{ actions }` (del más reciente al más antiguo), `GET /users/me/moderation/pending` → `{ actions }` (sin confirmar, del más antiguo al más nuevo) y `PATCH /users/me/moderation/:id/acknowledge` → `{ action }` (uno ajeno → 404).
  - Administrador (`admin.router`): `GET /admin/users` agrega `warnings_count` (subconsulta en la misma consulta) y `GET /admin/users/:id/moderation` → `{ actions }`.
- Frontend:
  - `ui/ModerationDialog` (reutilizable para moderadores): motivo (`CATEGORY_OPTIONS` de los reportes), mensaje opcional (máximo 500) y, con `alsoWarnOption`, la casilla "Enviar también una advertencia". `onConfirm({ reason_category, message, also_warn? })`.
  - `ui/DeleteContentDialog`: elige entre el `ConfirmDialog` de siempre y `ModerationDialog` según `moderating`, que sale de `isModeratorDelete(user, authorId, ownerId)` (`utils/permissions.js`, la misma regla que `recordContentRemoval`). Lo usan `PostCard` (también los admins del grupo), `CommentSection` (prop nueva `ownerId`: autor del post o vendedor), `ProductDetail` y `NoticeDetail`. Las funciones de la API de borrado reciben `moderation` y lo mandan como body del `DELETE` (`moderationBody` en `api/moderation.js`); `useFeed.deletePost(id, moderation)`.
  - `admin/ReportDetail`: "Enviar advertencia" (`warn`) y "Eliminar contenido" con `ModerationDialog` (motivo obligatorio y "Enviar también una advertencia"); las demás acciones siguen con `ConfirmDialog`. `adminApi.resolveReport(id, action, extra)`.
  - `moderation/ModerationNotices` (montado en `MainLayout`): pide `GET /users/me/moderation/pending` al entrar, al llegar por socket una notificación `moderation_warning` o `content_removed` y al reconectar. Si hay pendientes muestra un modal que **no se cierra** (ni Escape ni tocando fuera) hasta "Entendido"; uno tras otro, con "N avisos más". Texto con `moderationTitle` ("Recibiste una advertencia por: {motivo}" / "Se eliminó tu {tipo} por: {motivo}"), el mensaje del moderador, la copia del contenido recortada (`SNAPSHOT_PREVIEW_LENGTH`) y el aviso fijo "Si acumulas advertencias, tu cuenta puede ser suspendida".
  - `moderation/ModerationActionCard`: un aviso (lo usan el modal, la página y el historial del panel). Debajo de la copia, sus imágenes (`ActionImages`): en el modal (`compact`) un `ImageCarousel` pequeño (cuadrado, máximo 240 px); en la página y el historial, miniaturas de 80 px; las dos abren `ImageViewer`.
  - `ImageViewer` lleva `data-top-layer` (`TOP_LAYER_ATTRIBUTE` en `hooks/useClickOutside.js`): mientras está abierto, sus clics y su Escape no cierran el `Modal` (ni el menú) de abajo. Sirve para cualquier capa que se abra encima en un portal. Página `ModerationHistory` (`/avisos-moderacion`, `MODERATION_PATH`), enlazada desde "Avisos de moderación" del menú del usuario (`UserMenu`).
  - Panel: columna "Advertencias" en la tabla de usuarios (y en las tarjetas del celular) con `admin/UserModeration` → `WarningsButton` (ámbar con 1 o 2, rojo desde `WARNINGS_HIGHLIGHT` = 3) y `UserModerationModal` (historial con quién lo envió, el número de reporte y si el usuario ya lo confirmó).
  - `notificationText.js`: `moderation_warning` → "Recibiste una advertencia de moderación" y `content_removed` → "Se eliminó contenido tuyo", sin actor, con enlace a `/avisos-moderacion`. Constantes en `constants/moderation.js` y `MODERATION_NOTIFICATION_TYPES` en `constants/notifications.js`.

## Estado del proyecto

### Hecho
- Login, registro, roles y la ruta `/admin` protegida.
- Layout con menú según el rol, responsive.
- Feed con scroll infinito, likes, comentarios, edición y borrado.
- Niveles por rol, insignia "Oficial" y privacidad de cuenta.
- Imágenes en los posts, con visor.
- Perfil público `/u/:username` (avatar, bio, rol, fecha de registro, publicaciones visibles con scroll infinito), edición del perfil en modal (avatar, bio, fecha de nacimiento, privacidad) y búsqueda de usuarios en el Navbar.
  - Backend: dominio `users` (`/users/search`, `/users/:username`, `/users/:username/posts`, `PATCH /users/me`, `PUT|DELETE /users/me/avatar`). `getPosts(viewer, { authorId })` sirve al feed y al perfil con las mismas reglas.
  - Frontend: `useFeed(fetchPage)` y `PostList` sirven al feed y al perfil; `Modal` es la base de los modales.
- Amistades: enviar, aceptar, rechazar, cancelar y eliminar; aceptación automática; visibilidad del nivel Amigos en cuentas privadas.
  - Backend (dominio `users`): `GET /users/me/friends`, `GET /users/me/friend-requests?type=received|sent`, `GET /users/me/friend-requests/count`, `POST /users/:id/friend-request`, `POST /users/friend-requests/:requestId/accept`, `DELETE /users/friend-requests/:requestId`, `DELETE /users/:id/friend`. El perfil agrega `friends_count`, `friendship_status` y `request_id`.
  - Frontend: `FriendButton` (perfil y listas), página `/amigos` con 3 pestañas y `UserListItem`, `useCursorList` para listas paginadas que no son posts, `FriendRequestsContext` (contador del menú, montado en `MainLayout`) y `ui/CountBadge`. Opción "Amigos" del menú con `badge` (`NAV_BADGES`).
- Notificaciones en tiempo real (Socket.IO) por likes, comentarios, solicitudes de amistad y solicitudes aceptadas; contador de no leídas; marcar una o todas como leídas.
  - Backend: `libs/socket.js`, dominio `notifications` (modelo, service, controller, router) y `GET /posts/:id` (respeta `assertCanView`).
  - Frontend: `SocketContext` (`useSocket()`, dentro de `AuthProvider`, solo con sesión), `NotificationsContext` (estado único de la campana, la página, el aviso y el título; reutiliza `useCursorList`), `NotificationBell` (menú con las últimas 10), página `/notificaciones` con scroll infinito, `notifications/NotificationItem` y `NotificationToast`, `ui/Toast`, página `/posts/:id` (`PostDetail`, reutiliza `useFeed` y `PostCard` con `initialShowComments`). El contador de solicitudes de "Amigos" se actualiza por socket y `usePageTitle` antepone las no leídas: "(3) Feed | ...".
- Chat privado uno a uno en tiempo real: bandeja, historial, leídos/no leídos, "Visto", "escribiendo..." y contador en el menú.
  - Backend: dominio `chat` (modelos `conversation` y `message`, service, controller, router), `controller/chat.socket.js` (registrado desde `libs/socket.js`), `libs/chat.js` (regla y constantes). `runAfterCommit` vive en `libs/socket.js` y lo comparten notificaciones y chat.
  - Frontend: `ChatContext` (contador del menú con `NAV_BADGES.CHAT` y aviso `ChatToast` si no estás viendo esa conversación), página `/chat/:conversationId?` (dos paneles en escritorio, uno a la vez en celular; `MainLayout` le da todo el alto y más ancho), `chat/ConversationList`, `chat/ChatWindow` (scroll al final, carga de anteriores sin salto, botón "Nuevos mensajes"), `chat/MessageBubble`, `chat/MessageInput`, hook `useChatMessages`, `utils/chatDates.js` y botón `users/MessageButton` en el perfil.
- Panel de administración (`/admin`, solo `Administrador`): estadísticas, lista de usuarios con búsqueda, filtros y paginación por página, cambio de rol y suspender/reactivar en tiempo real.
  - Backend: dominio `admin` (`GET /admin/stats`, `GET /admin/users`, `PATCH /admin/users/:id/role`, `PATCH /admin/users/:id/status`; `authenticate` + `authorize` una sola vez en el router). Reglas en `assertCanManageUser` (a uno mismo → 400; último administrador activo → 409). `authenticate` y el socket leen el rol de la BD (el token viejo ya usa el rol nuevo). Al suspender: `account:suspended` y `disconnectUser` (`libs/socket.js`); al cambiar el rol: `account:role-changed`. Los posts, comentarios y `comments_count` de cuentas suspendidas no se ven (`buildVisibilityFilter`, `canView`, `getComments`). Constantes en `libs/admin.js`.
  - Frontend: `api/admin.js`, `constants/admin.js`, página `AdminPanel` (pestañas en `?tab=`), `admin/StatsTab` (tarjetas y desglose por rol), `admin/UsersTab` (tabla en escritorio, tarjetas en celular; `ConfirmDialog` antes de cada acción, errores y éxitos en `Toast`, solo se actualiza la fila), `admin/AdminUserActions` (`RoleSelect`, `StatusButton` con "Eres tú", `UserStatusBadge`), y reutilizables `ui/Tabs` (también en `/amigos`), `ui/Pagination` y `ui/StatCard`. `SocketContext` maneja los eventos de cuenta: suspendido → `logout(LOGOUT_REASONS.SUSPENDED)` y `/login` muestra el aviso; rol cambiado → `refreshUser()` (AuthContext) y aviso "Tu rol ahora es ...". `MainLayout` da más ancho a `/admin`.
- Reportes y moderación: reportar posts, comentarios, usuarios y mensajes; el Administrador los revisa en la pestaña "Reportes" del panel (descartar, revisar, eliminar contenido, suspender) y el contador de pendientes se actualiza en tiempo real.
  - Backend: dominio `reports` (`models/report.model.js`, `libs/reports.js`, service, controller y `reports.router.js` en `/reports`; las rutas del administrador se montan en `admin.router.js`). Se agregaron `getViewableComment` y `findPostToDelete` / `findCommentToDelete` (`posts.service`), `findParticipantMessage` y `deleteMessage` (`chat.service`) y `pending_reports` en `getStats`.
  - Frontend: `api/reports.js` y funciones de reportes en `api/admin.js`, `constants/reports.js`, `ui/ReportDialog`, `ReportsContext` (montado en `MainLayout`), `admin/ReportsTab` (filtros, tarjetas y paginación; tras una acción quita de la lista todos los reportes del mismo contenido y rellena la página), `admin/ReportDetail` (snapshot completo, "Ver contenido", acciones con `ConfirmDialog`; en los resueltos, quién y cuándo) y `admin/ReportBadges`. Reutilizables nuevos: `ui/DropdownMenu` (menú "⋯" del post y del perfil), `ui/FeedbackToast` (aviso con icono de éxito, error o info; también en `UsersTab`), `hooks/usePageQuery` (listas paginadas por página del panel: usuarios y reportes) y `Avatar` con tamaño `xs`.
- Noticias: avisos oficiales con prioridad, filtro, búsqueda y scroll infinito; los publican Administrador y Administrativo; las de prioridad alta notifican a todos y se destacan en el Feed.
  - Backend: dominio `notices` (`models/notice.model.js`, `libs/notices.js`, service, controller y `notices.router.js` en `/notices`). En `notifications.service`: `notifyMany`, `removeManyByReference` y `preview` en `formatNotification`. `escapeLike` se exporta desde `users.service`.
  - Frontend: `api/notices.js`, `constants/notices.js`, páginas `Notices` (`/noticias`, reemplaza la página vacía `News`; filtro por prioridad, buscador con `useDebounce`, la lista se vuelve a montar con `key` al cambiar un filtro) y `NoticeDetail` (`/noticias/:id`; editar y eliminar con `ConfirmDialog`; 404 → "Esta noticia no existe o fue eliminada"), y componentes `notices/NoticeCard` (con `NoticeCardSkeleton`), `notices/NoticePriorityBadge`, `notices/NoticeFormModal` (crear y editar; aviso de notificación al elegir Alta) y `notices/HighlightedNotice` (arriba del composer del Feed). `NotificationsContext` suma 1 si `unread_count` llega en `null` y resta `unread_removed` en los borrados masivos.
- Grupos / Equipos: grupos de Trabajo y de Clase, públicos o privados, con solicitudes de ingreso, admins (admin principal y admins), publicaciones y chat del grupo en tiempo real con no leídos, y el Administrador de la plataforma como moderador.
  - Backend: dominio `groups` (modelos `user_group`, `group_member` y `group_message`, `libs/groups.js`, service, controller y `groups.router.js` en `/groups`). Las publicaciones de grupo se manejan en `posts.service` / `posts.controller` (`getGroupPosts`, `createGroupPost`) y los reportes de `group_message` en `reports.service` (`findMemberMessage`, `deleteGroupMessage`). FK de `posts.group_id` (requirió `npm run db:reset`).
  - Frontend: `api/groups.js`, `constants/groups.js`, `GroupsContext` (contador del menú con `NAV_BADGES.GROUPS` y aviso "Ya no eres miembro de ..." con `group:removed`; `expectRemoval` evita el aviso cuando tú sales o lo borras), páginas `Groups` (`/equipos`, reemplaza la página vacía `Teams`; pestañas "Mis grupos" y "Descubrir", buscador y filtro por tipo) y `GroupPage` (`/equipos/:id`; encabezado, aviso de moderador, pestañas Publicaciones, Chat, Miembros y Calendario "Próximamente"), y componentes `groups/GroupCard`, `groups/GroupBadges`, `groups/GroupJoinButton`, `groups/CreateGroupModal` (crear y editar) y `groups/GroupMembers`.
  - Generalizados: `useFeed(fetchPage, { create })`, `PostComposer` (`showLevel`, `placeholder`), `PostCard` (`showGroup`, `canModerate`; "en {grupo}" junto al autor; con `post.can_interact === false` deshabilita el like y los comentarios en cualquier página), `PostList` (`cardProps`), `CommentSection` (`readOnly`), `useChatMessages(kind, chatId)` y `ChatWindow` (`kind` = `CHAT_KINDS.PRIVATE | GROUP`; en grupo, avatar y nombre del remitente en `MessageBubble`), `UserSearch` (`onSelect`, `placeholder`) y `DropdownMenu` (`icon`).
- Calendario: calendario personal (eventos escolares agregados, eventos de mis grupos y tareas), eventos escolares con categorías de colores, eventos de grupo con notificación a los miembros, tareas personales y administración de categorías.
  - Backend: dominio `calendar` (modelos `calendar_category`, `school_event` y `user_calendar`, `libs/calendar.js`, service, controller y `calendar.router.js` en `/calendar`). El seed crea las categorías iniciales. El tipo de notificación `event` lleva `preview` = `{ title, group, date }`.
  - Frontend: `api/calendar.js`, `constants/calendar.js`, `utils/calendarDates.js` (`today()` con `America/Mexico_City`, `addDays`, `formatDateLabel`, `formatItemWhen`; fechas siempre como texto), página `Calendar` (`/calendario?tab=&date=`, reemplaza la página vacía; pestañas "Mi calendario" con filtros guardados en `localStorage`, leyenda y "Próximos 7 días", "Calendario institucional" y "Categorías"), y componentes `calendar/CalendarView` (FullCalendar en español, semana en lunes, mes en escritorio y lista en celular, pide solo el rango visible; el `end` de los eventos de varios días se manda un día después porque es exclusivo; eventos en bloque sólido y tareas con borde y casilla; `ref.updateItem`), `calendar/EventDetailModal` (`onUpdated` opcional), `calendar/EventFormModal` (escolar y de grupo), `calendar/TaskFormModal` (con color), `calendar/UpcomingList`, `calendar/InstitutionalCalendar`, `calendar/CategoriesTab` (paleta de categorías), `calendar/ColorPicker`, hook `useCalendarColors`, `calendar/GroupCalendar` (pestaña "Calendario" de `GroupPage`) y `calendar/UpcomingEvents` ("Próximos eventos" en el Feed). Estilos de FullCalendar en `index.css`; `MainLayout` da más ancho a `/calendario`. Notificación `event`: "{actor} programó {título} en {grupo}" → `/calendario?date=…`.
- Marketplace: publicar productos con 1 a 4 imágenes, editar, marcar como vendido, borrar, explorar con búsqueda, categorías, rango de precio, orden y paginación, contactar al vendedor por el chat (aunque su cuenta sea privada), "Me interesa" con pestaña "Guardados", preguntas públicas al vendedor con notificaciones, y reportar productos y preguntas.
  - Backend: dominio `marketplace` (modelos `marketplace_category`, `marketplace_post` y `marketplace_image`, `libs/marketplace.js`, service, controller y `marketplace.router.js` en `/marketplace`); columnas `conversations.marketplace_post_id` y `from_marketplace` (requirió `npm run db:reset`); `canMessage` con `viaMarketplace`; `marketplace_post` en los reportes; `deleteImagesIfUnused` revisa `marketplace_images`; el seed crea las categorías.
  - Likes y preguntas: modelos `marketplace_like` y `marketplace_comment`; la lógica de likes y comentarios se extrajo de `posts.service` a `libs/engagement.js` (la usan posts y Marketplace); notificaciones `marketplace_like` y `marketplace_comment` con el título como `preview`.
  - Frontend: ver "Marketplace → Frontend" y "Me interesa y preguntas al vendedor".
- Correcciones (parte A):
  - Chat: las burbujas se veían amontonadas porque su `max-w-[80%]` se calculaba sobre un contenedor que medía lo mismo que el texto (el contenedor se encogía a su contenido). Ahora la fila ocupa todo el ancho, la columna mide máximo 75 % y la burbuja es `w-fit`. Los mensajes seguidos de la misma persona (mismo día, menos de `MESSAGE_GROUP_GAP_MS` = 5 min) se agrupan: menos espacio, "colita" solo en el último y, en grupos, el nombre en el primero y el avatar en el último (`isFirst` / `isLast` de `MessageBubble`).
  - Grupos: solo los admins publican (`can_post`).
  - `ui/ImageCarousel`: una imagen a la vez con `scroll-snap` (deslizar en celular), proporción de la primera imagen limitada entre 4:5 y 1.91:1 (o `ratio` fija), flechas solo con mouse (`pointer-fine`, se ocultan en los extremos), puntos, contador "2/4", ← → con el foco, `loading="lazy"` desde la segunda, clic → `ImageViewer`; props `fit`, `ratio`, `onIndexChange`, `ref.goTo(i)` y `children` encima.
  - Imágenes de más de 5 MB: compresión en el navegador (ver "Publicaciones").
- Respuestas a comentarios y menciones (parte B), en posts y Marketplace: `parent_id` en `comments` y `marketplace_comments` (requirió `npm run db:reset`), 4 tipos de notificación nuevos, `getReplies`, `extractMentions` y `commentRecipients` en `libs/engagement.js`; en el frontend, hilos y "Responder" en `CommentSection`, `ui/RichText`, autocompletado de menciones y los textos de las notificaciones.
- Filtros del Feed (Todos · Amigos · Oficial): `?filter=` en `GET /posts` (sin cambios en la BD), pestañas en el Feed con el filtro en la URL, `useFeed` con `filter` y `AbortController`, estados vacíos por filtro y aviso al publicar algo que no entra en el filtro activo. Ver "Publicaciones".
- Solo correos institucionales: `ALLOWED_EMAIL_DOMAINS`, `isAllowedEmail` en `libs/auth.js` (registro, "Crear usuario" del panel y seed), `GET /auth/config` y validación con texto de ayuda en Registro y "Crear usuario"; los tests usan `@uvaq.edu.mx`. Ver "Cuentas → Correos institucionales".
- Tema oscuro gris en todo el frontend (paleta en `src/index.css`, `bg-surface`, `bg-page`, `text-link`; ver "Estructura del frontend"). Sin cambios en el backend.
- Rediseño del login (TataNet): foto `/campus-uvaq.png` a pantalla completa con overlay azul (`.login-overlay`: marino casi opaco a la derecha que se aclara a ~30 % a la izquierda, más una sombra de abajo hacia arriba; en celular, parejo y más opaco), logo UVAQ en blanco arriba a la izquierda, "TataNet" grande (Fraunces con `SOFT` 100) con su descripción y el crédito de la foto abajo a la izquierda (en celular, arriba de la tarjeta) y tarjeta de vidrio a la derecha (`.login-glass`: blur 18px; sin `backdrop-filter`, marino al 85 %). Tokens propios en el `@theme` de `index.css` (`uvaq-navy`, `uvaq-gold` = único acento, `uvaq-gold-hover`, `font-display` Fraunces, `font-ui` Inter Tight, animaciones `photo-settle` y `form-rise` con `motion-safe`); fuentes de Google Fonts en `index.html`. El mismo diseño se usa en Login, Registro (`/registro`, también la pantalla "¡Cuenta creada!"), Recuperar (`/recuperar`), `ResetPassword` (`/recuperar/:token`: revisando, enlace no válido y contraseña nueva) y `ChangePassword` (`/cambiar-contrasena`; `ChangePasswordForm` recibe `variant="auth"` ahí y sigue con el tema de la app en el modal del perfil), con los componentes de `components/auth/`: `AuthScene` (foto, overlay, logo, "TataNet" y la tarjeta con `title` / `subtitle`; pone el título de la pestaña), `AuthField` (campo con `hint`, error ligado con `aria-describedby` y, con `type="password"`, el botón de mostrar u ocultar), `AuthControls` (`AuthSubmitButton` con spinner y `AuthNotice`) y `authStyles.js` (clases del botón dorado, los enlaces y el foco). Se borró `AuthCard` (ya no lo usaba nadie); `FormField` y `SubmitButton` siguen en el panel y el modal del perfil. La lógica no cambió.
- Eventos de grupo: los crea cualquier admin del grupo (también un Alumno) y el Administrador de la plataforma; un miembro normal no, aunque sea Docente o Administrativo. Se quitó `EVENT_CREATOR_ROLES` (`can_create_events = is_admin || is_platform_admin`). Sin cambios en la BD.
- Calendario institucional: **Descargar / Imprimir** el mes visible como hoja carta horizontal (vista sin el layout, cuadrícula propia, leyenda completa, lista detallada y estilos `@media print`). Sin cambios en el backend. Ver "Calendario → Calendario institucional".
- Publicar desde el perfil propio (todos los roles, sin cambios en el backend): en `/u/:username` con `is_me`, `ProfilePosts` muestra el mismo `PostComposer` del Feed arriba de "Publicaciones" (`POST /posts`, con selector de nivel); el post entra arriba de la lista y sube `posts_count` sin recargar.
- Transiciones suaves al cargar (sin cambios en el backend): `ui/DelayedSkeleton` (los skeletons esperan 250 ms invisibles ocupando su lugar; si los datos llegan antes, nunca se ven) en `PostList`, el perfil y las pestañas de Deportes; el contenido entra con `motion-safe:animate-fade-in` (`--animate-fade-in` en `index.css`, sin `both` para no dejar capas que tapen menús o modales); el atenuado mientras se recarga empieza a los 150 ms (`delay-150`). Al cambiar de filtro en el Feed, `useFeed` deja los posts anteriores atenuados (`refreshing`) hasta que la primera página nueva los reemplaza. El aviso importante y "Próximos eventos" del Feed crecen con `.reveal` en lugar de empujar todo de golpe. `scrollbar-gutter: stable` en `html` (la barra de Windows ya no mueve el contenido). En la cuadrícula de canchas: líneas entre horas visibles también en las horas pasadas (`border-gray-200`), apartados en un azul apagado (`court-booked`) y los que ya terminaron en azul grisáceo (`court-past`), con su entrada en la leyenda.
- Deportes: el propósito ya no se muestra (cortado) en los bloques de la cuadrícula; se ve al tocar el bloque (`ReservationBlockModal` para los ajenos).
- Deportes: los apartados de los responsables (Administrador y Administrativo) quedan aprobados al crearlos, sin solicitud (ver "Deportes → Solicitudes").
- Correcciones de Deportes: detalle de una solicitud (`GET /sports/reservations/:id` con las que chocan para los responsables, `ReservationDetailModal`), avatar y enlace al perfil del solicitante (`RequesterLink`), domingos cerrados (`COURT_DAYS`), hora de inicio obligatoria en los partidos (`game_time NOT NULL`, requiere `npm run db:reset`), sin parpadeo al cambiar de deporte o de cancha y la leyenda arriba de la cuadrícula.
- **Identidad — backend** (requirió `npm run db:reset`: `users.full_name`): nombre completo obligatorio, username generado del correo (con sufijo si ya existe), `PATCH /admin/users/:id/name`, perfil sin cambios de identidad, `full_name` en todos los formatos y `email` en el perfil público, búsqueda sin acentos con `unaccent` (también en el panel), menciones en minúsculas, `ADMIN_FULL_NAME` en el seed y `.env.example`. Pruebas en `test-auth.js` y `test-users.js`; `test-helpers.createUser` registra con `full_name`. No existe el seed de demostración ni `DEMO.md`: la regla de sus correos quedó anotada en "Seeds".
  - Frontend: `ui/UserName` (nombre completo + `@usuario`) en toda la app, `displayName` en los textos, registro y "Crear usuario" con nombre completo y vista previa del usuario, perfil con correo, datos de la cuenta de solo lectura en editar perfil, "Corregir nombre" en el panel y el buscador por nombre, usuario o correo. Revisado con Chrome headless.
- Resultados de partidos y avisos de moderación (requirió `npm run db:reset`: tabla `moderation_actions` y 2 valores nuevos en `notification_type`):
  - Deportes: el marcador solo se carga si el partido ya se jugó o es hoy; se pueden crear partidos pasados con su marcador; "Próximos" = programados desde hoy y "Resultados" = terminados, cancelados y programados pasados (`result_pending`). Casos nuevos en `test-sports.js`.
  - Moderación: dominio `moderation` (`libs/moderation.js`, `models/moderation_action.model.js`, `service/moderation.service.js`, `controller/moderation.controller.js`; rutas en `users.router` y `admin.router`), acción `warn` en los reportes, motivo obligatorio al borrar contenido ajeno como moderador (también como admin de grupo) y `warnings_count` en la lista del panel. Pruebas nuevas en `test-reports.js`; `test-posts`, `test-notices`, `test-groups` y `test-marketplace` mandan el motivo. Ver "Avisos de moderación".
  - Frontend: "Resultado pendiente", "Cargar resultado" solo con fecha pasada o de hoy y el marcador en `GameFormModal` con una fecha pasada; `ModerationDialog` y `DeleteContentDialog` en todos los borrados de contenido ajeno, "Enviar advertencia" en los reportes, el aviso con "Entendido", la página `/avisos-moderacion` y la columna "Advertencias" del panel. Revisado con Chrome headless (capturas fuera del repositorio).
- Deportes (paso 18), **Parte 1: backend**: dominio `sports` (modelos `court`, `sports_game` y `court_reservation`, `libs/sports.js`, service, controller y `sports.router.js` en `/sports`), 3 tipos de notificación nuevos (requirió `npm run db:reset`), canchas en el seed, `currentTime()` en `libs/calendar.js` y `test-sports.js`. **Parte 2: frontend**: página `/deportes` con Partidos, Canchas (cuadrícula semanal), Mis apartados y Solicitudes (con gestión de canchas), insignia del menú con `SportsContext` y los textos de las 3 notificaciones (ver "Deportes → Frontend"). **Parte 3**: `court_reservations.game_id` (requirió `npm run db:reset`), apartado automático de los partidos con cancha y hora, y los apartados aprobados en el calendario personal (`kind: 'reservation'`, `RESERVATION_COLOR`).
- Deportes: **lugar del partido (UVAQ o externo)** y apartado automático con hora de fin (requirió `npm run db:reset`: `sports_games.venue_type` y `end_time`; `court_reservations.sports_game_id` → `game_id`). Backend: `VENUE_TYPES`, `normalizeVenue`, `assertCourtSlot` (la misma validación de las solicitudes, de 1 a 6 horas para los partidos), `venue_label`, el 409 con el horario y el propósito que choca, "Horario ocupado por un partido oficial" y liberar el apartado futuro de un partido que se mueve al pasado; casos nuevos en `test-sports.js`. Frontend: "¿Dónde se juega?" con el indicador de disponibilidad en `GameFormModal`, `venue_label` con icono en `GameCard`, `GameDetailModal` (`?partido=:id`), los partidos en violeta con trofeo en la cuadrícula y `GameLink` en las listas y los detalles. Ver "Deportes".
- Deportes: **los partidos oficiales le ganan el horario a los apartados de Alumnos y Docentes** (requirió `npm run db:reset`: tipo de notificación `court_cancelled_by_game`). Al crear o editar un partido en cancha, sus apartados aprobados que chocan se cancelan con "Cancelado por un partido oficial. Lo sentimos" y se les avisa; los de otro partido o de un responsable siguen dando 409 (`canGameOverride`, `cancelForGame`). `GameFormModal` avisa antes de guardar qué apartados se cancelarán. Casos nuevos en `test-sports.js`.
- Cuentas (parte C): aprobación de cuentas, usuarios creados por el Administrador con contraseña temporal, cambio obligatorio, recuperar contraseña y cerrar sesiones al cambiarla, todo con **correos simulados** (`libs/mailer.js`, tabla `simulated_emails`, pestaña "Correos simulados"); columnas nuevas en `users` (requirió `npm run db:reset`) y `test-auth.js`.
- Correcciones de la revisión general: ids más grandes que un `integer` → 400 (antes 500), body de más de 100 KB → 413 (antes 500), rutas inexistentes de `/api` → 404 en JSON, `deleteImagesIfUnused` sin consultas simultáneas en la transacción (advertencia de `pg`), usernames únicos sin distinguir mayúsculas, límite de intentos fallidos del login y límite de 5 registros por hora por IP. Pruebas nuevas en `test-auth.js`. Sin cambios en la BD.
- `npm run db:reset` (solo `NODE_ENV=development`) y scripts de prueba `npm run test:posts` / `npm run test:users` / `npm run test:friends` / `npm run test:notifications` / `npm run test:chat` / `npm run test:admin` / `npm run test:reports` / `npm run test:notices` / `npm run test:groups` / `npm run test:calendar` / `npm run test:marketplace` / `npm run test:auth` / `npm run test:sports` (con `test-helpers.js`, cuyo `createUser` registra y aprueba la cuenta en la BD; de `test:notifications` a `test:calendar` usan `socket.io-client`).

- **Imágenes en los avisos de moderación** (tabla nueva `moderation_action_images`, la crea `sync()`): el aviso conserva las imágenes del post o producto aunque se borre (`deleteImagesIfUnused` no borra las que usa un aviso; `deleteModerationActions` limpia al borrar avisos), `images` en las respuestas de los avisos y `ActionImages` en el modal, la página `/avisos-moderacion` y el historial del panel. `useClickOutside` ignora las capas superiores (`data-top-layer`, `ImageViewer`). Pruebas nuevas en `test-reports.js` y `test-marketplace.js` (al borrar como moderador, los archivos ahora se conservan; al borrar lo tuyo, se borran). Ver "Avisos de moderación".
- **Vista de moderación del contenido reportado** (sin cambios en la BD): `GET /admin/reports/:id/content` (contenido actual sin las reglas de visibilidad, solo lo reportado y de solo lectura; `{ exists: false }` si se borró) y la sección "Contenido reportado" del detalle del reporte (`admin/ReportedContent`, `PostCard` con `moderationView`). Pruebas nuevas en `test-reports.js` (post de nivel Amigos de una cuenta privada con 2 imágenes: 404 en `/posts/:id` y visible en la vista de moderación; 403 para un no administrador; 404 sobre el propio administrador). Ver "Reportes y moderación".
- **Rediseño de la interfaz, fase 1** (solo frontend; sin cambios en la lógica ni en el backend): sistema de diseño en `index.css` + `frontend/DESIGN.md`; layout a todo el ancho con sidebar de vidrio fijo y colapsable (`SIDEBAR_COLLAPSED_KEY`; de md a lg siempre colapsado), píldora activa con la barra del acento de la sección que se desliza (framer-motion), barra superior de vidrio con buscador ⌘K / Ctrl K, barra de navegación inferior en celular (`layout/MobileNav`, opciones con `mobile: true` y "Más"); `NAV_ITEMS` con `accent` y `getSectionAccent`; `hooks/useMediaQuery` y `hooks/useNavBadges`; `ui/Tabs` ahora es un `SegmentedControl` (afecta a todas las pestañas); `Modal` con fondo desenfocado y entrada con escala; `Toast` de vidrio; `APP_NAME` = "TataNet". Feed en dos columnas con widgets (`components/feed/`: `RecentNoticesWidget`, `FriendsWidget`, `QuickLinksWidget`, más el aviso importante en dorado y los próximos eventos). Revisado con Chrome headless (1920, 1366, tablet y celular).
  - **Fase 2** (solo frontend): Calendario (`CalendarView` con encabezado propio: fecha de hoy, mes y rango, buscador por título sobre lo ya cargado, ← Hoy →, Mes · Semana · Día · Lista con `dayGridWeek`/`dayGridDay`, `actions`; cuadrícula que llena el alto, eventos como chips tenues y tareas con borde punteado; "Mostrar" y "Próximos 7 días" en una columna lateral), Marketplace (cuadrícula auto-fill, tarjeta nueva, "Vender algo" y "Contactar al vendedor" en ámbar, detalle centrado) y Noticias (cuadrícula con la más reciente en grande, tarjeta de fecha en cian, prioridad alta con barra roja; detalle de lectura). Nuevos: `ui/FilterChip`, `ui/fieldStyles.js` (los modales de evento, tarea, categorías, producto y noticia comparten `FORM_INPUT_CLASS`), `formatShortMonth` / `formatRangeLabel` en `utils/calendarDates.js`, breakpoint `3xl`; `PRIORITY_OPTIONS` usa `bar` en lugar de `card`; `Switch` con el interruptor blanco visible. Revisado con Chrome headless (la cuadrícula del Marketplace con productos de muestra interceptados en el navegador, sin tocar la BD).
  - **Fase 3** (solo frontend): barrido de clases viejas a los tokens en todo el frontend (menos el login y la hoja impresa: bordes, radios, sombras, hovers, avisos de error, "Reintentar", estados vacíos con el ícono del acento y sin etiquetas en MAYÚSCULAS). Equipos (cuadrícula con el color de cada grupo `groupAccent` y `GroupAvatar`; "Crear grupo" y "Unirse" en violeta; encabezado del grupo con su color), Deportes (`styles.js` desde los tokens, color por equipo `teamColor`, "Nuevo partido" en naranja, cuadrícula de canchas más ligera), Mensajes (una tarjeta a todo el alto, conversación activa en rosa), Amigos (cuadrícula, `UserListItem variant="card"`), Mi perfil (dos columnas con la tarjeta del perfil fija) y Panel (métricas con variación y bento; `StatCard` nuevo). Anchos por página en `MainLayout` (ver DESIGN.md → Layout). Revisado con Chrome headless (Mensajes con conversaciones de muestra interceptadas en el navegador, sin tocar la BD).
  - El rediseño quedó completo (fases 1 a 3). Si Vite en desarrollo sirve una versión vieja de un archivo (pasó una vez al editar en dos pasos), basta con guardarlo de nuevo.
  - TODO: "Amigos sugeridos" en el Feed necesita un endpoint de sugerencias; por ahora el widget muestra tus amigos y el aviso de solicitudes nuevas (no se pide la lista de recibidas porque ese endpoint las marca como leídas).
- **Preparación del despliegue en regi-server** (sin cambios en la BD): el backend sirve el frontend compilado con `SERVE_FRONTEND=true`, URLs relativas en el frontend (`.env.production`), `trust proxy`, `helmet` con CSP, `express-rate-limit` general en `/api/auth` (producción), `GET /api/health`, validación de las variables de producción (`libs/env.js`), `unaccent` al arrancar con el comando exacto si faltan permisos, `.env` cargado siempre desde `backend/`, `package.json` de la raíz (`build`, `start`, `deploy`), `ecosystem.config.cjs` y la guía `DEPLOY-SERVER.md`. Revisión Windows/Linux sin problemas. Ver "Despliegue (regi-server)".

### Despliegue (regi-server)

**Decisión (28 de noviembre):** el proyecto se despliega en el servidor propio **regi-server** (Ubuntu Server con Node.js 22, PM2, PostgreSQL y Tailscale Funnel). **Ya no se usan Render, Vercel ni Cloudinary.** La guía para principiantes, con todos los comandos, está en `DEPLOY-SERVER.md`.

**Arquitectura**
- **Un solo proceso Node** (PM2, app `tatanet`) en el puerto **4000**: Express sirve la API en `/api`, Socket.IO en `/socket.io`, las imágenes en `/uploads` y, con `SERVE_FRONTEND=true`, **también el frontend compilado** (`frontend/dist`). Todo en el mismo origen: sin CORS.
- **Tailscale Funnel** publica el puerto 4000 con HTTPS en la dirección principal `https://regi-server.tail25aba8.ts.net/` (`sudo tailscale funnel --bg --https=443 4000`).
- **En el mismo servidor vive otro proyecto en producción: el Reproductor de Música** (`~/Reproductor-de-Musica`, PM2, puerto 3000, base `reproductor`). Se movió a `https://regi-server.tail25aba8.ts.net:8443/` (`--https=8443 3000`) y **no debe dejar de funcionar**: nunca usar `pm2 restart all` / `delete all`, ni tocar el puerto 3000 ni su base. Si guarda URLs absolutas, llevan `:8443`.
- Servidor: Ubuntu Server 26.04 LTS, Node.js 22, zona horaria `America/Mexico_City` (`timedatectl`), sin swap (si `npm run build` se queda sin memoria, 2 GB de swap: `DEPLOY-SERVER.md` paso 6).
- **PostgreSQL local**, base `tatanet` (dueño: el usuario `regi`, creada con `sudo -u postgres createdb -O regi tatanet`). La extensión `unaccent` la activa el superusuario una vez. La base empieza **limpia** (solo `npm run seed`); el futuro `npm run seed:demo -- --allow-production` (todavía no existe) solo agregará datos de demostración sin borrar nada.
- **Respaldos:** `~/tatanet-backups/backup.sh` con `cron` diario a las 3:00 (`pg_dump -Fc` de `tatanet` + `tar` de `backend/uploads/`, conserva los últimos 7).
- **Imágenes** en `backend/uploads/` (driver local de `libs/storage.js`, el mismo de desarrollo). **Correos simulados**, como siempre.
- Esquema con `sync()` + `npm run seed` (sin migraciones por ahora: ver la deuda técnica).

**Código de producción** (backend)
- `libs/env.js`: **único** lugar que carga el `.env` (siempre `backend/.env`, sin importar la carpeta desde donde se arranque; `dotenv` no pisa lo que pongan PM2 o la terminal). `assertProductionEnv()` (lo primero de `server.js`) se detiene con la lista de lo que falta si `NODE_ENV=production` y falta alguna de `DB_*`, `JWT_SECRET` (mínimo 32 caracteres y distinto al de ejemplo), `PUBLIC_URL` / `FRONTEND_URL` (URLs completas) o `ADMIN_EMAIL` / `ADMIN_FULL_NAME` / `ADMIN_PASSWORD`. También `envFlag` e `isProduction`. `sequelize.js`, `seed.js` y `reset.js` lo usan en lugar de `dotenv.config()`.
- `libs/security.js`: `securityHeaders()` = `helmet` con CSP (imágenes de `'self'`, `data:`, `blob:` y `PUBLIC_URL`; conexiones a `'self'` y al `ws(s)://` de `PUBLIC_URL`; estilos con `'unsafe-inline'` y Google Fonts; `upgrade-insecure-requests` solo si `PUBLIC_URL` es https) y `Cross-Origin-Resource-Policy: same-site` (en desarrollo el 5173 carga imágenes del 3000). `authRateLimit()` = `express-rate-limit` general sobre todo `/api/auth` (100 cada 15 min por IP), **solo en producción**; los límites finos de login, registro y "olvidé mi contraseña" siguen en `libs/rateLimit.js`.
- `server.js`: `app.set('trust proxy', 1)` (Funnel es el proxy: `req.ip` = la IP real), `helmet`, `cors`, `json`, `/uploads`, `/api`, el frontend (si `SERVE_FRONTEND=true`) y al final `errorHandler`. Sin `SERVE_FRONTEND`, `/` responde el texto de siempre. Al arrancar, en cualquier entorno, `ensureExtensions()`.
- `libs/frontend.js`: `serveFrontend(app)` con `express.static` sobre `FRONTEND_DIST_PATH` (absoluta o relativa a `backend/`; por defecto `../frontend/dist`). Caché: `assets/` 1 año `immutable` (llevan hash), `index.html` `no-cache`, lo demás de `public/` 1 día. Fallback de la SPA (GET/HEAD) → `index.html`, **nunca** para `/api`, `/socket.io` ni `/uploads` (ni `/assets/` inexistentes): así una ruta `/api` inexistente sigue siendo 404 en JSON. Si falta `dist/index.html`, el servidor no arranca y dice que se corra `npm run build`.
- `ensureExtensions()` (`libs/seed.js`): si `unaccent` ya existe no hace nada; si no, la crea; sin permisos (`42501`) lanza un error con el comando exacto: `sudo -u postgres psql -d tatanet -c "CREATE EXTENSION IF NOT EXISTS unaccent;"`.
- `GET /api/health` (público; `health.router` → `health.controller` → `health.service`): `SELECT 1` con 3 s de límite → 200 `{ status: 'ok' }` o 503 `{ status: 'error', message }`.

**Frontend**
- `api/axios.js`: `baseURL = VITE_API_URL || '/api'`. `SocketContext`: `io(VITE_SOCKET_URL || window.location.origin)`.
- `frontend/.env.production` (se sube a git: no tiene secretos): `VITE_API_URL=/api` y `VITE_SOCKET_URL=` vacío. En desarrollo sigue `.env` con `localhost:3000`.

**Scripts y PM2** (raíz del proyecto)
- `package.json` de la raíz: `npm run build` (`npm ci` del frontend con `--include=dev`, porque Vite es devDependency, y `vite build`), `npm start` (arranca `backend/server.js` con `NODE_ENV=production`; funciona igual en Windows y Linux) y `npm run deploy` (`git pull --ff-only`, `npm ci --prefix backend --omit=dev`, `npm run build`, `pm2 startOrReload ecosystem.config.cjs --update-env` y `pm2 save`; solo para el servidor).
- `ecosystem.config.cjs`: app `tatanet`, `cwd` en `backend/`, `NODE_ENV=production`, `SERVE_FRONTEND=true`, **una sola instancia** (Socket.IO y los límites viven en memoria), `autorestart`, `max_memory_restart: '500M'` y reinicios con espera creciente.
- `backend/.env.example` tiene la sección de producción comentada (puerto 4000, `SERVE_FRONTEND=true`, `PUBLIC_URL` = `FRONTEND_URL` = `CORS_ORIGIN` = `https://regi-server.tail25aba8.ts.net`).
- `.gitignore` en la raíz (respaldo de `node_modules/`, `dist/`, `uploads/`, `.env*` salvo `.env.example` y `.env.production`, y los respaldos de la BD).

**Windows vs. Linux** (revisado al preparar el despliegue): los 1455 `import`/`require` relativos del backend y el frontend coinciden exactamente en mayúsculas y minúsculas con sus archivos, y no hay rutas escritas con `\` (todas usan `path.join`). Los `package-lock.json` traen los binarios de Linux de `sharp`, Rolldown (Vite), Tailwind y lightningcss. Al agregar archivos nuevos hay que cuidar el caso exacto: en Linux `./PostCard` no encuentra `postcard.jsx`.

**Verificado en local** (modo producción en `http://localhost:4000`, con `SERVE_FRONTEND=true`): login, recargar en `/feed`, `/u/:username`, `/chat` y `/calendario`, `/api/...` inexistente → 404 JSON, imágenes en `/uploads`, notificaciones y chat por socket en el mismo origen, y sin errores de consola ni de CSP en Chrome headless.

### Orden de los siguientes pasos
Decisión: **terminar todos los módulos antes del despliegue**. En desarrollo se sigue con `sync()` y `npm run db:reset`; en producción, `sync()` + seed.
1. ~~Noticias~~ ✅
2. ~~Grupos / Equipos~~ ✅
3. ~~Calendario~~ ✅
4. ~~Marketplace~~ ✅ (con likes "Me interesa" y preguntas al vendedor)
4b. ~~**Paso 18: Deportes**~~ ✅ (último módulo antes del despliegue), con la Parte 3 (apartado automático de los partidos y apartados en el calendario personal).
5. ~~**28 de noviembre:** preparar el despliegue~~ ✅ en regi-server (servidor propio; sin Render, Vercel ni Cloudinary; sin migraciones por ahora). ← siguiente: seguir `DEPLOY-SERVER.md` en el servidor.
6. Margen, datos de demostración (con **dos** administradores) y presentación (recuperar contraseña ✅, hecho con correos simulados)

### Deuda técnica conocida
- El rate limit de `forgot-password` y del login (y el general de `/api/auth` en producción) vive en memoria (se reinicia con el servidor; por eso PM2 corre una sola instancia). `app.set('trust proxy', 1)` ya está activo (Tailscale Funnel). Solo con `NODE_ENV=development`, la cabecera `X-Test-Rate-Key` reemplaza a la IP (la usa `test-auth.js`).
- Los correos simulados se acumulan (no se borran solos); los de un usuario borrado quedan con `user_id = null`.
- La lista de cuentas pendientes no se recarga sola: la insignia sí se actualiza en tiempo real, la tabla al cambiar de filtro o de página.
- Abrir desde el panel el enlace de un correo de recuperación con la sesión del administrador lleva al Feed (`PublicRoute`); hay que abrirlo en una ventana sin sesión.
- Si una sesión se cierra porque cambió la contraseña en otro dispositivo, el login no explica el motivo (el interceptor de axios recarga en `/login`).
- Las respuestas y menciones no se actualizan en tiempo real: se ven al volver a abrir los comentarios (sí llega la notificación).
- Varias personas detrás de la misma red (p. ej. el wifi de la escuela) pueden compartir IP: el límite de 5 registros por hora es para todas juntas. Si estorba en la presentación, se sube `REGISTER_LIMIT.max`.
- Dos registros exactamente simultáneos que generan el mismo username (mismo nombre antes de la `@` en dos dominios) chocan con el índice `UNIQUE` y responden 500; el sufijo `-2` solo se calcula si el otro ya existe.
- Incluir `CREATE EXTENSION IF NOT EXISTS unaccent` en la migración inicial (hoy lo hace `ensureExtensions` en el seed y al arrancar; en el servidor la activa el superusuario una vez).
- Al borrar un usuario se borran sus filas de `images`, pero no sus archivos (salvo los que solo conservaban sus avisos de moderación, que limpia `deleteModerationActions` en `rejectUser`).
- Las imágenes de un aviso se guardan aunque el contenido no se borre (advertencias): mientras exista el aviso, esas imágenes no se borran del disco, ni aunque el autor borre su post.
- Reemplazar `sync()` por migraciones (`alter: true` no funciona con estos modelos). **Producción también usa `sync()`**: un cambio de columnas en una tabla existente hay que aplicarlo a mano en el servidor (con SQL) hasta que existan migraciones; `db:reset` nunca en el servidor.
- Las imágenes viven en el disco de regi-server: entran en los respaldos (`DEPLOY-SERVER.md` → Respaldos) junto con la base de datos.
- El bundle del frontend pesa ~1.2 MB sin comprimir (un solo archivo); `React.lazy` en las páginas pesadas (Calendario) lo reduciría.
- TODOs en el código: texto del tipo de notificación `message` en `utils/notificationText.js` (los mensajes del chat no crean notificaciones) y `MESSAGE` en `libs/notificationTypes.js`.
- Borrar una pregunta del Marketplace no borra su aviso `marketplace_comment` (`reference_id` es el producto), igual que en los comentarios de los posts.
- Las preguntas del Marketplace y el contador de "Me interesa" no se actualizan en tiempo real: se ven al volver a abrir el producto (sí llega la notificación al vendedor).
- Una conversación que ya tenía un producto conserva el primero aunque se contacte al mismo vendedor por otro (la barra del chat muestra el primero).
- Las imágenes de un producto no se pueden cambiar después de publicarlo (regla acordada); para cambiarlas hay que borrarlo y publicarlo de nuevo.
- La lista del Marketplace no se actualiza en tiempo real: un producto nuevo o vendido se ve al volver a cargar la página.
- El índice único de `reports` impide volver a reportar lo mismo aunque el reporte anterior ya se haya resuelto (por ejemplo, a un usuario que reincide).
- Borrar un mensaje desde un reporte no cambia `updated_at` de la conversación (la bandeja no se reordena).
- La lista de reportes no se recarga sola con `report:new`: el botón "Actualizar" cambia a "Hay reportes nuevos · Mostrar" (solo con el filtro de pendientes y sin otros filtros).
- Borrar un comentario no borra sus avisos `comment`, `comment_reply` ni `mention` (`reference_id` es el post, no el comentario).
- Si un usuario suspendido no recibió `account:suspended` (sin conexión en ese momento), su pestaña sigue abierta y la API le responde 403 "Cuenta suspendida" hasta que recargue (el interceptor de axios solo cierra la sesión con 401).
- El aviso de cambio de rol también usa la misma esquina que los otros avisos flotantes.
- El aviso flotante de notificaciones y el del chat usan la misma esquina: si llegan los dos a la vez, uno tapa al otro.
- `message:new` no trae el username del remitente: `ChatContext` lo toma de las conversaciones ya cargadas o lo pide una vez con `GET /chat/conversations/:id`.
- `notification:removed` no trae el tipo: `FriendRequestsContext` vuelve a pedir su contador con cualquier aviso quitado.
- No se puede borrar un usuario que publicó noticias (`notices.user_id` es `RESTRICT`); los scripts de prueba borran antes sus noticias.
- Con los avisos masivos (`unread_count: null`) el contador del frontend se calcula sumando y restando; si se desfasa, se corrige con el siguiente evento que traiga el número real o al recargar.
- El aviso destacado del Feed no se actualiza en tiempo real: aparece al volver a entrar al Feed.
- Los usernames `me` y `search` están reservados (chocarían con las rutas de `/users`): un correo `me@…` o `search@…` no puede crear cuenta.
- No se puede borrar un usuario que creó grupos (`user_groups.created_by` es `RESTRICT`); `test-groups.js` borra antes sus grupos.
- Tampoco uno que creó eventos o categorías del calendario (`created_by` es `RESTRICT`); `test-calendar.js` los borra antes.
- FullCalendar hizo crecer el bundle del frontend (~850 kB sin comprimir): se podría cargar `/calendario` con `React.lazy` antes de desplegar.
- El calendario no se actualiza en tiempo real: un evento de grupo nuevo aparece al volver a cargar el calendario (sí llega la notificación).
- Un evento de varios días con hora se pinta como barra de todo el día; la hora se ve en el detalle.
- Los permisos de un grupo no se actualizan en tiempo real (ej. si te nombran admin): se ven al volver a entrar al grupo.
- La lista de miembros de un grupo no tiene paginación (pensada para grupos de pocas decenas).
- El aviso de `group:removed` usa la misma esquina que los otros avisos flotantes.
- Deportes: la cuadrícula de una cancha no se actualiza en tiempo real (un apartado que aprueban mientras la ves aparece al cambiar de semana o recargar). Si un responsable cancela un apartado ajeno, el solicitante no recibe aviso (no hay tipo de notificación; `TODO` en `sports.service`).
- El indicador de disponibilidad de `GameFormModal` pide las solicitudes pendientes de la cancha por página (`GET /sports/reservations` no filtra por fecha) hasta pasar el día elegido; si llegan a ser muchas, conviene un filtro `date` en el backend.
- El detalle del partido (`GameDetailModal`) es de solo lectura: se edita desde la tarjeta de la lista.
- `sports_games.game_time` pasó a `NOT NULL`: hace falta `npm run db:reset` para que la columna cambie en una BD que ya existía (`sync()` no la modifica; mientras tanto la app ya valida la hora).
- No hay pruebas de interfaz automatizadas (Playwright no está instalado): los cambios visuales de Deportes se revisan a mano. La vista de impresión del calendario se revisó generando el PDF con Chrome headless (`Page.printToPDF`), con un script fuera del repositorio.
- La vista de impresión pide el detalle de cada evento del mes solo para tener la descripción (`GET /calendar/events` no la trae). Si un mes llega a tener muchos eventos, conviene agregar `description` a la lista del backend.
- En la leyenda impresa, "Sin categoría" usa el mismo color que la primera categoría (`DEFAULT_CATEGORY_COLOR`); se distinguen por la etiqueta (S/C).
- Un partido que ya pasó sin cargar el resultado conserva su apartado como historial; si se edita para una fecha futura, el apartado se mueve.

## Cómo trabajar conmigo
- Estoy aprendiendo: explica brevemente qué hace cada archivo nuevo.
- Código (archivos, funciones, variables) en **inglés**; textos de la interfaz y mensajes de error en **español**.
- Trabaja por partes: backend primero, luego frontend. En cada **ALTO**, detente, dame un resumen y espera mi confirmación.
- No implementes módulos que no se hayan pedido; deja un `TODO` donde se conectarán.
- No modifiques el backend durante una tarea de frontend (ni al revés) sin preguntarme.
- Si hay una decisión importante o algo no está claro, pregúntame antes de continuar.
- Al terminar cada paso: corre `npm run lint` y los scripts de prueba (`npm run test:posts`, etc.), dime qué archivos cambiaste y haz commit con un mensaje descriptivo.
- **Al terminar cada paso, actualiza la sección "Estado del proyecto" de este archivo.**


### Requisitos del proyecto: Red Social Institucional

Úsalos para ordenar los siguientes pasos. Las prioridades son: P1 = núcleo indispensable, P2 = importante, P3 = deseable si hay tiempo. Los marcados con ✅ ya están hechos.

## 1. Usuarios y autenticación
- ✅ [P1] Registro con username, email y contraseña (rol Alumno por defecto). Solo correos institucionales (`ALLOWED_EMAIL_DOMAINS`), además de la aprobación del Administrador.
- ✅ [P1] Inicio y cierre de sesión con JWT; la sesión se mantiene al recargar.
- ✅ [P1] Cuatro roles: Alumno, Docente, Administrativo y Administrador.
- ✅ [P1] Rutas protegidas por sesión y por rol.
- ✅ [P1] Las cuentas suspendidas (`is_active = false`) no pueden iniciar sesión.
- ✅ [P3] Recuperación de contraseña por correo con un token de un solo uso que expira (tabla `recovers`; correos **simulados**).

## 2. Perfil
- ✅ [P1] Cuenta pública o privada.
- ✅[P1] Ver el perfil propio y el de otros usuarios (avatar, username, rol, bio y publicaciones visibles).
- ✅[P1] Editar el perfil: avatar, bio y fecha de nacimiento.
- ✅[P2] Buscar usuarios por username.

## 3. Amistades
- ✅ [P1] Enviar, aceptar y rechazar solicitudes de amistad.
- ✅ [P1] Eliminar a un amigo y cancelar una solicitud enviada.
- ✅ [P1] Lista de amigos y de solicitudes pendientes.
- ✅ [P1] El nivel "Amigos" en cuentas privadas solo es visible para los amigos.

## 4. Feed (publicaciones)
- ✅ [P1] Crear, editar y eliminar publicaciones de texto con hasta 4 imágenes.
- ✅ [P1] Niveles: Institucional (solo Administrador y Administrativo, con insignia "Oficial"), Amigos y Privado.
- ✅ [P1] Likes y comentarios.
- ✅ [P1] Scroll infinito.
- ✅ [P1] El Administrador puede eliminar cualquier publicación o comentario.

## 5. Notificaciones y mensajería en tiempo real (Socket.IO)
- ✅ [P1] Notificaciones en tiempo real por likes, comentarios, solicitudes de amistad y solicitudes aceptadas.
- ✅ [P1] Contador de notificaciones no leídas y opción para marcarlas como leídas.
- ✅ [P1] Chat privado uno a uno en tiempo real, con historial y mensajes leídos o no leídos.
- ✅ [P2] Bandeja de conversaciones ordenada por el último mensaje.

## 6. Equipos (grupos)
- ✅ [P2] Crear grupos de trabajo (cualquier rol) o de clase (solo Docente y Administrador); el creador es el administrador del grupo.
- ✅ [P2] Agregar y quitar miembros.
- ✅ [P2] Publicaciones dentro del grupo, visibles solo para sus miembros.
- ✅ [P2] Chat grupal en tiempo real, con conteo de mensajes no leídos.

## 7. Noticias
- ✅ [P2] Avisos oficiales con título, contenido y prioridad (baja, media o alta).
- ✅ [P2] Solo Administrador y Administrativo pueden publicar, editar o eliminar noticias.
- ✅ [P2] Todos los usuarios pueden leerlas; las de prioridad alta se destacan.

## 8. Calendario
- ✅ [P2] Eventos escolares globales con fecha, hora, lugar y categoría con color (los crean Administrador y Administrativo).
- ✅ [P2] Tareas personales privadas de cada usuario, que se pueden marcar como completadas.
- ✅ [P2] Agregar un evento escolar al calendario propio.
- ✅ [P2] Eventos de grupo, en grupos de Trabajo o de Clase (los crea cualquier admin del grupo, sea cual sea su rol, o un Administrador); aparecen automáticamente en el calendario de los miembros activos.
- ✅ [P3] Vista mensual con FullCalendar.

## 9. Marketplace
- ✅ [P2] Publicar productos con título, descripción, precio, categoría y hasta 4 imágenes.
- ✅ [P2] Marcar un producto como vendido o no disponible.
- ✅ [P2] Filtrar por categoría.
- ✅ [P3] Likes y comentarios en los productos.
- ✅ [P3] Contactar al vendedor por el chat.

## 10. Moderación y administración
- ✅ [P1] Panel de administración: listar usuarios, cambiar roles y suspender o reactivar cuentas.
- ✅ [P2] Reportar publicaciones, comentarios, mensajes, usuarios o productos del Marketplace.
- ✅ [P2] El Administrador revisa los reportes y los marca como revisados o descartados.

## 11. Requisitos no funcionales
- ✅ [P1] Frontend SPA (React + Vite) desacoplado del backend (Node.js + Express + Sequelize + MySQL).
- ✅ [P1] Arquitectura en capas: router → controller → service → models.
- ✅ [P1] Contraseñas cifradas con bcrypt; los permisos se validan siempre en el backend.
- ✅ [P1] Diseño responsive (celular, tablet y escritorio).
- [P1] Desplegado en el servidor propio regi-server (PM2 + PostgreSQL + Tailscale Funnel): código listo ✅, falta ejecutar `DEPLOY-SERVER.md` en el servidor.
- [P2] Migraciones de base de datos en lugar de `sync()` (pospuesto: producción usa `sync()` + seed).

## Instrucción
Con esta lista, revisa qué falta y confirma o ajusta el orden de los siguientes pasos, priorizando todo lo P1 antes de lo P2. 