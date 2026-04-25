"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import { clearAuthTokens, getAccessToken, getRefreshToken, setAuthTokens } from "@/lib/auth";
import type { TokenResponse, User } from "@/lib/types";

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  error: string | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, displayName?: string) => Promise<void>;
  continueAsGuest: () => Promise<void>;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function persistTokens(payload: TokenResponse) {
  setAuthTokens(payload.access_token, payload.refresh_token);
  return payload.user;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshUser = useCallback(async () => {
    if (!getAccessToken() && !getRefreshToken()) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      setError(null);
      const current = await api.me();
      setUser(current);
    } catch (err) {
      clearAuthTokens();
      setUser(null);
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = useCallback(async (email: string, password: string) => {
    setLoading(true);
    try {
      const payload = await api.login({ email, password });
      setUser(persistTokens(payload));
      setError(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const register = useCallback(async (email: string, password: string, displayName?: string) => {
    setLoading(true);
    try {
      const payload = await api.register({ email, password, display_name: displayName });
      setUser(persistTokens(payload));
      setError(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const continueAsGuest = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await api.guest();
      setUser(persistTokens(payload));
      setError(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Local logout should still succeed if the network is unavailable.
    } finally {
      clearAuthTokens();
      setUser(null);
    }
  }, []);

  const logoutAll = useCallback(async () => {
    await api.logoutAll();
    clearAuthTokens();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      error,
      isAuthenticated: Boolean(user),
      login,
      register,
      continueAsGuest,
      refreshUser,
      logout,
      logoutAll
    }),
    [continueAsGuest, error, loading, login, logout, logoutAll, refreshUser, register, user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
