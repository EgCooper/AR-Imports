import 'dotenv/config';

import { parseArgs } from 'node:util';

import bcrypt from 'bcryptjs';

import { closeDB, connectDB } from '../config/mongo.js';
import { createUser, ensureUserIndexes, findByEmail } from '../models/userModel.js';
import { isValidEmail, normalizeEmail, validatePassword } from '../utils/validators.js';

const USAGE =
  'Uso: npm run create-user -- --email usuario@dominio.com --nombre "Nombre Apellido"\n' +
  'La contraseña se pide por consola. Sin terminal interactiva, defínela en NEW_USER_PASSWORD.';

/**
 * Lee una línea desde la terminal sin mostrar lo que se escribe.
 * @param {string} label
 * @returns {Promise<string>}
 */
function promptHidden(label) {
  return new Promise((resolve, reject) => {
    const { stdin, stdout } = process;
    let value = '';

    const finish = (callback) => {
      stdin.off('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write('\n');
      callback();
    };

    function onData(chunk) {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') {
          finish(() => resolve(value));
          return;
        }
        if (char === '\u0003') {
          finish(() => reject(new Error('Cancelado')));
          return;
        }
        value = char === '\u007f' || char === '\b' ? value.slice(0, -1) : value + char;
      }
    }

    stdout.write(label);
    stdin.setEncoding('utf8');
    stdin.setRawMode(true);
    stdin.resume();
    stdin.on('data', onData);
  });
}

async function readPassword() {
  if (process.env.NEW_USER_PASSWORD) return process.env.NEW_USER_PASSWORD;

  if (!process.stdin.isTTY) {
    throw new Error('Sin terminal interactiva: define la contraseña en NEW_USER_PASSWORD');
  }

  const password = await promptHidden('Contraseña: ');
  const confirmation = await promptHidden('Repite la contraseña: ');
  if (password !== confirmation) {
    throw new Error('Las contraseñas no coinciden');
  }
  return password;
}

async function main() {
  const { values } = parseArgs({
    options: {
      email: { type: 'string' },
      nombre: { type: 'string' },
    },
  });

  const email = normalizeEmail(values.email);
  const nombre = String(values.nombre ?? '').trim();

  if (!nombre || !isValidEmail(email)) {
    console.error(USAGE);
    return 1;
  }

  const password = await readPassword();
  const passwordCheck = validatePassword(password);
  if (!passwordCheck.ok) {
    console.error(passwordCheck.message);
    return 1;
  }

  await connectDB();
  await ensureUserIndexes();

  if (await findByEmail(email)) {
    console.error(`Ya existe un usuario con el email ${email}`);
    return 1;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const result = await createUser({
    nombre,
    email,
    passwordHash,
    fechaCreacion: new Date(),
  });

  console.log(`Usuario creado: ${nombre} <${email}> (id ${result.insertedId})`);
  return 0;
}

try {
  process.exitCode = await main();
} catch (error) {
  if (error.code === 11000) {
    console.error('Ya existe un usuario con ese email');
  } else if (String(error.code).startsWith('ERR_PARSE_ARGS')) {
    console.error(USAGE);
  } else {
    console.error(error.message);
  }
  process.exitCode = 1;
} finally {
  await closeDB();
}
