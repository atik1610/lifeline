export const API_BASE = (process.env.NEXT_PUBLIC_API_URL || '/api').replace(/\/$/, '');

const REQUEST_TIMEOUT_MS = 20_000;

async function fetchWithTimeout(url: string, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const externalSignal = init.signal;
  const relayAbort = () => controller.abort();
  if (externalSignal?.aborted) controller.abort();
  else externalSignal?.addEventListener('abort', relayAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    if (controller.signal.aborted) {
      throw new ApiError('The server did not respond in time. Please check your connection and try again.', 408, 'REQUEST_TIMEOUT');
    }
    throw error;
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', relayAbort);
  }
}

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

function tokenFromStorage(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem('lifeline-token');
}

function headersFor(init: RequestInit, token?: string | null): Headers {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`);
  return headers;
}

async function readResponse<T>(response: Response): Promise<T> {
  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json')
    ? await response.json().catch(() => ({}))
    : { error: await response.text().catch(() => '') };
  if (!response.ok) {
    const message = typeof payload?.error === 'string'
      ? payload.error
      : typeof payload?.message === 'string'
        ? payload.message
        : 'The server could not complete this request.';
    throw new ApiError(message, response.status, payload?.code);
  }
  return payload as T;
}

export async function authRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetchWithTimeout(`${API_BASE}/auth${path}`, {
    ...init,
    headers: headersFor(init),
    credentials: 'include',
    cache: 'no-store',
  });
  return readResponse<T>(response);
}

export async function apiRequest<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const token = tokenFromStorage();
  const response = await fetchWithTimeout(`${API_BASE}${path.startsWith('/') ? path : `/${path}`}`, {
    ...init,
    headers: headersFor(init, token),
    credentials: 'include',
    cache: 'no-store',
  });

  if (response.status === 401 && retry && token && typeof window !== 'undefined') {
    try {
      const refreshed = await authRequest<{ token?: string }>('/token');
      if (refreshed.token) {
        window.localStorage.setItem('lifeline-token', refreshed.token);
        return apiRequest<T>(path, init, false);
      }
    } catch {
      window.localStorage.removeItem('lifeline-token');
    }
  }
  return readResponse<T>(response);
}

export async function saveAuthToken(): Promise<string> {
  const payload = await authRequest<{ token?: string }>('/token');
  if (!payload.token) throw new Error('A secure session token could not be created. Please sign in again.');
  if (typeof window !== 'undefined') window.localStorage.setItem('lifeline-token', payload.token);
  return payload.token;
}
