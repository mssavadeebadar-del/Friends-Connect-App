export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';
export const SOCKET_URL =
  process.env.NEXT_PUBLIC_SOCKET_URL ?? 'http://localhost:4000';

export type UserRole =
  | 'NORMAL_USER'
  | 'ORGANIZATION'
  | 'CELEBRITY'
  | 'SUPPORT_AGENT'
  | 'SUPER_ADMIN';

export interface AuthUser {
  id: string;
  phone?: string;
  email?: string;
  displayName: string;
  role: UserRole;
  status: string;
  verificationStatus: string;
  isPremium: boolean;
  city?: string;
}

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('nf_access_token');
}

export function setAuthSession(token: string, user: AuthUser) {
  localStorage.setItem('nf_access_token', token);
  localStorage.setItem('nf_user', JSON.stringify(user));
}

export function clearAuthSession() {
  localStorage.removeItem('nf_access_token');
  localStorage.removeItem('nf_user');
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getStoredToken();
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers ?? {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error ?? `Request failed (${res.status})`);
  }
  return data as T;
}
