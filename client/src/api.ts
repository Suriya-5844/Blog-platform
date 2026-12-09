const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const isForm = options.body instanceof FormData;
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: 'include',
    headers: { ...(isForm ? {} : { 'Content-Type': 'application/json' }), ...options.headers }
  });
  const payload = await response.json().catch(() => ({})) as { success?: boolean; data?: T; error?: string };
  if (!response.ok || payload.success === false) throw new Error(payload.error || `Request failed (${response.status})`);
  return payload.data as T;
}

export const imageUrl = (url?: string | null) => url
  ? (url.startsWith('http') ? url : `${(import.meta.env.VITE_API_URL || 'http://localhost:4000/api').replace(/\/api\/?$/, '')}${url}`)
  : '';
