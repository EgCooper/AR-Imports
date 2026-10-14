// Las cookies no distinguen puerto: si dos ambientes comparten host (https://IP y
// https://IP:8443), COOKIE_PREFIX evita que una sesión pise a la otra.
const COOKIE_PREFIX = process.env.COOKIE_PREFIX || '';
const ACCESS_COOKIE = `${COOKIE_PREFIX}accessToken`;
const REFRESH_COOKIE = `${COOKIE_PREFIX}refreshToken`;

function cookieOptions(maxAgeMs) {
  const isProduction = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'strict' : 'lax',
    path: '/',
    maxAge: maxAgeMs,
  };
}

export function setAuthCookies(res, accessToken, refreshToken) {
  res.cookie(ACCESS_COOKIE, accessToken, cookieOptions(15 * 60 * 1000));
  res.cookie(REFRESH_COOKIE, refreshToken, cookieOptions(7 * 24 * 60 * 60 * 1000));
}

export function clearAuthCookies(res) {
  res.clearCookie(ACCESS_COOKIE, { path: '/' });
  res.clearCookie(REFRESH_COOKIE, { path: '/' });
}

export function getAccessTokenFromRequest(req) {
  if (req.cookies?.[ACCESS_COOKIE]) {
    return req.cookies[ACCESS_COOKIE];
  }
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export function getRefreshTokenFromRequest(req) {
  return req.cookies?.[REFRESH_COOKIE] ?? null;
}
