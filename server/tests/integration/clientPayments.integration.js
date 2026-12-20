import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, it } from 'node:test';

import bcrypt from 'bcryptjs';
import request from 'supertest';

const databaseName = `arr_imports_test_${randomUUID().replaceAll('-', '')}`;
const mongoUrl = new URL(process.env.TEST_DATABASE_URL || 'mongodb://127.0.0.1:27017');
if (mongoUrl.username && !mongoUrl.searchParams.has('authSource')) {
  mongoUrl.searchParams.set('authSource', mongoUrl.pathname.slice(1) || 'admin');
}
mongoUrl.pathname = `/${databaseName}`;

const clientFields = {
  nombreCompleto: 'Cliente de prueba',
  telefono: '70000000',
  vin: 'VINDEPRUEBA',
  costoTotalPactado: 1000,
};

let session;
let database;
let closeDB;
let createClient;
let uploadsDir;

before(async () => {
  uploadsDir = await mkdtemp(join(tmpdir(), 'arr-imports-test-'));
  process.env.DATABASE_URL = mongoUrl.href;
  process.env.JWT_SECRET = 'test-jwt-secret-with-at-least-32-characters';
  process.env.NODE_ENV = 'test';
  process.env.LOG_LEVEL = 'silent';
  process.env.UPLOAD_DIR = uploadsDir;

  const mongo = await import('../../src/config/mongo.js');
  closeDB = mongo.closeDB;
  database = await mongo.connectDB();
  assert.equal(database.databaseName, databaseName);

  const { createApp } = await import('../../src/createApp.js');
  const { createUser } = await import('../../src/models/userModel.js');
  ({ createClient } = await import('../../src/models/clientModel.js'));

  const email = 'operador@example.test';
  const password = 'Prueba1234';
  await createUser({ nombre: 'Operador de prueba', email, passwordHash: await bcrypt.hash(password, 4) });
  session = request.agent(createApp());
  await session.post('/api/auth/login').send({ email, password }).expect(200);
});

after(async () => {
  try {
    if (database?.databaseName === databaseName) await database.dropDatabase();
  } finally {
    await Promise.all([closeDB?.(), uploadsDir && rm(uploadsDir, { recursive: true, force: true })]);
  }
});

it('registra y consulta un cliente sin lote y conserva los ceros iniciales del CI', async () => {
  const ci = '0012345';
  const created = await session.post('/api/clients').send({ ...clientFields, ci }).expect(201);
  assert.equal(created.body.data.ci, ci);

  const id = created.body.data.id;
  const loaded = await session.get(`/api/clients/${id}`).expect(200);
  assert.equal(loaded.body.data.ci, ci);
  assert.equal(loaded.body.data.lote, null);

  await session.patch(`/api/clients/${id}`).send({ ...clientFields, ci: '0098765' }).expect(200);
  const updated = await session.get(`/api/clients/${id}`).expect(200);
  assert.equal(updated.body.data.ci, '0098765');
});

it('exige un CI de texto en el alta y permite editar clientes antiguos sin CI', async () => {
  for (const ci of [undefined, '   ', 12345]) {
    await session.post('/api/clients').send({ ...clientFields, ci }).expect(400);
  }

  const { insertedId } = await createClient({ ...clientFields, lote: 'L-001' });
  const edited = await session
    .patch(`/api/clients/${insertedId}`)
    .send({ ...clientFields, telefono: '70000001' })
    .expect(200);
  assert.equal(edited.body.data.telefono, '70000001');
  assert.equal(edited.body.data.lote, 'L-001');
});

it('descuenta un abono del saldo y restaura el saldo al anularlo', async () => {
  const { insertedId } = await createClient({ ...clientFields, ci: '0012346' });
  const clienteId = insertedId.toString();
  const summaryUrl = `/api/payments/summary/${clienteId}`;
  const initial = await session.get(summaryUrl).expect(200);
  assert.equal(initial.body.data.resumenFinanciero.saldoPendiente, 1000);

  const payment = await session
    .post('/api/payments')
    .send({ clienteId, monto: 250, concepto: 'PAGO_INICIAL', metodoPago: 'EFECTIVO' })
    .expect(201);
  const paymentId = payment.body.data.id;
  const paid = await session.get(summaryUrl).expect(200);
  assert.equal(paid.body.data.resumenFinanciero.totalPagado, 250);
  assert.equal(paid.body.data.resumenFinanciero.saldoPendiente, 750);

  await session.post(`/api/payments/${paymentId}/void`).send({ motivo: 'Prueba' }).expect(200);
  const voided = await session.get(summaryUrl).expect(200);
  assert.equal(voided.body.data.resumenFinanciero.totalPagado, 0);
  assert.equal(voided.body.data.resumenFinanciero.saldoPendiente, 1000);
  assert.equal(voided.body.data.historialAbonos[0].id, paymentId);
  assert.equal(voided.body.data.historialAbonos[0].anulado, true);
});
