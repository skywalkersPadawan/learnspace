import type { AuthUser } from './api';

const ACCESS_KEY = 'learnspace.access';
const REFRESH_KEY = 'learnspace.refresh';
const USER_KEY = 'learnspace.user';

export function saveSession(tokens: { accessToken: string; refreshToken: string }, user: AuthUser) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(ACCESS_KEY, tokens.accessToken);
  localStorage.setItem(REFRESH_KEY, tokens.refreshToken);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(USER_KEY);
}

export function getAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(ACCESS_KEY);
}

export function getRefreshToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(REFRESH_KEY);
}

export function getStoredUser(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export function dashboardPathForRole(primaryRole: string): string {
  switch (primaryRole) {
    case 'super_admin':
      return '/platform';
    case 'org_admin':
      return '/admin';
    case 'instructor':
      return '/instructor';
    case 'student':
    default:
      return '/student';
  }
}
