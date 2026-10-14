import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
});

let refreshPromise = null;

const REFRESH_LOCK = 'arr-imports-auth-refresh';

/**
 * Renueva la sesión una sola vez por pestaña y, con Web Locks, una a la vez entre
 * pestañas: el refresh token rota en cada uso, así que dos renovaciones simultáneas
 * con el mismo token harían que la perdedora borre las cookies de la ganadora.
 */
async function refreshSession() {
  if (!refreshPromise) {
    const doRefresh = () => api.post('/auth/refresh');
    const run = navigator.locks ? navigator.locks.request(REFRESH_LOCK, doRefresh) : doRefresh();
    refreshPromise = run.finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;
    const url = original?.url || '';
    const isLoginOrRegister =
      url.includes('/auth/login') || url.includes('/auth/register');
    const isRefreshCall = url.includes('/auth/refresh');

    if (status === 401 && !original._retry && !isLoginOrRegister && !isRefreshCall) {
      original._retry = true;
      try {
        await refreshSession();
        return api(original);
      } catch {
        const isSessionProbe = url.includes('/auth/me');
        if (!isSessionProbe && window.location.pathname !== '/login') {
          window.location.assign('/login');
        }
      }
    }

    return Promise.reject(error);
  }
);

export default api;
