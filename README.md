# ARR-Imports

Sistema ERP para la gestión de vehículos importados desde EEUU a Bolivia.

## Estructura del proyecto

```
ARR-Imports/
├── server/          → Backend (Node.js + Express + MongoDB)
└── client/          → Frontend (React + Vite)
```

Para ejecutar el proyecto en local necesitas Node.js 20.19 o superior y una instancia de MongoDB. El archivo `.nvmrc` indica la versión de Node.js recomendada.

## Backend (`server/`)

Crea el .env en base al ejemplo y apunta a direcciones que usen tus servicios

Entra en `server` e instala las dependencias.

```bash
cd server
npm ci
```
```bash
npm run dev
```

### Crear usuarios

Crea el usuario desde la carpeta `server`.

```bash
npm run create-user -- --email usuario@dominio.com --nombre "Nombre Apellido"
```

La contraseña se pide por consola (mínimo 8 caracteres, con letras y números).

## Frontend (`client/`)

Desde la raíz del proyecto, en otra terminal, ejecuta estos comandos.

```bash
cd client
npm ci
npm run dev
```

Abre [http://localhost:5173](http://localhost:5173). La API está en `http://localhost:3001/api`. Para comprobar que MongoDB responde, abre [http://localhost:3001/api/ready](http://localhost:3001/api/ready).

## Pruebas

Ejecuta `npm test` desde `server` y desde `client` para correr las pruebas de cada parte.

Desde `server`, ejecuta `npm run test:integration` para probar clientes y pagos contra MongoDB. La suite usa `mongodb://127.0.0.1:27017` por defecto. Puedes apuntarla a otra instancia de pruebas con `TEST_DATABASE_URL`. La suite crea y elimina una base temporal propia en cada ejecución.
