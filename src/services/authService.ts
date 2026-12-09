import apiClient, { clearAuthStorage, setAccessToken } from './apiClient';
import type { RequestOptions } from './apiClient';

export interface AuthUserProfile {
  id: string;
  email: string;
  displayName: string;
  timezone: string;
  createdAt?: string;
}

export interface AuthResponseDto {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: string;
  user: AuthUserProfile;
}

const USER_STORAGE_KEY = 'tempoUser';

export function getStoredUser(): AuthUserProfile | null {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthUserProfile>;
    if (typeof parsed.id === 'string' && typeof parsed.email === 'string' && typeof parsed.displayName === 'string') {
      return parsed as AuthUserProfile;
    }
    return null;
  } catch {
    return null;
  }
}

export function setStoredUser(user: AuthUserProfile): void {
  try {
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
  } catch {
    // Ignore storage quota errors in restricted browser modes.
  }
}

export function clearStoredUser(): void {
  try {
    localStorage.removeItem(USER_STORAGE_KEY);
    localStorage.removeItem('isAuthenticated');
  } catch {
    // Ignore storage errors.
  }
}

export function getUserInitials(displayName?: string | null, email?: string | null): string {
  const source = (displayName || email || '?').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export const authService = {
  async login(email: string, password: string, options?: RequestOptions): Promise<AuthResponseDto> {
    const { data } = await apiClient.post<AuthResponseDto>('/auth/login', { email, password }, { signal: options?.signal });
    setAccessToken(data.accessToken);
    setStoredUser(data.user);
    localStorage.setItem('isAuthenticated', 'true');
    return data;
  },

  async register(displayName: string, email: string, password: string, options?: RequestOptions): Promise<AuthResponseDto> {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Ho_Chi_Minh';
    const { data } = await apiClient.post<AuthResponseDto>(
      '/auth/register',
      { displayName, email, password, timezone },
      { signal: options?.signal }
    );
    setAccessToken(data.accessToken);
    setStoredUser(data.user);
    localStorage.setItem('isAuthenticated', 'true');
    return data;
  },

  async me(options?: RequestOptions): Promise<AuthUserProfile> {
    const { data } = await apiClient.get<AuthUserProfile>('/auth/me', { signal: options?.signal });
    setStoredUser(data);
    return data;
  },

  logout(): void {
    clearAuthStorage();
    clearStoredUser();
  },
};
