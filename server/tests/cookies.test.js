import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import './setup.js';

// COOKIE_PREFIX se lee al cargar el módulo: definirlo antes del import dinámico.
process.env.COOKIE_PREFIX = 'stg_';
const { clearAuthCookies, getAccessTokenFromRequest, getRefreshTokenFromRequest, setAuthCookies } =
  await import('../src/utils/cookies.js');

function fakeResponse() {
  const calls = [];
  return {
    calls,
    cookie: (name) => calls.push(['set', name]),
    clearCookie: (name) => calls.push(['clear', name]),
  };
}

describe('cookies con COOKIE_PREFIX', () => {
  it('escribe y borra cookies con el prefijo', () => {
    const res = fakeResponse();
    setAuthCookies(res, 'a', 'r');
    clearAuthCookies(res);
    assert.deepEqual(res.calls, [
      ['set', 'stg_accessToken'],
      ['set', 'stg_refreshToken'],
      ['clear', 'stg_accessToken'],
      ['clear', 'stg_refreshToken'],
    ]);
  });

  it('ignora las cookies de otro ambiente en el mismo host', () => {
    const req = {
      headers: {},
      cookies: { accessToken: 'prod', refreshToken: 'prod', stg_accessToken: 'stg' },
    };
    assert.equal(getAccessTokenFromRequest(req), 'stg');
    assert.equal(getRefreshTokenFromRequest(req), null);
  });
});
