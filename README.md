# SocialNetwork

Red social con backend en **Node.js + Express + Sequelize (PostgreSQL)** y frontend en **React + Vite + Tailwind**.

```
SocialNetwork/
├── backend/    API REST (puerto 3000)
└── frontend/   App React (puerto 5173)
```

## Requisitos

- [Node.js](https://nodejs.org/) 20 o superior
- [PostgreSQL](https://www.postgresql.org/) corriendo en local

## 1. Crear la base de datos

Crea una base de datos vacía en PostgreSQL (con pgAdmin o `psql`):

```sql
CREATE DATABASE "SocialNetwork";
```

No hace falta crear tablas: el backend las genera al arrancar.

## 2. Configurar las variables de entorno

Copia los archivos de ejemplo y edítalos:

```powershell
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

En `backend/.env` llena como mínimo:

| Variable | Qué poner |
| --- | --- |
| `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Datos de tu base de PostgreSQL |
| `JWT_SECRET` | Un secreto largo. Genera uno con `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `ADMIN_EMAIL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD` | Datos del usuario Administrador inicial |

Deja `PORT=3000` y `CORS_ORIGIN=http://localhost:5173` para que coincidan con el frontend.

## 3. Levantar el backend

En una terminal:

```powershell
cd backend
npm install
npm run seed   # solo la primera vez: crea los roles y el usuario Administrador
npm run dev
```

Si todo va bien verás:

```
Conexión a la base de datos establecida.
Servidor corriendo en http://localhost:3000
```

## 4. Levantar el frontend

En **otra** terminal (deja la del backend abierta):

```powershell
cd frontend
npm install
npm run dev
```

Abre **http://localhost:5173**.

## 5. Probar el login

- **Administrador:** entra en `/login` con el `ADMIN_EMAIL` y `ADMIN_PASSWORD` de tu `backend/.env`. Tiene acceso a `/admin`.
- **Alumno:** crea una cuenta en `/registro` (contraseña de mínimo 8 caracteres) y luego inicia sesión.

Después del login la app te lleva a las páginas protegidas (`/feed`, `/perfil`, `/chat`, ...).

## Scripts

| Carpeta | Comando | Qué hace |
| --- | --- | --- |
| `backend` | `npm run dev` | Inicia la API con recarga automática (nodemon) |
| `backend` | `npm start` | Inicia la API sin recarga |
| `backend` | `npm run seed` | Crea roles, niveles de visibilidad y Administrador (se puede correr varias veces sin duplicar) |
| `backend` | `npm run test:posts` | Prueba de extremo a extremo de `/api/posts` (requiere el backend corriendo) |
| `backend` | `npm run test:users` | Prueba de extremo a extremo de `/api/users` (requiere el backend corriendo) |
| `backend` | `npm run db:reset` | **Solo desarrollo (`NODE_ENV=development`).** Borra y recrea todas las tablas, borra las imágenes de `uploads/` y vuelve a sembrar. **Borra todos los datos de prueba** |
| `frontend` | `npm run dev` | Inicia la app en modo desarrollo |
| `frontend` | `npm run build` | Genera la versión de producción en `dist/` |
| `frontend` | `npm run lint` | Revisa el código con oxlint |

## Problemas comunes

| Síntoma | Solución |
| --- | --- |
| `No se pudo iniciar el servidor: ...` | PostgreSQL apagado, la base no existe o credenciales incorrectas en `backend/.env` |
| `No existe el rol Alumno` al registrarse | Falta correr `npm run seed` en `backend` |
| `column "..." does not exist` | Tu base es anterior a un cambio de columnas (`sync()` no modifica tablas existentes). En desarrollo corre `npm run db:reset` en `backend` (borra los datos de prueba) |
| Error de CORS en el navegador | El frontend debe estar en el puerto del `CORS_ORIGIN` (5173) |
| Cambios en `frontend/.env` no se aplican | Reinicia `npm run dev`: Vite solo lee el `.env` al arrancar |
