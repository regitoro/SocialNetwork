# Desplegar TataNet en regi-server

Guía paso a paso para poner la red social en tu servidor y mantenerla funcionando. Cada comando va en su propio bloque: cópialo, pégalo en la terminal del servidor (por SSH) y presiona Enter.

> Las líneas que empiezan con `#` dentro de un bloque son comentarios: explican el comando y no hace falta copiarlas.

## Lo que ya tiene regi-server

- Ubuntu Server 26.04 LTS, OpenSSH (solo con llaves), Git, curl, Node.js 22 con npm, PM2, PostgreSQL (con el usuario `regi`) y Tailscale con Funnel.
- **Otro proyecto en producción: el Reproductor de Música** (`~/Reproductor-de-Musica`), con PM2 en el puerto **3000**, publicado hoy por Funnel en la dirección principal. **No debe dejar de funcionar.** Su base de datos (`reproductor`) no se toca.
- No hay swap configurada (ver el paso 6 si la compilación se queda sin memoria).

## Cómo queda armado

```
                                    ┌─ :443  ──▶ localhost:4000 ──▶ PM2 "tatanet" (este proyecto)
Internet ──HTTPS──▶ Tailscale Funnel ┤
 regi-server.tail25aba8.ts.net      └─ :8443 ──▶ localhost:3000 ──▶ PM2 Reproductor de Música

TataNet (un solo proceso, puerto 4000):
  /api        → la API (Express)
  /socket.io  → notificaciones y chat en tiempo real
  /uploads    → imágenes (backend/uploads/)
  lo demás    → la app de React (frontend/dist)
  base de datos: PostgreSQL local "tatanet" (dueño: regi)
```

| Proyecto | Dirección pública | Puerto local |
|---|---|---|
| **TataNet** | `https://regi-server.tail25aba8.ts.net/` | 4000 |
| Reproductor de Música | `https://regi-server.tail25aba8.ts.net:8443/` | 3000 |

- **Un solo proceso y un solo puerto (4000):** el backend sirve la API, el tiempo real y también el frontend ya compilado, así que todo viene del mismo origen (sin problemas de CORS).
- **Tailscale Funnel** publica cada puerto con HTTPS (certificado incluido). Los puertos 3000 y 4000 no se abren en ningún firewall.
- **PM2** arranca el servidor, lo reinicia si se cae y lo vuelve a levantar si el equipo se reinicia.
- Las **imágenes** se guardan en `backend/uploads/` y los **correos son simulados** (se ven en el panel de administración, pestaña "Correos simulados").
- Las tablas se crean solas al arrancar (`sync()`); todavía no hay migraciones.

### Orden de los pasos

1. Revisar el servidor y poner la zona horaria.
2. Descargar el proyecto.
3. Crear la base de datos `tatanet`.
4. Crear el archivo `.env`.
5. Instalar y compilar.
6. *(Solo si la compilación falla por memoria)* Crear 2 GB de swap.
7. Sembrar los datos iniciales (base limpia; demostración opcional).
8. Probar a mano en el puerto 4000.
9. Dejarlo corriendo con PM2.
10. **Funnel:** mover el Reproductor al 8443 y publicar TataNet en el 443.
11. Prueba final desde el celular con datos móviles (TataNet y Reproductor).
12. Respaldos automáticos.

Hasta el paso 10 el Reproductor sigue exactamente igual que hoy: TataNet solo se publica al final, cuando ya está probado.

---

## Paso 1. Revisar el servidor y poner la zona horaria

```bash
node -v          # v22.12 o más nuevo (Vite lo necesita)
npm -v
pm2 -v
psql --version
tailscale version
pm2 status       # debe aparecer el Reproductor como "online"
```

Zona horaria de México (para que los registros, los respaldos y `cron` usen la hora local; la app ya calcula "hoy" con `America/Mexico_City` por su cuenta):

```bash
sudo timedatectl set-timezone America/Mexico_City
timedatectl      # "Time zone: America/Mexico_City"
```

---

## Paso 2. Descargar el proyecto

```bash
cd ~
git clone https://github.com/regitoro/SocialNetwork.git tatanet
cd ~/tatanet
```

> Si el repositorio es **privado**, `git clone` pedirá usuario y contraseña. GitHub no acepta la contraseña normal: usa un *token* (GitHub → Settings → Developer settings → Personal access tokens, con permiso de lectura del repositorio) y pégalo como contraseña. Otra opción es agregar una *deploy key* (llave SSH de solo lectura) al repositorio y clonar con `git@github.com:regitoro/SocialNetwork.git`.

A partir de aquí, todos los comandos se corren **desde `~/tatanet`** salvo que se diga otra cosa.

---

## Paso 3. Crear la base de datos

La base `tatanet` pertenece al usuario `regi` (el mismo que ya usas). La base `reproductor` no se toca.

```bash
sudo -u postgres createdb -O regi tatanet
```

Activa la extensión `unaccent` (búsqueda sin acentos: "gomez" encuentra "Gómez") como superusuario:

```bash
sudo -u postgres psql -d tatanet -c "CREATE EXTENSION IF NOT EXISTS unaccent;"
```

Comprueba que `regi` entra por red local con contraseña (así se conecta la app):

```bash
psql -h localhost -U regi -d tatanet -c "SELECT 1;"
```

Si responde una tablita con un `1`, todo bien. Si **no sabes la contraseña** de `regi` en PostgreSQL (o nunca tuvo una), ponle una nueva:

```bash
sudo -u postgres psql -c "\password regi"
```

> Si cambias esa contraseña y el Reproductor también se conecta como `regi`, actualiza también su `.env` y reinícialo.

---

## Paso 4. Crear el archivo `.env`

El archivo `backend/.env` guarda los datos secretos (contraseñas, la clave de los tokens). **Nunca se sube a GitHub.**

### 4.1 Generar la clave secreta de los tokens

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Copia el texto largo que imprime: es tu `JWT_SECRET` (debe tener al menos 32 caracteres; este tiene 96). Usa uno **nuevo**, no el de tu computadora.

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
DB_USER=regi
DB_PASSWORD=LA_CONTRASEÑA_DE_REGI_EN_POSTGRES

JWT_SECRET=EL_TEXTO_LARGO_DEL_PASO_4_1
JWT_EXPIRES_IN=1d

PUBLIC_URL=https://regi-server.tail25aba8.ts.net
FRONTEND_URL=https://regi-server.tail25aba8.ts.net
CORS_ORIGIN=https://regi-server.tail25aba8.ts.net

ADMIN_EMAIL=TU.CORREO@uvaq.edu.mx
ADMIN_FULL_NAME=Tu Nombre Completo
ADMIN_PASSWORD=UNA_CONTRASEÑA_FUERTE_DISTINTA_DE_LA_LOCAL

ALLOWED_EMAIL_DOMAINS=uvaq.edu.mx
```

- `ADMIN_PASSWORD`: **fuerte** (12 caracteres o más, con letras, números y símbolos) y **distinta** de la que usas en tu computadora. Esta cuenta puede borrar contenido y suspender usuarios en una página pública.
- `PUBLIC_URL` y `FRONTEND_URL` van **sin** `:443` y **sin** `/` al final.

Guarda con `Ctrl + O`, Enter, y sal con `Ctrl + X`. Protege el archivo para que solo tu usuario pueda leerlo:

```bash
chmod 600 backend/.env
```

> Si al arrancar falta alguna variable (o `JWT_SECRET` es corto), el servidor **no arranca** y te dice exactamente cuál falta. `backend/.env.example` tiene esta misma sección de producción como referencia.

---

## Paso 5. Instalar y compilar

```bash
# Dependencias del backend (solo las de producción)
npm ci --prefix backend --omit=dev

# Instala las dependencias del frontend y lo compila en frontend/dist
npm run build
```

`npm run build` termina con `✓ built in ...`. Si se detiene con **`Killed`**, **`JavaScript heap out of memory`** o simplemente se corta, al servidor le faltó memoria: haz el paso 6 y vuelve a correr `npm run build`.

---

## Paso 6 (solo si la compilación falla por memoria). Crear 2 GB de swap

La *swap* es espacio del disco que Linux usa como memoria extra cuando la RAM se acaba.

```bash
free -h                              # mira la fila "Swap": hoy debe decir 0B
sudo fallocate -l 2G /swapfile       # reserva un archivo de 2 GB
sudo chmod 600 /swapfile             # solo root puede leerlo
sudo mkswap /swapfile                # lo prepara como swap
sudo swapon /swapfile                # lo activa ya
free -h                              # ahora "Swap" debe decir 2.0Gi
```

Para que siga activa después de reiniciar el servidor:

```bash
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

Vuelve a compilar:

```bash
npm run build
```

---

## Paso 7. Sembrar los datos iniciales

La base del servidor empieza **limpia**: solo se crean las tablas y los datos que la app necesita para funcionar (roles, niveles, categorías del calendario y del Marketplace, canchas) y tu usuario Administrador con los datos de `ADMIN_*` del `.env`.

```bash
npm run seed --prefix backend
```

Termina con `Seed terminado.`. Se puede correr varias veces sin duplicar nada.

### Opcional: datos de demostración

> **Todavía no existe.** Cuando se cree el seed de demostración (con dos administradores y usuarios `@uvaq.edu.mx` ficticios, listados en `DEMO.md`), se correrá así:
>
> ```bash
> npm run seed:demo --prefix backend -- --allow-production
> ```
>
> Solo **agrega** usuarios y contenido de ejemplo para la presentación; **no borra nada** de lo que ya exista. El `--allow-production` es una confirmación a propósito para que no se corra en el servidor por accidente.

---

## Paso 8. Probar a mano en el puerto 4000

```bash
npm start
```

Debe decir:

```
Frontend servido desde /home/regi/tatanet/frontend/dist
Conexión a la base de datos establecida.
Servidor corriendo en http://localhost:4000 (production)
```

Abre **otra** terminal SSH y prueba:

```bash
curl http://localhost:4000/api/health          # {"status":"ok"}
curl -I http://localhost:4000/feed             # HTTP/1.1 200 OK (la app de React)
```

Vuelve a la primera terminal y detén el servidor con `Ctrl + C`.

---

## Paso 9. Dejarlo corriendo con PM2

```bash
pm2 start ecosystem.config.cjs
pm2 status
```

Deben aparecer **los dos**: el Reproductor y `tatanet`, ambos **online**. Guarda la lista para que PM2 levante los dos al reiniciar el servidor:

```bash
pm2 save
```

> `pm2 startup` seguramente ya lo configuraste para el Reproductor. Si `pm2 startup` imprime un comando que empieza con `sudo env PATH=...`, cópialo, ejecútalo y vuelve a correr `pm2 save`.

Para que los registros no llenen el disco (si no lo tenías ya; sirve para los dos proyectos):

```bash
pm2 install pm2-logrotate
```

> Con dos proyectos en PM2, usa siempre el **nombre**: `pm2 restart tatanet`, `pm2 logs tatanet`. Evita `pm2 restart all` o `pm2 delete all`, que también afectan al Reproductor.

---

## Paso 10. Funnel: mover el Reproductor al 8443 y publicar TataNet

> La sintaxis de `tailscale funnel` ha cambiado entre versiones. Si un comando falla o no reconoce una opción, revisa `tailscale funnel --help` (y `tailscale version`) y adapta el comando con la misma idea: **443 → 4000** y **8443 → 3000**.

### 10.1 Revisar el estado actual

```bash
tailscale funnel status
```

Debe mostrar algo como `https://regi-server.tail25aba8.ts.net (Funnel on)` → `proxy http://127.0.0.1:3000` (el Reproductor). Anota lo que diga, por si hay que regresar.

### 10.2 Mover el Reproductor al puerto 8443

```bash
sudo tailscale funnel --https=443 off
sudo tailscale funnel --bg --https=8443 3000
```

Desde este momento el Reproductor está en `https://regi-server.tail25aba8.ts.net:8443/`.

> **Si el Reproductor guarda URLs absolutas** (por ejemplo `PUBLIC_URL`, `FRONTEND_URL` o una URL de la API en su `.env`, o en su frontend compilado), hay que cambiarlas a `https://regi-server.tail25aba8.ts.net:8443`, recompilar si aplica y reiniciarlo con `pm2 restart <nombre-del-reproductor>`. Para buscarlas:
>
> ```bash
> grep -rn "tail25aba8" ~/Reproductor-de-Musica --include=.env* --include=*.js --include=*.json -l --exclude-dir=node_modules
> ```

### 10.3 Publicar TataNet en la dirección principal

```bash
sudo tailscale funnel --bg --https=443 4000
```

### 10.4 Verificar

```bash
tailscale funnel status
```

Debe mostrar las dos:

```
https://regi-server.tail25aba8.ts.net (Funnel on)
|-- / proxy http://127.0.0.1:4000

https://regi-server.tail25aba8.ts.net:8443 (Funnel on)
|-- / proxy http://127.0.0.1:3000
```

`--bg` deja las dos publicaciones activas aunque cierres la terminal y después de reiniciar el servidor.

### Si algo sale mal y quieres regresar como estaba

```bash
sudo tailscale funnel --https=443 off
sudo tailscale funnel --https=8443 off
sudo tailscale funnel --bg --https=443 3000      # el Reproductor otra vez en la dirección principal
```

---

## Paso 11. Prueba final

Desde el **celular con datos móviles** (apaga el Wi-Fi de tu casa: así compruebas que funciona desde internet y no solo desde tu red o tu Tailscale):

1. Abre **https://regi-server.tail25aba8.ts.net/** → debe aparecer el login de TataNet.
2. Inicia sesión con `ADMIN_EMAIL` y `ADMIN_PASSWORD`.
3. Publica algo con una foto y comprueba que la imagen se ve.
4. Recarga la página estando en el Feed o en tu perfil: debe seguir en la misma página (no un error 404).
5. Abre **https://regi-server.tail25aba8.ts.net:8443/** → el Reproductor de Música debe funcionar como siempre (reproducir algo).

Para probar el tiempo real, abre TataNet también en la computadora con otro usuario: una solicitud de amistad o un mensaje de chat debe aparecer al instante en el otro dispositivo.

### Primeros pasos en la app

1. **Crea un segundo administrador** (Panel de administración → Usuarios → "Crear usuario" y después cámbiale el rol a Administrador). El proyecto necesita al menos dos: un administrador no ve los reportes sobre sí mismo, así que, si solo hay uno y lo reportan, nadie puede revisar ese reporte.
2. La contraseña temporal del usuario creado se muestra una sola vez (y queda en "Correos simulados").

---

## Paso 12. Respaldos automáticos

Se respaldan dos cosas: **la base de datos `tatanet`** y **las imágenes** (`backend/uploads/`). El código ya está en GitHub. Se conservan los **últimos 7** de cada uno.

### 12.1 Crear el script

```bash
mkdir -p ~/tatanet-backups
nano ~/tatanet-backups/backup.sh
```

Pega esto:

```bash
#!/bin/bash
# Respaldo diario de TataNet: base de datos + imágenes. Conserva los últimos 7 de cada uno.
set -euo pipefail
DIR="$HOME/tatanet-backups"
STAMP=$(date +%F_%H%M)

# Base de datos (formato comprimido de PostgreSQL). regi es el dueño de la base: no necesita sudo.
pg_dump -Fc -d tatanet -f "$DIR/tatanet-$STAMP.dump"

# Imágenes
tar -czf "$DIR/uploads-$STAMP.tar.gz" -C "$HOME/tatanet/backend" uploads

# Deja solo los 7 más recientes de cada tipo
ls -1t "$DIR"/tatanet-*.dump    | tail -n +8 | xargs -r rm --
ls -1t "$DIR"/uploads-*.tar.gz  | tail -n +8 | xargs -r rm --

echo "$(date '+%F %T') respaldo OK: tatanet-$STAMP.dump y uploads-$STAMP.tar.gz"
```

Guarda (`Ctrl + O`, Enter, `Ctrl + X`), dale permiso de ejecución y pruébalo:

```bash
chmod +x ~/tatanet-backups/backup.sh
~/tatanet-backups/backup.sh
ls -lh ~/tatanet-backups
```

> Si `pg_dump` pide contraseña o dice `Peer authentication failed`, crea `~/.pgpass` para que la use sola (cambia la contraseña) y cambia la línea de `pg_dump` del script por `pg_dump -Fc -h localhost -U regi -d tatanet -f "$DIR/tatanet-$STAMP.dump"`:
>
> ```bash
> echo 'localhost:5432:tatanet:regi:LA_CONTRASEÑA_DE_REGI' > ~/.pgpass && chmod 600 ~/.pgpass
> ```

### 12.2 Programarlo todos los días a las 3:00 a. m.

```bash
crontab -e
```

(Si pregunta qué editor usar, elige `nano`.) Agrega al final esta línea, guarda y sal:

```
0 3 * * * $HOME/tatanet-backups/backup.sh >> $HOME/tatanet-backups/backup.log 2>&1
```

Al día siguiente revisa que funcionó:

```bash
tail ~/tatanet-backups/backup.log
ls -lh ~/tatanet-backups
```

> Copia de vez en cuando los respaldos **fuera del servidor** (desde tu computadora: `scp regi@regi-server:~/tatanet-backups/* .`). Si el disco falla, un respaldo en el mismo disco no sirve.

### 12.3 Restaurar un respaldo

```bash
pm2 stop tatanet

# Base de datos (reemplaza el contenido actual por el del respaldo)
pg_restore --clean --if-exists --no-owner -d tatanet ~/tatanet-backups/tatanet-AAAA-MM-DD_HHMM.dump

# Imágenes
tar -xzf ~/tatanet-backups/uploads-AAAA-MM-DD_HHMM.tar.gz -C ~/tatanet/backend

pm2 start tatanet
```

---

## Actualizar después de hacer cambios

En tu computadora: commit y `git push`. Luego, en el servidor:

```bash
cd ~/tatanet
npm run deploy
```

`npm run deploy` hace, en orden:

1. `git pull --ff-only`: descarga los cambios de GitHub (se detiene si hay cambios locales en el servidor).
2. `npm ci --prefix backend --omit=dev`: instala exactamente las dependencias del backend.
3. `npm run build`: instala las del frontend y lo vuelve a compilar.
4. `pm2 startOrReload ecosystem.config.cjs --update-env` y `pm2 save`: reinicia **solo** `tatanet` con el código nuevo (el Reproductor no se toca).

> Si un cambio modifica **columnas** de una tabla que ya existe, `sync()` no las cambia: hay que aplicarlas a mano en PostgreSQL (todavía no hay migraciones). **Nunca** uses `npm run db:reset` en el servidor: borra todo (y además solo funciona en desarrollo).

---

## Ver los registros (logs)

```bash
pm2 logs tatanet              # en vivo (salir con Ctrl + C)
pm2 logs tatanet --lines 200  # las últimas 200 líneas
pm2 logs tatanet --err        # solo los errores
pm2 status                    # ¿está online? ¿cuántas veces se reinició?
pm2 monit                     # memoria y CPU en vivo
```

```bash
pm2 restart tatanet   # reiniciar
pm2 stop tatanet      # detener
pm2 start tatanet     # volver a arrancar
```

---

## Si algo falla

Lo primero siempre: **`pm2 logs tatanet --lines 100`**. El mensaje casi siempre dice qué pasa.

| Síntoma | Causa probable | Qué hacer |
|---|---|---|
| `No se puede arrancar en producción. Revisa el archivo backend/.env` | Falta una variable o `JWT_SECRET` es corto | Corrige lo que dice la lista en `backend/.env` y `pm2 restart tatanet` |
| `Falta la extensión "unaccent"` | No se activó en el paso 3 | `sudo -u postgres psql -d tatanet -c "CREATE EXTENSION IF NOT EXISTS unaccent;"` y `pm2 restart tatanet` |
| `password authentication failed for user "regi"` | `DB_PASSWORD` no coincide | Revisa el `.env`, o pon una nueva con `sudo -u postgres psql -c "\password regi"` (y actualiza el Reproductor si usa la misma) |
| `database "tatanet" does not exist` | Falta el paso 3 | `sudo -u postgres createdb -O regi tatanet` |
| `ECONNREFUSED 127.0.0.1:5432` | PostgreSQL está apagado | `sudo systemctl start postgresql` (y `sudo systemctl enable postgresql`) |
| `npm run build` termina en `Killed` o `heap out of memory` | Falta memoria | Paso 6 (swap) y vuelve a compilar |
| `SERVE_FRONTEND=true pero no existe .../index.html` | No se compiló el frontend | `npm run build` y `pm2 restart tatanet` |
| `EADDRINUSE: address already in use :::4000` | Algo ya usa el puerto 4000 (¿un `npm start` que quedó abierto?) | `sudo lsof -i :4000` para ver qué es y ciérralo |
| `EADDRINUSE ... :::3000` en los logs de TataNet | `PORT` no se leyó y chocó con el Reproductor | Revisa que `backend/.env` diga `PORT=4000` |
| `pm2 status` muestra `errored` o muchos reinicios | El servidor falla al arrancar | `pm2 logs tatanet --err` y busca el error en esta tabla |
| `curl http://localhost:4000/api/health` responde, pero la página no abre desde internet | Funnel | `tailscale funnel status`; repite el paso 10.3 |
| El Reproductor ya no abre en `:8443` | Funnel o URLs absolutas | `tailscale funnel status` (repite el paso 10.2) y revisa la nota de URLs absolutas |
| Abre en la computadora pero no en el celular con datos móviles | Funnel apagado (la computadora entra por Tailscale) | `tailscale funnel status` debe decir **Funnel on** en las dos |
| `{"status":"error"}` (503) en `/api/health` | La API funciona pero la base de datos no | Revisa PostgreSQL (fila de `ECONNREFUSED`) |
| Las imágenes salen rotas | `PUBLIC_URL` incorrecta | Exactamente `https://regi-server.tail25aba8.ts.net`, sin `/` al final; `pm2 restart tatanet` |
| Las notificaciones o el chat no llegan en tiempo real | El socket no conecta | En el navegador, F12 → Consola. Revisa `PUBLIC_URL` y reinicia |
| Tras un `npm run deploy` se ve la versión vieja | Caché del navegador | `Ctrl + Shift + R` |
| `git pull` dice "Not possible to fast-forward" o habla de cambios locales | Se editó un archivo en el servidor | `git status`; si no lo necesitas: `git checkout -- .` y repite `npm run deploy` |
| "Demasiados intentos" o "Demasiadas peticiones" al iniciar sesión | Límite de seguridad por IP | Espera 15 minutos o `pm2 restart tatanet` |
| Un comando de `tailscale funnel` no reconoce una opción | Cambió la sintaxis en tu versión | `tailscale funnel --help` |

### Volver a la versión anterior del código

```bash
cd ~/tatanet
git log --oneline -5             # busca el commit que funcionaba
git checkout <id-del-commit>     # ej. git checkout 81b388f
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
