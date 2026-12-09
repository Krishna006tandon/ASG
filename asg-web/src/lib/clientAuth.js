"use client";

let inFlightSync = null;

export function getStoredToken() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem('asg_token');
    if (!raw || raw === 'null' || raw === 'undefined') return null;
    return raw.trim() || null;
  } catch {
    return null;
  }
}

export function decodeJwtPayload(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

export function isJwtExpired(token) {
  const payload = decodeJwtPayload(token);
  if (!payload) return true;
  if (typeof payload.exp === 'number') {
    return payload.exp * 1000 <= Date.now();
  }
  return false;
}

export function clearAuthStorage() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem('asg_token');
    localStorage.removeItem('asg_role');
    localStorage.removeItem('asg_user');
  } catch {}
}

export function saveAuthStorage({ token, user }) {
  if (typeof window === 'undefined') return;
  try {
    if (token) localStorage.setItem('asg_token', token);
    if (user) {
      if (user.role) localStorage.setItem('asg_role', user.role);
      localStorage.setItem('asg_user', JSON.stringify(user));
    }
  } catch {}
}

function redirectToLogin(customRedirect) {
  if (typeof window === 'undefined') return;
  const target = customRedirect || (window.location.pathname + window.location.search) || '/';
  if (window.location.pathname === '/login') return;
  window.location.replace(`/login?redirect=${encodeURIComponent(target)}`);
}

/**
 * Verifies the active session against /api/auth/session, healing/syncing
 * between the HttpOnly cookie and localStorage and renewing aging tokens.
 */
export async function syncAuthSession() {
  if (typeof window === 'undefined') {
    return { authenticated: false };
  }

  if (inFlightSync) {
    return inFlightSync;
  }

  inFlightSync = (async () => {
    const stored = getStoredToken();
    const usableBearer = stored && !isJwtExpired(stored) ? stored : null;
    const headers = usableBearer ? { Authorization: `Bearer ${usableBearer}` } : {};

    const attempt = async () =>
      fetch('/api/auth/session', {
        headers,
        credentials: 'include',
        cache: 'no-store',
      });

    try {
      let res;
      try {
        res = await attempt();
      } catch {
        await new Promise((r) => setTimeout(r, 400));
        res = await attempt();
      }

      if (res.status >= 500) {
        await new Promise((r) => setTimeout(r, 400));
        res = await attempt();
      }

      if (res.status === 401) {
        clearAuthStorage();
        return { authenticated: false, status: 401 };
      }

      if (!res.ok) {
        return { authenticated: null, transientError: true, status: res.status };
      }

      const data = await res.json();
      if (data?.authenticated && data?.user) {
        saveAuthStorage({
          token: data.token || usableBearer,
          user: data.user,
        });
        return {
          authenticated: true,
          user: data.user,
          token: data.token || usableBearer,
        };
      }

      clearAuthStorage();
      return { authenticated: false, status: 401 };
    } catch {
      return { authenticated: null, transientError: true };
    } finally {
      inFlightSync = null;
    }
  })();

  return inFlightSync;
}

/**
 * Authenticated fetch wrapper:
 * - Includes credentials + Bearer token from localStorage
 * - Retries idempotent requests once on transient network errors ("Failed to fetch")
 * - Attempts silent session sync on 401 and retries once before redirecting to /login
 */
export async function authFetch(url, options = {}) {
  const {
    redirectOnAuthError = true,
    retryOnNetworkError,
    ...fetchOptions
  } = options;

  const method = (fetchOptions.method || 'GET').toUpperCase();
  const canRetryNetwork =
    typeof retryOnNetworkError === 'boolean'
      ? retryOnNetworkError
      : method === 'GET' || method === 'HEAD';

  const buildRequestInit = (overrideToken) => {
    const headers = new Headers(fetchOptions.headers || {});
    const token = overrideToken ?? getStoredToken();
    if (token && !isJwtExpired(token) && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    return {
      ...fetchOptions,
      headers,
      credentials: 'include',
      cache: fetchOptions.cache ?? 'no-store',
    };
  };

  let res;
  try {
    res = await fetch(url, buildRequestInit());
  } catch (err) {
    if (canRetryNetwork) {
      await new Promise((r) => setTimeout(r, 400));
      res = await fetch(url, buildRequestInit());
    } else {
      throw err;
    }
  }

  if (res.status === 401) {
    const syncResult = await syncAuthSession();
    if (syncResult.authenticated && syncResult.token) {
      res = await fetch(url, buildRequestInit(syncResult.token));
    } else if (syncResult.authenticated === false && redirectOnAuthError) {
      redirectToLogin();
    }
  }

  return res;
}
