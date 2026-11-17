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
| Tiempo real | Socket.IO (`libs/socket.js` en el backend, `socket.io-client` en el frontend; misma conexión y puerto que la API) |
| Frontend (`frontend/`) | React + Vite + React Router + Axios + Tailwind CSS (`@tailwindcss/vite`) |
| Iconos | `lucide-react` |
| Linter | oxlint (`npm run lint` en `frontend/`, configuración en `.oxlintrc.json`) |
| Despliegue previsto | Frontend en Vercel, backend en Railway o Render, imágenes en Cloudinary, PostgreSQL en la nube |

Puertos en desarrollo: backend `3000` (API en `/api`), frontend `5173`.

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
| groups | user_groups, group_members, group_messages |
| chat | conversations, messages |
| notifications | notifications |
| reports | reports |
| admin | users, roles (más conteos de otras tablas para estadísticas) |

- Errores: los services lanzan `HttpError(status, message)`, los controllers van envueltos en `asyncHandler` y un único `errorHandler` responde `{ message }`.
- Nunca escribir a mano nombres ni ids de roles o niveles: usar las constantes `ROLES` y `LEVELS` (en `libs/` y en `frontend/src/constants/`).
- Las reglas de permisos y visibilidad viven en **una sola función** cada una (`getAllowedLevels`, `buildVisibilityFilter`, `assertCanView`).
- Las respuestas se formatean con funciones únicas (`formatUser`, `formatPost`).
- Los conteos (likes, comentarios) se calculan en la misma consulta: **evitar consultas N+1**.
- Todo lo relacionado con dónde se guardan los archivos está **solo** en `libs/storage.js` (se cambiará a Cloudinary al desplegar).
- Las imágenes se crean y limpian con `media.service.js` (`createImages`, `deleteImagesIfUnused`).
- Antes de escribir código, revisar el estilo de módulos que ya usa el proyecto (CommonJS o ES Modules) y seguirlo.

## Estructura del frontend

```
frontend/src/
├── api/          # axios.js (baseURL + interceptor JWT + 401 → logout) y un archivo por dominio
├── components/   # layout/, posts/, users/, notifications/, chat/, ui/ (reutilizables: Modal, ConfirmDialog, ImageViewer, Avatar, Switch, Toast...)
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

## Base de datos

Convenciones: PK `id`, tablas en plural y snake_case, `underscored: true`, `timestamps: true` (`created_at`, `updated_at`), booleanos como `boolean`, FKs hijas con `ON DELETE CASCADE`. El esquema completo (28 tablas) está en el archivo de dbdiagram.io del proyecto.

Sincronización del esquema:
- `server.js` usa `sequelize.sync()` normal, que crea las tablas nuevas pero **no modifica columnas** de las tablas que ya existen.
- **No usar `sync({ alter: true })`:** con estos modelos genera SQL inválido (columnas con `defaultValue` + `references`) y duplica las restricciones `UNIQUE` en cada arranque.
- Si un paso cambia columnas de una tabla existente, en desarrollo se corre `npm run db:reset` (borra y recrea las tablas y vuelve a sembrar; **borra los datos de prueba** y solo funciona con `NODE_ENV=development`). Hay que avisarme cuando sea necesario.
- **TODO:** reemplazar `sync()` por migraciones antes de desplegar.

### Seeds (`npm run seed`, idempotente, en este orden)
1. **roles:** `Alumno` (id 1), `Docente`, `Administrativo`, `Administrador`. Los nombres son exactos, con mayúscula inicial.
2. **levels:** `Institucional`, `Amigos`, `Privado`.
3. Usuario `Administrador` inicial, con datos de `.env` (`ADMIN_EMAIL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`).
4. Categorías del marketplace y del calendario (cuando existan esos módulos).

## Reglas de negocio acordadas

### Roles
- Al registrarse, todos son `Alumno`; el usuario **no** elige su rol.
- Usernames de 3 a 100 caracteres (el buscador exige mínimo 2, así que uno más corto nunca se encontraría). `me` y `search` están reservados.
- Solo un `Administrador` cambia roles o suspende cuentas (`users.is_active`).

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
- Debe haber contenido **o** al menos una imagen (máximo 4 imágenes, JPEG/PNG/WEBP, 5 MB cada una). El contenido se guarda con `trim`.
- Solo el autor edita (contenido y nivel; las imágenes no se editan). El autor o un `Administrador` pueden borrar.
- Un comentario lo pueden borrar su autor, el autor del post o un `Administrador`.
- `is_edited` se calcula comparando `updated_at` con `created_at`.
- `DELETE /posts/:id` responde `204`. Comentar devuelve `{ comment, comments_count }` y borrar un comentario devuelve `200 { comments_count }`.
- `toggleLike` devuelve `{ liked, likes_count }`. En el frontend, el like es optimista.
- Paginación **por cursor** (`id < cursor`, `limit` 10 por defecto, máximo 30), devolviendo `{ posts, nextCursor }`.

### Notificaciones
- `libs/socket.js`: `initSocket(server)` autentica el JWT del handshake (`auth.token`, usuario existente y activo; si no, `"No autorizado"`) y mete cada socket en la sala `user:<id>` (todas las pestañas reciben los eventos). Los services solo usan `emitToUser(userId, event, payload)`, que nunca lanza.
- Tipos y eventos en constantes: `NOTIFICATION_TYPES` y `NOTIFICATION_EVENTS` (`libs/notificationTypes.js` y `frontend/src/constants/notifications.js`). El enum tiene los 10 tipos; por ahora se usan `like`, `comment`, `friend_request` y `friend_accepted`.
- `reference_id` según el tipo: `like`/`comment` → id del post; `friend_request` → id de la solicitud; `friend_accepted` → id de quien aceptó.
- `notify(data, { transaction })` crea la notificación y la emite **después del commit**; no notifica si `userId === actorId`. `removeNotification(data)` la borra cuando se deshace la acción (quitar like, cancelar o rechazar solicitud, aceptar → se borra el `friend_request`). Así dar y quitar like no acumula avisos.
- Borrar un post borra sus avisos de `like` y `comment` (`removeNotificationsByReference`; `reference_id` no es FK).
- Eventos: `notification:new` `{ notification, unread_count }`, `notification:removed` `{ ids, unread_count }`, `notification:count` `{ unread_count }` (al marcar como leídas, para las otras pestañas).
- Endpoints: `GET /notifications` (cursor), `GET /notifications/unread-count`, `PATCH /notifications/read-all`, `PATCH /notifications/:id/read` (responden `{ unread_count }`).
- Frontend: el texto y el enlace de cada tipo viven **solo** en `utils/notificationText.js` (devuelve también la frase partida alrededor del nombre). En `NotificationItem`, como en Instagram: la fila lleva al enlace de la notificación y el nombre o la foto del actor llevan a su perfil.

### Chat privado
- **Quién puede escribir:** la regla vive solo en `canMessage` / `canMessageSql` (`libs/chat.js`, reutiliza `areFriendsSql`). Nunca a uno mismo ni a un suspendido.
  - **Iniciar** una conversación: el otro es tu amigo o tiene cuenta pública.
  - **Enviar** dentro de una que ya existe (`reply: true`): además puedes contestar si TU cuenta es pública. Así una cuenta pública le responde a una privada que le escribió, pero nadie inicia un chat con una cuenta privada que no es su amiga.
  - Se valida al crear la conversación y en **cada** mensaje. Si ya no se cumple, el historial se lee pero enviar → 403 "Ya no puedes enviar mensajes a este usuario". `TODO`: contactar al vendedor desde el Marketplace.
- Una sola conversación por pareja (índice único + búsqueda en ambos sentidos con bloqueo por pareja). Solo los dos participantes la ven; cualquier otro → 404.
- Mensajes con `trim`, de 1 a 2000 caracteres (`MAX_MESSAGE_LENGTH`). **No crean filas en `notifications`.**
- Los mensajes se **envían por la API** y llegan por socket. Eventos (`CHAT_EVENTS`): `message:new` `{ message, conversation_id, client_id }` a los dos usuarios; `message:read` `{ conversation_id, reader_id }` al remitente; `chat:unread-count` `{ unread_count }` (conversaciones con no leídos); `chat:typing` (cliente → `{ conversation_id }`; servidor → `{ conversation_id, user_id }`, manejado en `controller/chat.socket.js` con caché en memoria por socket).
- Endpoints (`/chat`): `GET /conversations` (orden `updated_at` desc, cursor = id de la última, sin conversaciones vacías), `POST /conversations { user_id }` (201 si se crea, 200 si existía), `GET /conversations/:id`, `GET /conversations/:id/messages` (hacia atrás, `limit` 30), `POST /conversations/:id/messages { content, client_id }`, `PATCH /conversations/:id/read`, `GET /unread-count`. El perfil agrega `can_message`.
- Frontend: envío optimista con `client_id` (`useChatMessages` reemplaza el optimista por el real sin duplicar); "Enviado"/"Visto" bajo tu último mensaje; "escribiendo..." emitido máximo cada 2 s y oculto a los 3 s.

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
- `npm run db:reset` (solo `NODE_ENV=development`) y scripts de prueba `npm run test:posts` / `npm run test:users` / `npm run test:friends` / `npm run test:notifications` / `npm run test:chat` / `npm run test:admin` (con `test-helpers.js`; los tres últimos usan `socket.io-client`).

### Orden de los siguientes pasos
1. **Reportes** ← siguiente (reportar contenido o usuarios; el Administrador los revisa en la pestaña "Reportes" del panel, ya marcada con un TODO en `AdminPanel.jsx`)
2. Grupos (con chat grupal), Noticias, Calendario y Marketplace
3. Recuperar contraseña y despliegue (Cloudinary, migraciones, variables de producción)

### Deuda técnica conocida
- Al borrar un usuario se borran sus filas de `images`, pero no sus archivos.
- Reemplazar `sync()` por migraciones (`alter: true` no funciona con estos modelos).
- TODOs en el código: grupos en la visibilidad; `marketplace_images` en `media.service.js`; contactar al vendedor en `libs/chat.js`; textos de los tipos de notificación que aún no se usan en `utils/notificationText.js`.
- Borrar un comentario no borra su aviso `comment` (`reference_id` es el post, no el comentario).
- Si un usuario suspendido no recibió `account:suspended` (sin conexión en ese momento), su pestaña sigue abierta y la API le responde 403 "Cuenta suspendida" hasta que recargue (el interceptor de axios solo cierra la sesión con 401).
- El aviso de cambio de rol también usa la misma esquina que los otros avisos flotantes.
- El aviso flotante de notificaciones y el del chat usan la misma esquina: si llegan los dos a la vez, uno tapa al otro.
- `message:new` no trae el username del remitente: `ChatContext` lo toma de las conversaciones ya cargadas o lo pide una vez con `GET /chat/conversations/:id`.
- `notification:removed` no trae el tipo: `FriendRequestsContext` vuelve a pedir su contador con cualquier aviso quitado.
- Los usernames `me` y `search` están reservados (chocarían con las rutas de `/users`).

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
- ✅ [P1] Registro con username, email y contraseña (rol Alumno por defecto).
- ✅ [P1] Inicio y cierre de sesión con JWT; la sesión se mantiene al recargar.
- ✅ [P1] Cuatro roles: Alumno, Docente, Administrativo y Administrador.
- ✅ [P1] Rutas protegidas por sesión y por rol.
- ✅ [P1] Las cuentas suspendidas (`is_active = false`) no pueden iniciar sesión.
- [P3] Recuperación de contraseña por correo con un token de un solo uso que expira (tabla `recovers`).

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
- [P2] Crear grupos de trabajo o de clase; el creador es el administrador del grupo.
- [P2] Agregar y quitar miembros.
- [P2] Publicaciones dentro del grupo, visibles solo para sus miembros.
- [P2] Chat grupal en tiempo real, con conteo de mensajes no leídos.

## 7. Noticias
- [P2] Avisos oficiales con título, contenido y prioridad (baja, media o alta).
- [P2] Solo Administrador y Administrativo pueden publicar, editar o eliminar noticias.
- [P2] Todos los usuarios pueden leerlas; las de prioridad alta se destacan.

## 8. Calendario
- [P2] Eventos escolares globales con fecha, hora, lugar y categoría con color (los crean Administrador y Administrativo).
- [P2] Tareas personales privadas de cada usuario, que se pueden marcar como completadas.
- [P2] Agregar un evento escolar al calendario propio.
- [P3] Vista mensual con FullCalendar.

## 9. Marketplace
- [P2] Publicar productos con título, descripción, precio, categoría y hasta 4 imágenes.
- [P2] Marcar un producto como vendido o no disponible.
- [P2] Filtrar por categoría.
- [P3] Likes y comentarios en los productos.
- [P3] Contactar al vendedor por el chat.

## 10. Moderación y administración
- ✅ [P1] Panel de administración: listar usuarios, cambiar roles y suspender o reactivar cuentas.
- [P2] Reportar publicaciones, comentarios, productos, mensajes o usuarios.
- [P2] El Administrador revisa los reportes y los marca como revisados o descartados.

## 11. Requisitos no funcionales
- ✅ [P1] Frontend SPA (React + Vite) desacoplado del backend (Node.js + Express + Sequelize + MySQL).
- ✅ [P1] Arquitectura en capas: router → controller → service → models.
- ✅ [P1] Contraseñas cifradas con bcrypt; los permisos se validan siempre en el backend.
- ✅ [P1] Diseño responsive (celular, tablet y escritorio).
- [P1] Desplegado en la nube: frontend en Vercel, backend en Railway o Render, imágenes en Cloudinary y base de datos MySQL en la nube.
- [P2] Migraciones de base de datos en lugar de `sync()` antes de desplegar.

## Instrucción
Con esta lista, revisa qué falta y confirma o ajusta el orden de los siguientes pasos, priorizando todo lo P1 antes de lo P2. 