import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import './setup.js';
import { getTrustProxy, isWeakJwtSecret } from '../src/config/env.js';

describe('env', () => {
  const originalTrustProxy = process.env.TRUST_PROXY;

  afterEach(() => {
    if (originalTrustProxy === undefined) {
      delete process.env.TRUST_PROXY;
    } else {
      process.env.TRUST_PROXY = originalTrustProxy;
    }
  });

  it('isWeakJwtSecret rechaza secretos cortos y el valor de .env.example', () => {
    assert.equal(isWeakJwtSecret(undefined), true);
    assert.equal(isWeakJwtSecret('corto'), true);
    assert.equal(isWeakJwtSecret('cambia_este_secreto_por_uno_largo_y_aleatorio'), true);
    assert.equal(isWeakJwtSecret('a'.repeat(32)), false);
  });

  it('getTrustProxy usa 1 salto por defecto y acepta número o lista', () => {
    delete process.env.TRUST_PROXY;
    assert.equal(getTrustProxy(), 1);
    process.env.TRUST_PROXY = '2';
    assert.equal(getTrustProxy(), 2);
    process.env.TRUST_PROXY = 'loopback';
    assert.equal(getTrustProxy(), 'loopback');
  });
});
