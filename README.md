# ARR-Imports

ERP para gestionar vehículos importados de EE. UU. a Bolivia. Permite cotizar vehículos, registrar clientes, seguir el estado de cada vehículo y administrar abonos, comprobantes y reportes.

## Arquitectura

| Servicio | Lenguaje y herramientas | Función |
| --- | --- | --- |
| Frontend (`client/`) | JavaScript (JSX), React, Vite, Tailwind CSS y nginx | Vite compila la interfaz. [nginx](client/nginx.conf) sirve la web y reenvía `/api` y `/uploads` a Express. |
| Backend (`server/`) | JavaScript, Node.js 24 y Express | API REST para la sesión, clientes, cotizaciones, pagos y archivos. |
| Base de datos (`mongo`) | MongoDB 8 | Guarda los registros del ERP. [`mongo-init.js`](mongo-init.js) crea la cuenta que usa Express. |

[`docker-compose.yml`](docker-compose.yml) construye el frontend y el backend con sus Dockerfiles, conecta los tres servicios y publica la web en `http://localhost:8080`. Los volúmenes `mongo_data` y `uploads` conservan los registros y archivos.

## Flujo de desarrollo

Necesitas Git y Docker con Compose v2. Para ejecutar las pruebas en tu equipo, usa Node.js 24.

### 1. Clonar y configurar el entorno

Sustituye `nombre_rama` por la rama de trabajo que contiene el Compose.

```sh
git clone https://github.com/EgCooper/AR-Imports.git
cd AR-Imports
git switch nombre_rama
```

Copia [`.env.example`](.env.example) a `.env` en la raíz. Usa `cp .env.example .env` en Linux o `Copy-Item .env.example .env` en PowerShell. Ejecuta este comando tres veces y usa un resultado distinto para `MONGO_ROOT_PASSWORD`, `MONGO_APP_PASSWORD` y `JWT_SECRET`. Mantén `CORS_ORIGIN=http://localhost:8080` para la prueba local.

```sh
docker run --rm node:24-bookworm-slim node -p "require('node:crypto').randomBytes(48).toString('hex')"
```

### 2. Levantar la aplicación

```sh
docker compose up -d --build
```

Cuando [la API](http://localhost:8080/api/ready) devuelva `ready`, crea el usuario del ERP. Este paso se hace una vez por base de datos.

```sh
docker compose exec backend npm run create-user -- --email admin@local.test --nombre "Admin Local"
```

Introduce una contraseña de al menos 8 caracteres, con letras y números. Entra en [http://localhost:8080](http://localhost:8080) con esa cuenta.

### 3. Aplicar cambios y ejecutar pruebas

Después de editar el frontend o el backend, vuelve a ejecutar `docker compose up -d --build` desde la raíz. Si solo cambió el backend, ejecuta también `docker compose restart frontend` para que nginx vuelva a resolver su dirección. Comprueba que [la API](http://localhost:8080/api/ready) diga `ready` y prueba el flujo que modificaste.

Instala las dependencias de pruebas la primera vez o si cambian los archivos `package-lock.json`.

```sh
npm --prefix server ci
npm --prefix client ci
npm --prefix server test
npm --prefix client test
```

En PowerShell puedes usar `npm.cmd`. Para las pruebas de integración, ejecuta `npm --prefix server run test:integration` con MongoDB de pruebas en `127.0.0.1:27017`. Si todavía necesitas esa instancia temporal, usa estos comandos.

```sh
docker run -d --rm --name ar-imports-mongo-test -p 127.0.0.1:27017:27017 mongo:8.0
npm --prefix server run test:integration
docker stop ar-imports-mongo-test
```

### 4. Guardar y subir los cambios

Revisa `git status` antes de agregar los archivos. `.env.example` se versiona como plantilla y `.env` queda en tu equipo con las contraseñas reales.

```sh
git status
git add .
git commit -m "Describe el cambio"
git push -u origin nombre_rama
```

Usa `git add .` cuando todos los archivos listados pertenezcan al cambio. Después del primer `push -u` en esa rama, basta con `git push`.
