# Desplegar TataNet en regi-server

Guía paso a paso para poner la red social en tu propio servidor (Ubuntu Server con Node.js 22, PM2, PostgreSQL y Tailscale) y mantenerla funcionando. Cada comando va en su propio bloque: cópialo, pégalo en la terminal del servidor (por SSH) y presiona Enter.

> Las líneas que empiezan con `#` dentro de un bloque son comentarios: explican el comando y no hace falta copiarlas.

## Cómo queda armado

```
Internet ──HTTPS──▶ Tailscale Funnel ──▶ localhost:4000 ──▶ PM2 ──▶ node server.js (un solo proceso)
 https://regi-server.tail25aba8.ts.net                              ├─ /api        → la API (Express)
                                                                    ├─ /socket.io  → notificaciones y chat
                                                                    ├─ /uploads    → imágenes (backend/uploads/)
                                                                    └─ todo lo demás → la app de React (frontend/dist)
                                                                             │
                                                                             ▼
                                                                PostgreSQL local, base "tatanet"
```

- **Un solo proceso y un solo puerto (4000).** El backend sirve la API, el tiempo real y también el frontend ya compilado. Por eso no hay problemas de CORS: todo viene del mismo origen.
- **Tailscale Funnel** publica ese puerto en internet con HTTPS (certificado incluido). El puerto 4000 no hace falta abrirlo en ningún firewall.
- **PM2** arranca el servidor, lo reinicia si se cae y lo vuelve a levantar si el equipo se reinicia.
- Las **imágenes** se guardan en `backend/uploads/` y los **correos son simulados** (se ven en el panel de administración, pestaña "Correos simulados").
- Las tablas se crean solas al arrancar (`sync()`); todavía no hay migraciones.

---

## Parte 1. Revisar lo que ya está instalado

```bash
node -v          # debe decir v22.12 o más nuevo
npm -v
pm2 -v
psql --version
tailscale status
git --version
```

Si alguno dice "command not found":

```bash
# PM2 (se instala una vez, para todo el sistema)
sudo npm install -g pm2

# Git
sudo apt update && sudo apt install -y git
```

> Si `node -v` dice una versión menor que 22.12, actualiza Node antes de seguir (Vite, el compilador del frontend, lo necesita).

---

## Parte 2. Descargar el proyecto

```bash
cd ~
git clone https://github.com/regitoro/SocialNetwork.git tatanet
cd ~/tatanet
```

> Si el repositorio es **privado**, `git clone` te pedirá usuario y contraseña. GitHub ya no acepta la contraseña normal: usa un *token* (GitHub → Settings → Developer settings → Personal access tokens → "Generate new token", con permiso de lectura del repositorio) y pégalo como contraseña. Otra opción es `gh auth login` si tienes instalada la herramienta `gh`.

A partir de aquí, todos los comandos se corren **desde `~/tatanet`** salvo que se diga otra cosa.

---

## Parte 3. Preparar PostgreSQL

### 3.1 Crear el usuario y la base de datos

Inventa una contraseña para la base de datos (larga, sin comillas simples) y ponla en lugar de `CAMBIA_ESTA_CONTRASEÑA`:

```bash
sudo -u postgres psql -c "CREATE USER tatanet WITH PASSWORD 'CAMBIA_ESTA_CONTRASEÑA';"
sudo -u postgres psql -c "CREATE DATABASE tatanet OWNER tatanet;"
```

### 3.2 Activar la extensión `unaccent`

La búsqueda de usuarios ("gomez" encuentra "Gómez") necesita esta extensión. El servidor intenta activarla solo al arrancar, pero el usuario `tatanet` normalmente **no tiene permiso**, así que actívala tú una vez como superusuario:

```bash
sudo -u postgres psql -d tatanet -c "CREATE EXTENSION IF NOT EXISTS unaccent;"
```

### 3.3 Comprobar que puedes entrar

```bash
psql -h localhost -U tatanet -d tatanet -c "SELECT 1;"
```

Te pedirá la contraseña del paso 3.1. Si responde una tablita con un `1`, todo bien.

---

## Parte 4. Crear el archivo `.env`

El archivo `backend/.env` guarda los datos secretos (contraseñas, la clave de los tokens). **Nunca se sube a GitHub.**

### 4.1 Generar la clave secreta de los tokens

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Copia el texto largo que imprime: es tu `JWT_SECRET`.

### 4.2 Escribir el archivo

```bash
nano backend/.env
```

Pega esto y cambia lo que está en MAYÚSCULAS:

```ini
NODE_ENV=production
PORT=4000
SERVE_FRONTEND=true
FRONTEND_DIST_PATH=

DB_HOST=localhost
DB_PORT=5432
DB_NAME=tatanet
DB_USER=tatanet
DB_PASSWORD=LA_CONTRASEÑA_DEL_PASO_3_1

JWT_SECRET=EL_TEXTO_LARGO_DEL_PASO_4_1
JWT_EXPIRES_IN=1d

PUBLIC_URL=https://regi-server.tail25aba8.ts.net
FRONTEND_URL=https://regi-server.tail25aba8.ts.net
CORS_ORIGIN=https://regi-server.tail25aba8.ts.net

ADMIN_EMAIL=TU.CORREO@uvaq.edu.mx
ADMIN_FULL_NAME=Tu Nombre Completo
ADMIN_PASSWORD=UNA_CONTRASEÑA_LARGA_Y_SEGURA

ALLOWED_EMAIL_DOMAINS=uvaq.edu.mx
```

Guarda con `Ctrl + O`, Enter, y sal con `Ctrl + X`.

Protege el archivo para que solo tu usuario pueda leerlo:

```bash
chmod 600 backend/.env
```

> Si al arrancar falta alguna variable (o `JWT_SECRET` tiene menos de 32 caracteres), el servidor **no arranca** y te dice exactamente cuál falta. Lo mismo sirve de referencia: `backend/.env.example` tiene la sección de producción comentada.

---

## Parte 5. Instalar, compilar y sembrar los datos iniciales

```bash
# Dependencias del backend (solo las de producción)
npm ci --prefix backend --omit=dev

# Instala las dependencias del frontend y lo compila en frontend/dist
npm run build

# Crea las tablas, los roles, los niveles, las categorías, las canchas y tu usuario Administrador
npm run seed --prefix backend
```

El seed termina con `Seed terminado.`. Se puede correr varias veces sin duplicar nada.

---

## Parte 6. Probar a mano antes de usar PM2

```bash
npm start
```

Debe decir:

```
Frontend servido desde /home/.../tatanet/frontend/dist
Conexión a la base de datos establecida.
Servidor corriendo en http://localhost:4000 (production)
```

Abre **otra** terminal SSH y prueba:

```bash
curl http://localhost:4000/api/health
```

Respuesta esperada: `{"status":"ok"}`. Vuelve a la primera terminal y detén el servidor con `Ctrl + C`.

---

## Parte 7. Dejarlo corriendo con PM2

```bash
pm2 start ecosystem.config.cjs
pm2 status
```

`tatanet` debe aparecer como **online**. Para que PM2 lo vuelva a levantar cuando el servidor se reinicie:

```bash
pm2 save
pm2 startup
```

`pm2 startup` imprime **un comando que empieza con `sudo env PATH=...`**: cópialo completo, pégalo y ejecútalo. Después, otra vez:

```bash
pm2 save
```

Para que los registros no llenen el disco (se instala una vez):

```bash
pm2 install pm2-logrotate
```

---

## Parte 8. Publicarlo en internet con Tailscale Funnel

```bash
sudo tailscale funnel --bg 4000
tailscale funnel status
```

`funnel status` debe mostrar `https://regi-server.tail25aba8.ts.net` apuntando a `http://127.0.0.1:4000`. `--bg` lo deja activo aunque cierres la terminal y después de reiniciar.

> Si dice que Funnel no está habilitado, entra a la consola de Tailscale (login.tailscale.com → **Access controls** / **DNS**), activa **HTTPS certificates** y permite **Funnel** para este equipo; el mismo mensaje del comando trae el enlace directo.

Abre en el navegador (también desde el celular, sin Tailscale): **https://regi-server.tail25aba8.ts.net**

---

## Parte 9. Primeros pasos en la app

1. Inicia sesión con `ADMIN_EMAIL` y `ADMIN_PASSWORD`.
2. **Crea un segundo administrador** (Panel de administración → Usuarios → "Crear usuario", y después cámbiale el rol a Administrador). El proyecto necesita al menos dos: un administrador no ve los reportes sobre sí mismo, así que, si solo hay uno y lo reportan, nadie puede revisar ese reporte.
3. La contraseña temporal del usuario creado se muestra una sola vez (y queda en "Correos simulados").

---

## Actualizar después de hacer cambios

En tu computadora: haz commit y `git push`. Luego, en el servidor:

```bash
cd ~/tatanet
npm run deploy
```

`npm run deploy` hace, en orden:

1. `git pull --ff-only` – descarga los cambios de GitHub (se detiene si hay cambios locales en el servidor).
2. `npm ci --prefix backend --omit=dev` – instala exactamente las dependencias del backend.
3. `npm run build` – instala las del frontend y lo vuelve a compilar.
4. `pm2 startOrReload ecosystem.config.cjs --update-env` y `pm2 save` – reinicia TataNet con el código nuevo.

> Si un cambio modifica **columnas** de una tabla que ya existe, `sync()` no las cambia: hay que hacerlo a mano en PostgreSQL (o con migraciones, que aún no existen). **No** uses `npm run db:reset` en el servidor: borra todo (y además solo funciona en desarrollo).

---

## Ver los registros (logs)

```bash
pm2 logs tatanet              # en vivo (salir con Ctrl + C)
pm2 logs tatanet --lines 200  # las últimas 200 líneas
pm2 logs tatanet --err        # solo los errores
pm2 status                    # ¿está online? ¿cuántas veces se reinició?
pm2 monit                     # memoria y CPU en vivo
```

Otros comandos útiles:

```bash
pm2 restart tatanet   # reiniciar
pm2 stop tatanet      # detener
pm2 start tatanet     # volver a arrancar
```

---

## Respaldos

Hay dos cosas que respaldar: **la base de datos** y **las imágenes** (`backend/uploads/`). El código ya está en GitHub.

### Respaldo manual

```bash
mkdir -p ~/tatanet-backups
cd ~/tatanet-backups

# Base de datos (formato comprimido de PostgreSQL)
sudo -u postgres pg_dump -Fc tatanet > tatanet-$(date +%F).dump

# Imágenes
tar -czf uploads-$(date +%F).tar.gz -C ~/tatanet/backend uploads

ls -lh
```

### Respaldo automático diario

Crea el script:

```bash
nano ~/tatanet-backups/backup.sh
```

Pega esto:

```bash
#!/bin/bash
# Respaldo diario de TataNet: base de datos + imágenes. Conserva los últimos 14 días.
set -e
DIR="$HOME/tatanet-backups"
DATE=$(date +%F)
sudo -u postgres pg_dump -Fc tatanet > "$DIR/tatanet-$DATE.dump"
tar -czf "$DIR/uploads-$DATE.tar.gz" -C "$HOME/tatanet/backend" uploads
find "$DIR" -name 'tatanet-*.dump' -mtime +14 -delete
find "$DIR" -name 'uploads-*.tar.gz' -mtime +14 -delete
```

Dale permiso de ejecución y pruébalo:

```bash
chmod +x ~/tatanet-backups/backup.sh
~/tatanet-backups/backup.sh && ls -lh ~/tatanet-backups
```

Prográmalo todos los días a las 3:00 a. m.:

```bash
crontab -e
```

Agrega al final esta línea (cambia `TU_USUARIO` por el tuyo; lo ves con `whoami`), guarda y sal:

```
0 3 * * * /home/TU_USUARIO/tatanet-backups/backup.sh >> /home/TU_USUARIO/tatanet-backups/backup.log 2>&1
```

> `sudo` dentro de cron no puede pedir contraseña. Si el respaldo automático falla con "a password is required", permite ese comando sin contraseña con `sudo visudo` y esta línea al final: `TU_USUARIO ALL=(postgres) NOPASSWD: /usr/bin/pg_dump`.

> Copia de vez en cuando los respaldos **fuera del servidor** (por ejemplo con `scp` a tu computadora): si el disco falla, un respaldo en el mismo disco no sirve.

### Restaurar un respaldo

```bash
pm2 stop tatanet

# Base de datos (reemplaza el contenido actual por el del respaldo)
sudo -u postgres pg_restore --clean --if-exists -d tatanet ~/tatanet-backups/tatanet-AAAA-MM-DD.dump

# Imágenes
tar -xzf ~/tatanet-backups/uploads-AAAA-MM-DD.tar.gz -C ~/tatanet/backend

pm2 start tatanet
```

---

## Si algo falla

Lo primero siempre: **`pm2 logs tatanet --lines 100`**. El mensaje casi siempre dice qué pasa.

| Síntoma | Causa probable | Qué hacer |
|---|---|---|
| `No se puede arrancar en producción. Revisa el archivo backend/.env` | Falta una variable o `JWT_SECRET` es corto | Corrige lo que dice la lista en `backend/.env` y `pm2 restart tatanet` |
| `Falta la extensión "unaccent"` | El usuario `tatanet` no puede crearla | Corre el comando que muestra el mensaje (el del paso 3.2) y `pm2 restart tatanet` |
| `password authentication failed for user "tatanet"` | `DB_PASSWORD` no coincide | Revisa el `.env`, o cámbiala: `sudo -u postgres psql -c "ALTER USER tatanet WITH PASSWORD 'nueva';"` |
| `ECONNREFUSED 127.0.0.1:5432` | PostgreSQL está apagado | `sudo systemctl start postgresql` (y `sudo systemctl enable postgresql` para que arranque solo) |
| `SERVE_FRONTEND=true pero no existe .../index.html` | No se compiló el frontend | `npm run build` y `pm2 restart tatanet` |
| `EADDRINUSE: address already in use :::4000` | Ya hay algo en el puerto 4000 (¿un `npm start` que quedó abierto?) | `sudo lsof -i :4000` para ver qué es; ciérralo o `pm2 delete tatanet` y vuelve a `pm2 start ecosystem.config.cjs` |
| `pm2 status` muestra `errored` o muchos reinicios | El servidor falla al arrancar | Lee `pm2 logs tatanet --err` y busca el error en esta tabla |
| La página no abre desde internet, pero `curl http://localhost:4000/api/health` sí responde | Funnel apagado | `tailscale funnel status`; si no aparece, `sudo tailscale funnel --bg 4000` |
| La página abre pero dice "No se pudo conectar con el servidor" | El backend está caído | `pm2 status` y `pm2 logs tatanet` |
| `curl .../api/health` responde `{"status":"error"}` (503) | La API funciona pero la base de datos no | Revisa PostgreSQL (fila de `ECONNREFUSED`) |
| Las imágenes salen rotas | `PUBLIC_URL` incorrecta (las URLs de las imágenes se arman con ella) | Debe ser exactamente `https://regi-server.tail25aba8.ts.net`, sin `/` al final; `pm2 restart tatanet` |
| Las notificaciones o el chat no llegan en tiempo real | El socket no conecta | En el navegador, F12 → Consola. Revisa que `PUBLIC_URL` sea la de Funnel y reinicia |
| Tras un `npm run deploy` se ve la versión vieja | Caché del navegador | Recarga con `Ctrl + Shift + R` (el `index.html` no se guarda en caché, así que pasa muy poco) |
| `git pull` dice "Not possible to fast-forward" o habla de cambios locales | Se editó un archivo directamente en el servidor | `git status` para verlo; si no lo necesitas: `git checkout -- .` y repite `npm run deploy` |
| `npm ci` falla con un error de `sharp` | Falta el binario para Linux | `npm rebuild sharp --prefix backend` y vuelve a intentar |
| "Demasiados intentos" o "Demasiadas peticiones" al iniciar sesión | Límite de seguridad por IP | Espera 15 minutos o `pm2 restart tatanet` (los contadores viven en memoria) |

### Volver a la versión anterior

```bash
cd ~/tatanet
git log --oneline -5             # busca el commit que funcionaba
git checkout <id-del-commit>     # ej. git checkout ff5710c
npm ci --prefix backend --omit=dev && npm run build && pm2 reload tatanet
```

Cuando lo arregles en GitHub, regresa a la rama principal con `git checkout main` y `npm run deploy`.

---

## Resumen de comandos

| Para… | Comando |
|---|---|
| Actualizar a lo último de GitHub | `cd ~/tatanet && npm run deploy` |
| Ver los registros | `pm2 logs tatanet` |
| ¿Está vivo? | `pm2 status` y `curl http://localhost:4000/api/health` |
| Reiniciar | `pm2 restart tatanet` |
| Respaldo ahora | `~/tatanet-backups/backup.sh` |
| Estado de Funnel | `tailscale funnel status` |
