const configuredUrl = import.meta.env.VITE_API_URL?.trim();

export const API_BASE_URL = configuredUrl
  ? configuredUrl.startsWith('http')
    ? configuredUrl.replace(/\/+$/, '')
    : `https://${configuredUrl.replace(/\/+$/, '')}`
  : typeof window !== 'undefined' &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1'
    ? `${window.location.protocol}//${window.location.hostname}:4000`
    : 'http://localhost:4000';

export async function apiFetch<T>(
  endpoint: string,
  options: RequestInit & { timeoutMs?: number } = {}
): Promise<T> {
  const { timeoutMs = 15000, ...fetchOptions } = options;
  const url = `${API_BASE_URL}${endpoint}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(url, {
      ...fetchOptions,
      credentials: 'include',
      signal: fetchOptions.signal || controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...fetchOptions.headers,
      },
    });
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const errorBody = (await response.json().catch(() => ({}))) as {
      error?: string;
      message?: string;
      issues?: Array<{ path: string; message: string }>;
    };
    const issuesText = errorBody.issues && errorBody.issues.length > 0
      ? errorBody.issues.map((i) => i.message).join(', ')
      : null;

    throw new Error(
      issuesText || errorBody.error || errorBody.message || `Request failed with status ${response.status}`
    );
  }

  return response.json() as Promise<T>;
}
