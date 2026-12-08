/** Thin fetch wrapper for the backend. Same origin (Vite proxy locally, Vercel rewrite in production), so cookies are first-party. */
export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details: Record<string, unknown> = {}) { super(message); }
}

/** `keepalive` lets a small request finish after the tab closes (browsers cap it at 64 KB, so larger bodies are sent normally). */
export async function api<T>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal; keepalive?: boolean } = {}): Promise<T> {
  const method = init.method ?? 'GET';
  const payload = init.body === undefined ? (method !== 'GET' ? '{}' : undefined) : JSON.stringify(init.body);
  let response: Response;
  try {
    response = await fetch('/api' + path, {
      method, credentials: 'include', signal: init.signal, keepalive: Boolean(init.keepalive && payload && payload.length < 60_000),
      headers: { Accept: 'application/json', ...(method !== 'GET' ? { 'Content-Type': 'application/json', 'X-Requested-With': 'agentkit' } : {}) },
      body: payload,
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new ApiError(0, 'NETWORK', navigator.onLine === false ? 'You appear to be offline.' : 'Couldn’t reach the server. Check your connection and try again.');
  }
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => undefined) as { error?: { code: string; message: string } & Record<string, unknown> } | undefined;
  if (!response.ok) throw new ApiError(response.status, body?.error?.code ?? 'HTTP_' + response.status, body?.error?.message ?? 'Something went wrong. Try again.', body?.error ?? {});
  return body as T;
}
