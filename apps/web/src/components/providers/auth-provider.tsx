'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, type AuthResponse, type AuthUser } from '@/lib/api';
import {
  clearSession,
  dashboardPathForRole,
  getAccessToken,
  getRefreshToken,
  getStoredUser,
  saveSession,
} from '@/lib/auth-storage';

type AuthContextValue = {
  user: AuthUser | null;
  accessToken: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  refreshSession: () => Promise<void>;
  setFromAuthResponse: (response: AuthResponse) => void;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const setFromAuthResponse = useCallback((response: AuthResponse) => {
    saveSession(response.tokens, response.user);
    setUser(response.user);
    setAccessToken(response.tokens.accessToken);
  }, []);

  const refreshSession = useCallback(async () => {
    const refreshToken = getRefreshToken();
    if (!refreshToken) {
      throw new Error('No refresh token');
    }
    const tokens = await apiFetch<AuthResponse['tokens']>('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    });
    const profile = await apiFetch<AuthUser>('/auth/me', {
      accessToken: tokens.accessToken,
    });
    saveSession(tokens, profile);
    setUser(profile);
    setAccessToken(tokens.accessToken);
  }, []);

  useEffect(() => {
    const storedUser = getStoredUser();
    const token = getAccessToken();
    if (storedUser && token) {
      setUser(storedUser);
      setAccessToken(token);
    }
    setLoading(false);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const response = await apiFetch<AuthResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setFromAuthResponse(response);
      router.push(dashboardPathForRole(response.user.primaryRole));
    },
    [router, setFromAuthResponse],
  );

  const logout = useCallback(() => {
    clearSession();
    setUser(null);
    setAccessToken(null);
    router.push('/login');
  }, [router]);

  const value = useMemo(
    () => ({
      user,
      accessToken,
      loading,
      login,
      logout,
      refreshSession,
      setFromAuthResponse,
    }),
    [user, accessToken, loading, login, logout, refreshSession, setFromAuthResponse],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
