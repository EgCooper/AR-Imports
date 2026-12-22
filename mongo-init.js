db.getSiblingDB('ar_imports').createUser({
  user: 'cooper',
  pwd: process.env.MONGO_APP_PASSWORD,
  roles: [{ role: 'readWrite', db: 'ar_imports' }],
});