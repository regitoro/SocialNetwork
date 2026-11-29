# Sistema de diseño de TataNet

Tema oscuro con estilo preciso y sobrio. El azul es el color de las acciones, cada sección aporta un acento propio
en los detalles y el dorado UVAQ se reserva para lo institucional. Todos los tokens viven en el `@theme` de
`src/index.css`: si cambias un valor ahí, cambia en toda la app.

## Principio

**Una sola cosa llamativa por vista.** El único elemento con resplandor es el indicador de la sección activa del
menú. Todo lo demás es callado: las cards se separan por el color de su capa (sin sombra), el color de acento solo
aparece en íconos, chips, indicadores y estados vacíos, y nunca en fondos grandes.

## Color

### Fondos en capas

| Token | Valor | Uso |
|---|---|---|
| `bg-page` | `#0A0B0F` | Fondo de la página |
| `bg-surface` | `#111318` | Cards, campos y la barra superior / lateral (en vidrio) |
| `bg-elevated` | `#171A21` | Lo que flota: modales, menús desplegables, popovers, tooltips |
| `bg-pill` | `#2A2D35` | Píldora activa del control segmentado |
| `border-line` | blanco al 7 % | Borde normal de cards y separadores |
| `border-line-strong` | blanco al 10 % | Bordes de campos, menús y modales |

La escala `gray` sigue **invertida** (ver el comentario en `index.css`): `gray-50`–`300` son fondos y bordes
oscuros, y `gray-400`–`950` son textos claros (`text-gray-900` = texto principal, `text-gray-500` = secundario).
Para hovers sobre una card usa blanco translúcido: `hover:bg-white/[0.04]` (filas) o `hover:bg-white/[0.06]`
(botones).

### Azul principal

`#3B82F6` (`bg-primary`, `ring-primary`): botones primarios, foco, enlaces (`text-link`, más claro para que pase AA)
y los contadores (`CountBadge`, la campana).

### Acentos por sección

| Sección | `data-accent` | Color |
|---|---|---|
| Feed (y perfil, notificaciones) | `feed` | `#3B82F6` azul |
| Noticias | `news` | `#22D3EE` cian |
| Marketplace | `market` | `#F5A524` ámbar |
| Calendario | `calendar` | `#22C55E` verde |
| Equipos | `groups` | `#8B5CF6` violeta |
| Deportes | `sports` | `#F97316` naranja |
| Mensajes | `chat` | `#EC4899` rosa |
| Amigos | `friends` | `#14B8A6` turquesa |
| Admin | `admin` | `#F43F5E` rojo suave |
| Institucional | `gold` | `#E3A72F` dorado UVAQ |

**Cómo funciona:** cualquier elemento con `data-accent="..."` define la variable `--accent` para él y todo lo que
contiene. `MainLayout` pone el de la página actual en `<main>` (con `getSectionAccent(pathname)` de
`constants/navigation.js`), así que dentro de una página basta con usar las utilidades sin pasar nada:

| Utilidad | Qué hace |
|---|---|
| `accent-solid` | Texto / ícono en el color sólido |
| `accent-text` | Texto pequeño sobre el fondo tenue (aclarado para pasar AA) |
| `accent-soft` | Fondo tenue (12 %) |
| `accent-line` | Borde (30 %) |
| `accent-fill` | Fondo sólido (barras, puntos, botón `variant="accent"`) |

Para forzar otro color en un elemento: `data-accent="market"` en él (p. ej. los accesos rápidos del Feed).

**Reglas:** en una vista se usan el azul y el acento de esa sección, no todos los colores a la vez. Los widgets
del Feed son la excepción, porque cada uno enlaza a su propia sección. El dorado solo se usa en lo institucional: la
insignia "Oficial" y los avisos de la universidad.

## Tipografía

**Inter Tight** (Google Fonts) para toda la interfaz, con fallback a `-apple-system` / `Segoe UI` / `system-ui`.
Pesos 400, 500 y 600 (no hay 700: la jerarquía sale del tamaño y del tracking). Fraunces queda solo para la marca
"TataNet" del login.

| Rol | Tamaño | Peso | Tracking |
|---|---|---|---|
| Título de página (`PageHeader`) | 28 / 32 px | 600 | `tracking-title` (−0.022em) |
| Título de card / widget | 15 px | 600 | `tracking-title` |
| Texto de publicación | 15 px, `leading-relaxed` | 400 | normal |
| Interfaz | 14 px | 400–500 | normal |
| Metadatos | 12 px | 400 | normal |
| Insignias | 11 px | 600 | normal |

Las etiquetas van en mayúscula solo al inicio (nada de MAYÚSCULAS con tracking amplio).

## Forma

| Token | Valor | Uso |
|---|---|---|
| `--radius-control` | 10px | Botones, campos, filas de lista |
| `--radius-card` | 16px | Cards, menús, toasts |
| `--radius-panel` | 20px | Modales y paneles grandes |
| `--shadow-float` | sombra oscura difusa | Menús, popovers, toasts |
| `--shadow-modal` | sombra profunda + filo de 1px | Modales |

Las cards **no** llevan sombra.

## Movimiento

- Transiciones de 150–250 ms con ease-out (`--default-transition-*` ya lo aplica a todas las clases
  `transition-*`).
- Los indicadores que se deslizan (menú lateral, barra inferior y control segmentado) usan framer-motion `layoutId`
  con un spring suave.
- Los modales entran con `scale 0.97 → 1` + fade (`animate-modal-in`), y el fondo se oscurece y se desenfoca 12px.
- **Reducir movimiento:** `MotionConfig reducedMotion="user"` en `MainLayout` (framer-motion) y una regla global en
  `index.css` que anula las animaciones y transiciones CSS.

## Vidrio

`glass` (utilidad): `rgba(17,19,24,0.6)` + `backdrop-filter: blur(24px) saturate(160%)` + borde blanco al 8 %. Se
usa en el sidebar, la barra superior, la barra inferior del celular y los toasts. Sin soporte de `backdrop-filter`,
queda casi opaco.

## Layout

```
┌────────┬──────────────────────────────────────────────────────┐
│        │ barra superior (vidrio, sticky): buscador ⌘K · 🔔 · 👤 │
│ menú   ├──────────────────────────────────────────────────────┤
│ (vidrio│ PageHeader                                           │
│  fijo) │ ┌──────────────────────┐ ┌───────────┬───────────┐   │
│ 256px  │ │ feed (máx. 680px)    │ │ widgets   │ widgets   │   │
│ ó 72px │ │                      │ │ (columnas │ CSS ≥1700)│   │
│        │ └──────────────────────┘ └───────────┴───────────┘   │
└────────┴──────────────────────────────────────────────────────┘
```

- **≥ lg (1024px):** menú lateral de 256px; el botón junto al logo lo colapsa a 72px (solo íconos con tooltip; se
  recuerda en `localStorage`).
- **md – lg:** menú siempre colapsado.
- **< md:** sin menú lateral; barra inferior de vidrio con Feed, Calendario, Equipos, Mensajes y "Más" (abre el menú
  completo como panel). Las opciones de la barra se marcan con `mobile: true` en `constants/navigation.js`.
- El contenido usa todo el ancho (máx. 1600px) con un padding de 16 / 24 / 32px y un gap de 16–20px.
- Breakpoint extra `3xl` (106rem ≈ 1700px) para pantallas muy anchas.
- Anchos (`MainLayout`): todo el ancho en Feed, Noticias, Marketplace, Calendario, Equipos, Deportes, Amigos y
  Panel; 72rem en el perfil y en la página de un grupo; una columna (42rem) en las páginas de lectura
  (notificaciones, una publicación, avisos de moderación). Mensajes ocupa todo el alto.
- Nada de etiquetas en MAYÚSCULAS con tracking amplio: mayúscula solo al inicio.

### Feed

- **xl+:** dos columnas: `[feed máx. 680px][widgets]`. Los widgets (aviso importante, próximos eventos, noticias,
  amigos y accesos rápidos) van en columnas CSS que se balancean solas, en dos columnas desde 1700px. Así no
  quedan huecos aunque falte un widget.
- **< xl:** solo el aviso importante y los próximos eventos, **arriba** del composer (lado a lado en tablet). No
  van abajo porque la lista tiene scroll infinito y nunca se llegaría a ellos.

### Calendario

- `CalendarView` tiene su propio encabezado (sin la barra de FullCalendar): tarjeta con la fecha de **hoy** (mes
  abreviado en el acento + número), el mes visible con su rango debajo ("1 nov – 30 nov 2026"), buscador por título
  (filtra lo ya cargado, sin volver a pedirlo), `← Hoy →`, vistas **Mes · Semana · Día · Lista** (control
  segmentado; Semana y Día son `dayGridWeek` / `dayGridDay`) y las `actions` de cada página.
- En escritorio la cuadrícula llena el alto de la pantalla (`dayMaxEvents` automático → "N más"); en celular abre en
  Lista.
- **Eventos** (escolares, de grupo y apartados): chip con el color al 16 %, borde al 35 % y texto del color aclarado.
  **Tareas**: sin fondo, borde punteado del color y casilla ☐ / ☑. Hoy: número en una píldora azul; días de otros
  meses atenuados. Estilos en el bloque `.fc` de `index.css`.
- "Mi calendario": a la derecha, "Próximos 7 días" y "Mostrar" (los filtros por tipo, que también son la leyenda).

### Marketplace

- Ámbar: "Vender algo" y "Contactar al vendedor" (`Button variant="accent"`).
- Cuadrícula `repeat(auto-fill, minmax(13rem, 1fr))`: tantas columnas como quepan (2 en celular).
- Tarjeta: imagen cuadrada (zoom leve al pasar el mouse), precio grande, título en dos líneas, categoría y fecha.
  Corazón y etiqueta "Vendido" en vidrio oscuro sobre la imagen.
- El detalle se centra en un máximo de 72rem (una galería de 1600px sería demasiado alta).

### Noticias

- Cuadrícula de 1 / 2 / 3 / 4 columnas; sin filtros, la más reciente va en grande (dos columnas).
- Cada tarjeta lleva una tarjeta de fecha en cian (las noticias no tienen imagen en el backend). La prioridad alta
  se marca con una barra roja de 3px a la izquierda e insignia; nunca con fondo rojo.
- El detalle se lee en una columna de 48rem con el texto a 70 caracteres por línea.

### Equipos

- Cada grupo tiene su color de acento (`groupAccent(id)` en `constants/groups.js`, de una paleta de 8; siempre el
  mismo para el mismo grupo). Solo en detalles: la barra de 3px arriba de la tarjeta y del encabezado, y el ícono con
  sus iniciales (`GroupAvatar`).
- Cuadrícula `repeat(auto-fill, minmax(18rem, 1fr))`. "Crear grupo" y "Unirse" van en el violeta de Equipos.
- La página de un grupo se centra en 72rem; las publicaciones, en 680px.

### Deportes

- Cada equipo tiene su color (`teamColor(nombre)` en `constants/sports.js`): la inicial en un cuadro tenue junto al
  nombre, también en el marcador. El ícono del deporte va en el naranja de la sección; "Nuevo partido", en naranja.
- `components/sports/styles.js` sale de los tokens (`FORM_INPUT_CLASS`, `buttonClasses`, el chip de `FilterChip`).

### Mensajes

- Una sola tarjeta a todo el alto: la lista (22rem) y la conversación. La conversación activa lleva una barra rosa
  a la izquierda. Burbujas propias en azul; las demás, en blanco al 6 % con borde.

### Amigos y perfil

- Amigos: cuadrícula de tarjetas (`UserListItem variant="card"`; la variante `row` sigue en los miembros de un
  grupo). Las solicitudes nuevas se resaltan con el turquesa de Amigos.
- Perfil: dos columnas desde lg. A la izquierda, la tarjeta del perfil (fija al hacer scroll): franja con el tinte
  del acento, avatar, nombre, insignias (el rol del personal en dorado), acciones, bio y dos datos (publicaciones y
  amigos). A la derecha, las publicaciones (máx. 680px).

### Panel de administración

- Arriba, cuatro métricas (`StatCard`: número grande y la variación de los últimos 7 días en verde, o un detalle).
  Abajo, en bento: usuarios por rol (2/3) y cuentas y actividad (1/3).
- En la tabla de usuarios, los botones de acción muestran su texto desde `3xl`; antes, solo el ícono.

## Componentes compartidos (`src/components/`)

| Componente | Para qué |
|---|---|
| `PageHeader` | Título grande, subtítulo, `actions` a la derecha y `filters` debajo |
| `ui/SegmentedControl` | Filtros y pestañas con la píldora que se desliza. `ui/Tabs` lo usa por dentro |
| `ui/Card` + `CardHeader` | Superficie base; el encabezado de widget lleva un ícono con el acento |
| `ui/Badge` | Chip tenue con el acento (`accent="gold"` para "Oficial") o `tone="neutral"` |
| `ui/Button` + `ui/buttonStyles.js` | `primary`, `secondary`, `accent` (color de la sección), `ghost` y `danger`; `active:scale-[0.98]` |
| `ui/Modal` | Fondo desenfocado y panel elevado con radio de 20px |
| `ui/EmptyState` | Ícono grande en el acento de la sección, un texto útil y una acción |
| `ui/CountBadge` | Contador azul |
| `ui/FilterChip` | Chip de filtro (categorías); activo = la misma píldora del control segmentado |
| `ui/fieldStyles.js` | `FIELD_CLASS` / `SEARCH_FIELD_CLASS` (alto de 40px) y `FORM_INPUT_CLASS` (modales, textareas) |

### Menú lateral: opción activa

Píldora `#1A1D24` con borde sutil y brillo interior arriba. A la derecha lleva una barra de 3px del acento de esa
sección con un resplandor que se difumina hacia adentro, y el ícono también toma el acento. La píldora se desliza
entre opciones (`layoutId="nav-active"`).

### Avisos importantes

Card normal con una barra izquierda de 3px y un ícono en el color del aviso (dorado si es de la universidad). Sin
fondos rojos ni saturados.

## Accesibilidad

- Contraste AA: `text-gray-500` sobre `surface` > 6:1; `accent-text` aclara el acento para el texto pequeño; el
  botón `accent` usa texto casi negro (> 4.5:1 con cualquier acento).
- Foco visible global (`:focus-visible` con un anillo azul).
- Las animaciones respetan `prefers-reduced-motion`.
