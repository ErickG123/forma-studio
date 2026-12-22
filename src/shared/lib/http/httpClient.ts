const TOKEN_KEY = 'forma_studio_session_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string) {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // ignore storage errors
  }
}

export async function httpRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) headers['X-Session-Token'] = token;

  let res: Response;
  try {
    res = await fetch(path, { ...options, headers });
  } catch {
    throw new Error('Não foi possível conectar ao servidor. Verifique se o backend está em execução (npm run server).');
  }

  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    // non-json response
  }

  if (!res.ok) {
    throw new Error(String(data.error || `Erro HTTP ${res.status}`));
  }
  return data as T;
}

export function reportContent(payload: {
  targetType: 'project' | 'user' | 'room_message';
  targetId: string;
  reason: string;
}) {
  return httpRequest<{ ok: boolean }>('/api/reports', { method: 'POST', body: JSON.stringify(payload) });
}
