# ARR-Imports

Sistema ERP para la gestión de vehículos importados desde EEUU a Bolivia.

## Estructura del proyecto

```
ARR-Imports/
├── server/          → Backend (Node.js + Express + MongoDB)
│   ├── src/
│   ├── package.json
│   └── .env
├── client/          → Frontend (React)
│   ├── src/
│   └── package.json
└── deploy/          → Plantillas de despliegue (nginx)
```

Requiere Node.js 20.19 o superior (recomendado: 24 LTS, ver `.nvmrc`).

## Backend (`server/`)

```bash
cd server
cp .env.example .env   # configurar variables (JWT_SECRET: openssl rand -hex 48)
npm install
npm run dev            # http://localhost:3001
```

### Crear usuarios

No hay pantalla de registro. Los usuarios se crean desde el servidor:

```bash
cd server
npm run create-user -- --email usuario@dominio.com --nombre "Nombre Apellido"
```

La contraseña se pide por consola (mínimo 8 caracteres, con letras y números).

## Frontend (`client/`)

```bash
cd client
cp .env.example .env   # opcional
npm install
npm run dev            # http://localhost:5173
```

## API

Base URL: `http://localhost:3001/api`

## Despliegue en VPS

Guía paso a paso en [`deploy/README.md`](deploy/README.md). Producción y pruebas corren
en la misma VPS: MongoDB en Docker, Node con PM2 y nginx con HTTPS. Lo esencial:

- HTTPS es obligatorio, también en pruebas: con `NODE_ENV=production` las cookies de
  sesión son `Secure`.
- Un solo proceso de Node por ambiente (PM2 en modo fork, no cluster): el límite de
  peticiones y la cuota de subida se guardan en memoria.
- Respaldar la base de MongoDB y la carpeta de uploads (`UPLOAD_DIR`).
