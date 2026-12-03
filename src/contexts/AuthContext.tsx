import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  apiRequest,
  clearInMemoryAuthTokens,
  setInMemoryAuthTokens,
} from '../services/api';
import type { UserProfile } from '../shared/types';

interface AuthContextValue {
  user: UserProfile | null;
  authMethod: 'session' | 'jwt_jwks' | null;
  unreadNotifications: number;
  loading: boolean;
  refreshUser: () => Promise<UserProfile | null>;
  signIn: (email: string, password: string) => Promise<UserProfile>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authMethod, setAuthMethod] = useState<'session' | 'jwt_jwks' | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [loading, setLoading] = useState(true);

  const fetchShortLivedJwt = useCallback(async (bearerToken?: string | null) => {
    try {
      const headers: Record<string, string> = {};
      if (bearerToken) {
        headers['Authorization'] = `Bearer ${bearerToken}`;
      }
      const res = await fetch('/api/auth/token', {
        method: 'GET',
        credentials: 'include',
        headers,
      });
      if (res.ok) {
        const data = (await res.json()) as { token?: string };
        if (data?.token) {
          setInMemoryAuthTokens({ jwtToken: data.token });
        }
      }
    } catch {
      // JWT fetch optional fallback to server session
    }
  }, []);

  const refreshUser = useCallback(async (): Promise<UserProfile | null> => {
    try {
      const res = await apiRequest<{
        authenticated: boolean;
        user: UserProfile | null;
        auth_method: 'session' | 'jwt_jwks' | null;
        unread_notifications: number;
      }>('/auth/session');
      if (!res.authenticated || !res.user) {
        setUser(null);
        setAuthMethod(null);
        setUnreadNotifications(0);
        return null;
      }
      setUser(res.user);
      setAuthMethod(res.auth_method);
      setUnreadNotifications(res.unread_notifications || 0);
      return res.user;
    } catch {
      setUser(null);
      setAuthMethod(null);
      setUnreadNotifications(0);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<UserProfile> => {
      const response = await fetch('/api/auth/sign-in/email', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message =
          payload?.message ||
          payload?.error ||
          'Email atau kata sandi tidak sesuai. Periksa kembali kredensial Anda.';
        throw new Error(message);
      }

      // Hold session token strictly in memory (never localStorage) for cross-site iframe support
      const headerToken = response.headers.get('set-auth-token');
      const bodyToken = typeof payload?.token === 'string' ? payload.token : null;
      const sessionToken = headerToken || bodyToken;
      if (sessionToken) {
        setInMemoryAuthTokens({ sessionToken });
      }

      // Exchange active Better Auth session for short-lived JWKS-verifiable JWT for /api/v1 boundary
      await fetchShortLivedJwt(sessionToken);

      const profile = await refreshUser();
      if (!profile) {
        clearInMemoryAuthTokens();
        throw new Error(
          'Akun tidak aktif atau belum terhubung dengan profil internal Portal Media Partner.'
        );
      }
      return profile;
    },
    [fetchShortLivedJwt, refreshUser]
  );

  const signOut = useCallback(async () => {
    try {
      await fetch('/api/auth/sign-out', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({}),
      });
    } catch {
      // ignore network error during logout cleanup
    } finally {
      clearInMemoryAuthTokens();
      setUser(null);
      setAuthMethod(null);
      setUnreadNotifications(0);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authMethod,
        unreadNotifications,
        loading,
        refreshUser,
        signIn,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
