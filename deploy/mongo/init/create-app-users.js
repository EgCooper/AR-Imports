// Crea un usuario por ambiente con permisos solo sobre su propia base. La imagen
// oficial de mongo lo ejecuta con mongosh como root, únicamente la primera vez que
// el contenedor arranca con el volumen de datos vacío.
const environments = [
  { database: 'ar_prod', password: process.env.MONGO_PROD_PASSWORD },
  { database: 'ar_staging', password: process.env.MONGO_STAGING_PASSWORD },
];

for (const { database, password } of environments) {
  if (!password) {
    throw new Error(`Falta la contraseña del usuario ${database}`);
  }

  db.getSiblingDB(database).createUser({
    user: database,
    pwd: password,
    roles: [{ role: 'readWrite', db: database }],
  });
  print(`Usuario ${database} creado`);
}
