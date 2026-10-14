# Despliegue en VPS (sin dominio)

Esta guía instala producción y pruebas en una sola VPS con Ubuntu 24.04:

- MongoDB corre en Docker.
- Node corre con PM2.
- nginx atiende HTTPS con un certificado de Let's Encrypt emitido para la IP del servidor.

En los comandos, reemplaza `TU_IP` por la IP pública de la VPS (p. ej. `203.0.113.10`).

## Cómo queda armado

```
                     ┌─ nginx :443  producción ─▶ Node 127.0.0.1:3001 (PM2) ─┐
Internet ──▶ TU_IP ──┼─ nginx :8443 pruebas    ─▶ Node 127.0.0.1:3002 (PM2) ─┼─▶ MongoDB 127.0.0.1:27017 (Docker)
                     └─ nginx :80   certificado y redirección a HTTPS          │   bases ar_prod y ar_staging
```

|                       | Producción                               | Pruebas                               |
| --------------------- | ---------------------------------------- | ------------------------------------- |
| URL                   | `https://TU_IP`                          | `https://TU_IP:8443`                  |
| Código (clon del repo)| `/srv/ar-imports/production`             | `/srv/ar-imports/staging`             |
| Proceso PM2           | `ar-imports-production`                  | `ar-imports-staging`                  |
| Puerto de Node        | 3001                                     | 3002                                  |
| Base y usuario Mongo  | `ar_prod`                                | `ar_staging`                          |
| Archivos subidos      | `/var/lib/ar-imports/production/uploads` | `/var/lib/ar-imports/staging/uploads` |

Los respaldos se guardan en `/var/backups/ar-imports`.

Los nombres de las carpetas `production` y `staging` importan: de ellos salen el nombre del proceso en PM2 y el ambiente que actualiza `deploy.sh`.

## Antes de empezar

- La VPS debe tener Ubuntu 24.04, al menos 2 GB de RAM y una IPv4 pública.
- MongoDB 8 exige una CPU con AVX. Este comando debe imprimir `avx`:
  ```bash
  grep -m1 -o avx /proc/cpuinfo
  ```
  Si no imprime nada, no sigas: hace falta otra VPS o una versión anterior de MongoDB.
- Necesitas acceso SSH con un usuario que tenga `sudo`. Todo se ejecuta con ese usuario, no como root. Si el proveedor solo te da root (como Contabo), empieza por el paso 0.
- Los cambios del repo, incluida la carpeta `deploy/`, tienen que estar subidos a GitHub.

## 0. Primer acceso con root (Contabo y similares)

Contabo entrega la VPS con el usuario `root` y la contraseña que elegiste al contratar. Crea un usuario normal con `sudo`, entra con tu llave SSH y después desactiva el acceso de root y por contraseña.

Desde tu PC, si todavía no tienes una llave SSH:

```bash
ssh-keygen -t ed25519
```

En la VPS, como root:

```bash
ssh root@TU_IP
adduser deploy                 # pide una contraseña: se usa para sudo
usermod -aG sudo deploy
exit
```

Desde tu PC, copia tu llave al usuario nuevo y prueba que entra sin contraseña:

```bash
ssh-copy-id deploy@TU_IP
ssh deploy@TU_IP
```

Ya dentro como `deploy`, cierra el acceso de root y por contraseña:

```bash
# Un archivo con prefijo 00- gana sobre la configuración que trae la imagen.
printf 'PermitRootLogin no\nPasswordAuthentication no\n' | sudo tee /etc/ssh/sshd_config.d/00-hardening.conf
sudo sshd -t && sudo systemctl restart ssh
```

Antes de cerrar esa sesión, abre otra terminal y confirma que `ssh deploy@TU_IP` sigue entrando. Si algo falla, el panel de Contabo tiene una consola VNC para entrar sin SSH.

Desde aquí, todos los pasos de la guía se hacen con el usuario `deploy`.

## 1. Preparar el servidor

Paquetes base y firewall:

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y nginx git curl

sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 8443/tcp
sudo ufw enable
```

Node 24 LTS y PM2:

```bash
curl -fsSL https://deb.nodesource.com/setup_24.x -o /tmp/nodesource_setup.sh
sudo bash /tmp/nodesource_setup.sh
sudo apt install -y nodejs
node -v                      # v24.x

sudo npm install -g pm2
pm2 install pm2-logrotate    # rota los logs para que no llenen el disco
```

Docker: instálalo con el repositorio oficial, siguiendo <https://docs.docker.com/engine/install/ubuntu/>. Luego verifica:

```bash
sudo docker compose version
```

Certbot: instálalo con snap. El paquete de apt es demasiado viejo para emitir certificados de IP.

```bash
sudo snap install --classic certbot
sudo ln -sf /snap/bin/certbot /usr/bin/certbot
certbot --version            # debe ser 5.4 o superior
```

## 2. Clonar el código

Crea una llave para que la VPS pueda leer el repo:

```bash
ssh-keygen -t ed25519 -C "vps-ar-imports" -f ~/.ssh/id_ed25519 -N ""
cat ~/.ssh/id_ed25519.pub
```

Agrega esa llave pública en GitHub, en el repo, en **Settings → Deploy keys**, sin permiso de escritura. Después clona el repo dos veces y crea las carpetas de archivos subidos:

```bash
sudo mkdir -p /srv/ar-imports /var/lib/ar-imports/{production,staging}/uploads
sudo chown -R "$USER": /srv/ar-imports /var/lib/ar-imports

git clone git@github.com:EgCooper/AR-Imports.git /srv/ar-imports/production
git clone git@github.com:EgCooper/AR-Imports.git /srv/ar-imports/staging
```

## 3. MongoDB

```bash
cd /srv/ar-imports/production/deploy/mongo
cp .env.example .env
chmod 600 .env
nano .env                    # completa cada valor con: openssl rand -hex 24

sudo docker compose up -d
sudo docker compose ps       # en ~1 minuto STATUS debe decir "healthy"
sudo docker compose logs mongo | grep "Usuario ar_"
```

El último comando debe mostrar `Usuario ar_prod creado` y `Usuario ar_staging creado`.

Los datos viven en el volumen de Docker `ar-imports_mongo-data`, no en la carpeta del repo. Nunca ejecutes `docker compose down -v`, porque borra ese volumen.

## 4. Configurar cada ambiente

Crea `/srv/ar-imports/production/server/.env`:

```ini
NODE_ENV=production
PORT=3001
HOST=127.0.0.1
JWT_SECRET=          # openssl rand -hex 48
DATABASE_URL=mongodb://ar_prod:MONGO_PROD_PASSWORD@127.0.0.1:27017/ar_prod
CORS_ORIGIN=https://TU_IP
UPLOAD_DIR=/var/lib/ar-imports/production/uploads
MONGO_DNS_SERVERS=system
```

Crea `/srv/ar-imports/staging/server/.env`:

```ini
NODE_ENV=production
PORT=3002
HOST=127.0.0.1
JWT_SECRET=          # otro distinto: openssl rand -hex 48
DATABASE_URL=mongodb://ar_staging:MONGO_STAGING_PASSWORD@127.0.0.1:27017/ar_staging
CORS_ORIGIN=https://TU_IP:8443
UPLOAD_DIR=/var/lib/ar-imports/staging/uploads
COOKIE_PREFIX=stg_
MONGO_DNS_SERVERS=system
```

En cada archivo:

- Reemplaza `MONGO_PROD_PASSWORD` o `MONGO_STAGING_PASSWORD` por los valores de `deploy/mongo/.env`.
- Ejecuta `chmod 600` sobre el archivo.

Hay dos valores que no pueden faltar:

- **`NODE_ENV=production`.** Sin él, el servidor y el comando `create-user` buscan una dependencia de desarrollo que no se instala.
- **`COOKIE_PREFIX` en pruebas.** Sin él, entrar a pruebas cierra la sesión de producción en el mismo navegador.

## 5. Primer despliegue

```bash
/srv/ar-imports/production/deploy/scripts/deploy.sh main
/srv/ar-imports/staging/deploy/scripts/deploy.sh main
pm2 status                   # ambos procesos "online"

pm2 startup                  # imprime un comando con sudo: cópialo y ejecútalo
pm2 save
```

Cada `deploy.sh` termina con `==> [...] Listo`. Si dice que la aplicación no respondió, revisa `pm2 logs ar-imports-production`.

## 6. Crear usuarios

Pruebas y producción tienen bases distintas, así que los usuarios se crean en cada ambiente por separado. La contraseña se pide por consola.

```bash
cd /srv/ar-imports/production/server
npm run create-user -- --email admin@empresa.com --nombre "Nombre Apellido"

cd /srv/ar-imports/staging/server
npm run create-user -- --email admin@empresa.com --nombre "Nombre Apellido"
```

## 7. nginx y certificado HTTPS

Primero instala el puerto 80, que necesita Let's Encrypt para validar la IP:

```bash
sudo rm -f /etc/nginx/sites-enabled/default
sudo mkdir -p /var/www/letsencrypt
sudo cp /srv/ar-imports/production/deploy/nginx/acme-http.conf.example /etc/nginx/sites-available/acme-http.conf
sudo ln -s /etc/nginx/sites-available/acme-http.conf /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

Haz una prueba de emisión del certificado. No guarda nada:

```bash
sudo certbot certonly --dry-run --webroot -w /var/www/letsencrypt \
  --preferred-profile shortlived --ip-address TU_IP
```

Si la prueba sale bien, emite el certificado real:

```bash
sudo certbot certonly --webroot -w /var/www/letsencrypt \
  --preferred-profile shortlived --ip-address TU_IP \
  --deploy-hook "systemctl reload nginx"
```

El certificado de IP dura 6 días. Certbot lo renueva solo a mitad de vida y recarga nginx con el `--deploy-hook`. Para comprobar la renovación:

```bash
sudo certbot renew --dry-run
systemctl list-timers | grep certbot
```

Instala la configuración HTTPS:

```bash
sudo cp /srv/ar-imports/production/deploy/nginx/ar-imports-app.conf /etc/nginx/snippets/
sed "s/TU_IP/203.0.113.10/g" /srv/ar-imports/production/deploy/nginx/ar-imports.conf.example \
  | sudo tee /etc/nginx/sites-available/ar-imports.conf >/dev/null    # usa tu IP
sudo ln -s /etc/nginx/sites-available/ar-imports.conf /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

Si más adelante cambian los archivos de `deploy/nginx/` en el repo, repite esta copia y recarga nginx.

## 8. Respaldos

El script respalda la base `ar_prod` y los archivos subidos de producción, y borra los respaldos con más de 14 días. Pruébalo una vez a mano y luego prográmalo en el cron de root:

```bash
sudo /srv/ar-imports/production/deploy/scripts/backup.sh
ls -lh /var/backups/ar-imports

sudo crontab -e
# agrega esta línea (todos los días a las 03:30):
30 3 * * * /srv/ar-imports/production/deploy/scripts/backup.sh >> /var/log/ar-imports-backup.log 2>&1
```

**Saca copias fuera de la VPS.** Si se pierde el servidor, se pierden también los respaldos guardados en él. El Auto Backup de Contabo, o el equivalente de tu proveedor, ayuda, pero restaura la VPS entera y depende del mismo proveedor. Conviene tener además una copia propia. Por ejemplo, desde tu PC:

```bash
rsync -av usuario@TU_IP:/var/backups/ar-imports/ ./respaldos-ar-imports/
```

Para leer `/var/backups/ar-imports` por rsync, el usuario necesita permiso sobre esa carpeta. Otra opción es usar `rclone` hacia un almacenamiento en la nube.

### Restaurar

```bash
cd /srv/ar-imports/production/deploy/mongo

# Base: reemplaza las colecciones de ar_prod por las del respaldo
sudo docker compose exec -T mongo sh -c 'mongorestore --quiet --archive --gzip --drop --nsInclude "ar_prod.*" --username root --password "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin' \
  < /var/backups/ar-imports/ar_prod_FECHA.archive.gz

# Archivos subidos
tar -xzf /var/backups/ar-imports/uploads_FECHA.tar.gz -C /var/lib/ar-imports/production/uploads
```

Para probar un respaldo sin tocar producción, restáuralo en la base de pruebas:

```bash
sudo docker compose exec -T mongo sh -c 'mongorestore --quiet --archive --gzip --drop --nsInclude "ar_prod.*" --nsFrom "ar_prod.*" --nsTo "ar_staging.*" --username root --password "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin' \
  < /var/backups/ar-imports/ar_prod_FECHA.archive.gz
```

## 9. Verificar

- [ ] `https://TU_IP` abre el login con candado válido, sin advertencia del navegador.
- [ ] Puedes iniciar sesión en producción y en `https://TU_IP:8443`, en el mismo navegador, sin que una sesión cierre la otra.
- [ ] Puedes crear un cliente con 5 fotos. Esto prueba el límite de subida de nginx.
- [ ] Puedes registrar un pago con comprobante y descargar el PDF del recibo y de una cotización.
- [ ] Al recargar el navegador en `/clients` no aparece un 404.
- [ ] Después de `pm2 restart ar-imports-production` la sesión sigue abierta.
- [ ] Desde tu PC, `nc -vz TU_IP 27017` y `nc -vz TU_IP 3001` fallan: MongoDB y Node no están expuestos.
- [ ] Después de `sudo reboot`, los dos ambientes vuelven a responder solos en 1 o 2 minutos.

## Operación diaria

- **Actualizar:** despliega primero en pruebas, revisa, y después en producción. Puedes pasar otra rama, p. ej. `develop`.
  ```bash
  /srv/ar-imports/staging/deploy/scripts/deploy.sh main
  /srv/ar-imports/production/deploy/scripts/deploy.sh main
  ```
- **Logs:** `pm2 logs ar-imports-production` y `pm2 status`.
- **Volver atrás:** `deploy.sh` sigue la rama. Revierte el cambio en git (`git revert`), súbelo y vuelve a desplegar.
- **Cambiar una contraseña de MongoDB:** el script de `deploy/mongo/init` solo corre la primera vez, así que el cambio es manual:
  ```bash
  cd /srv/ar-imports/production/deploy/mongo
  sudo docker compose exec mongo mongosh -u root -p --authenticationDatabase admin
  # dentro de mongosh:
  db.getSiblingDB('ar_prod').changeUserPassword('ar_prod', 'NUEVA_CONTRASEÑA')
  ```
  Después actualiza `DATABASE_URL` en `server/.env` y ejecuta `pm2 restart ar-imports-production`.

## Cuando tengas dominio

1. Crea un registro DNS A del dominio hacia `TU_IP`.
2. En nginx, cambia `server_name _;` por el dominio y obtén el certificado con `sudo certbot --nginx -d tu-dominio.com`.
3. Actualiza `CORS_ORIGIN` en `server/.env` y reinicia con PM2.

Pruebas puede pasar a un subdominio, p. ej. `staging.tu-dominio.com`.
