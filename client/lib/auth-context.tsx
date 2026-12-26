'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authRequest, saveAuthToken } from './api';

export type UserRole = 'donor' | 'volunteer' | 'admin';
export type AccountStatus = 'active' | 'blocked';
export type AppUser = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: AccountStatus;
  bloodGroup: string;
  district: string;
  upazila: string;
  avatar: string;
};

type AuthContextValue = {
  user: AppUser | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<AppUser>;
  signUp: (input: { name: string; email: string; password: string; bloodGroup: string; district: string; upazila: string }) => Promise<AppUser>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<AppUser | null>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function normalizeUser(value: any): AppUser {
  return {
    id: String(value?.id || value?._id || ''),
    name: String(value?.name || 'Lifeline member'),
    email: String(value?.email || ''),
    role: value?.role === 'admin' || value?.role === 'volunteer' ? value.role : 'donor',
    status: value?.status === 'blocked' ? 'blocked' : 'active',
    bloodGroup: String(value?.bloodGroup || ''),
    district: String(value?.district || ''),
    upazila: String(value?.upazila || ''),
    avatar: String(value?.avatar || value?.image || ''),
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const session = await authRequest<{ user?: unknown; session?: unknown }>('/get-session');
      if (!session?.user) {
        setUser(null);
        if (typeof window !== 'undefined') window.localStorage.removeItem('lifeline-token');
        return null;
      }
      const nextUser = normalizeUser(session.user);
      await saveAuthToken();
      setUser(nextUser);
      return nextUser;
    } catch {
      setUser(null);
      if (typeof window !== 'undefined') window.localStorage.removeItem('lifeline-token');
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const session = await authRequest<{ user?: unknown }>('/get-session');
        if (!active) return;
        if (!session?.user) {
          window.localStorage.removeItem('lifeline-token');
          setUser(null);
          return;
        }
        const nextUser = normalizeUser(session.user);
        await saveAuthToken();
        if (active) setUser(nextUser);
      } catch {
        if (active && typeof window !== 'undefined') window.localStorage.removeItem('lifeline-token');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    await authRequest('/sign-in/email', {
      method: 'POST',
      body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
    });
    const session = await authRequest<{ user?: unknown }>('/get-session');
    if (!session?.user) throw new Error('Your sign-in succeeded, but your user session could not be loaded.');
    const nextUser = normalizeUser(session.user);
    await saveAuthToken();
    setUser(nextUser);
    return nextUser;
  }, []);

  const signUp = useCallback(async (input: { name: string; email: string; password: string; bloodGroup: string; district: string; upazila: string }) => {
    await authRequest('/sign-up/email', {
      method: 'POST',
      body: JSON.stringify({
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        password: input.password,
        bloodGroup: input.bloodGroup,
        district: input.district,
        upazila: input.upazila,
      }),
    });
    const session = await authRequest<{ user?: unknown }>('/get-session');
    if (!session?.user) throw new Error('Your account was created, but the session could not be loaded. Please sign in.');
    const nextUser = normalizeUser(session.user);
    await saveAuthToken();
    setUser(nextUser);
    return nextUser;
  }, []);

  const signOut = useCallback(async () => {
    try { await authRequest('/sign-out', { method: 'POST' }); } catch { /* Clear local session even if the network is unavailable. */ }
    if (typeof window !== 'undefined') window.localStorage.removeItem('lifeline-token');
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, loading, signIn, signUp, signOut, refreshUser }), [user, loading, signIn, signUp, signOut, refreshUser]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider.');
  return context;
}
