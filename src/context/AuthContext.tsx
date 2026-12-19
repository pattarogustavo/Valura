import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import * as AuthService from '../services/auth.service';
import * as SubscriptionService from '../services/subscription.service';
import type { AuthUser, AuthState, UpdateProfileInput } from '../types';

// ─── CONTEXT SHAPE ────────────────────────────────────────────────────────────

interface AuthContextValue extends AuthState {
  signInWithEmail:    (email: string, password: string) => Promise<{ error?: string }>;
  signUpWithEmail:    (email: string, password: string, name?: string) => Promise<{ error?: string }>;
  signInWithApple:    () => Promise<{ error?: string }>;
  signOut:            () => Promise<void>;
  refreshUser:        () => Promise<void>;
  updateProfile:      (input: UpdateProfileInput) => Promise<{ error?: string }>;
  sendPasswordReset:  (email: string) => Promise<{ error?: string }>;
  updatePassword:     (newPassword: string) => Promise<{ error?: string }>;
  deleteAccount:      () => Promise<{ error?: string }>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// ─── PROVIDER ─────────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user:        null,
    loading:     true,
    initialized: false,
  });

  const setUser = (user: AuthUser | null) => {
    setState(s => ({ ...s, user, loading: false, initialized: true }));
    // Keep RevenueCat's identity in lockstep with the Supabase user (see
    // SubscriptionService — these are stubs until the native SDK is added).
    if (user) {
      SubscriptionService.identifyUser(user.id);
    } else {
      SubscriptionService.resetIdentity();
    }
  };

  // ── Initialize: restore session on app start ──────────────────────────────
  useEffect(() => {
    let mounted = true;

    const init = async () => {
      const session = await AuthService.getSession();
      if (!mounted) return;

      if (session) {
        // `session` already came from local storage, so even if the
        // network calls inside getCurrentUser() hang or fail (e.g. right
        // after resuming from the background), we can still get the user
        // into the app with a minimal profile instead of spinning forever.
        const user = await AuthService.getCurrentUser(session);
        if (mounted) setUser(user);
      } else {
        if (mounted) setUser(null);
      }
    };

    init();

    // ── Listen for auth state changes (OAuth redirects, token refresh, etc.)
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (!mounted) return;
        if (session) {
          const user = await AuthService.getCurrentUser(session);
          if (mounted) setUser(user);
        } else {
          if (mounted) setUser(null);
        }
      }
    );

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // ── Methods ───────────────────────────────────────────────────────────────

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    setState(s => ({ ...s, loading: true }));
    const result = await AuthService.signInWithEmail(email, password);
    if (result.ok) {
      setUser(result.data);
      return {};
    }
    setState(s => ({ ...s, loading: false }));
    return { error: result.error };
  }, []);

  const signUpWithEmail = useCallback(async (email: string, password: string, name?: string) => {
    setState(s => ({ ...s, loading: true }));
    const result = await AuthService.signUpWithEmail(email, password, name);
    if (result.ok) {
      setUser(result.data);
      return {};
    }
    setState(s => ({ ...s, loading: false }));
    return { error: result.error };
  }, []);

  const signInWithApple = useCallback(async () => {
    setState(s => ({ ...s, loading: true }));
    const result = await AuthService.signInWithApple();
    if (result.ok) { setUser(result.data); return {}; }
    setState(s => ({ ...s, loading: false }));
    return { error: result.error };
  }, []);

  const signOut = useCallback(async () => {
    setState(s => ({ ...s, loading: true }));
    await AuthService.signOut();
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    // Pass the local session as a fallback so a hung/failed network call
    // degrades to "keep the signed-in user with a stale profile" instead
    // of wiping them out to null (which would bounce back to the login
    // screen even though they're still actually signed in).
    const session = await AuthService.getSession();
    const user = await AuthService.getCurrentUser(session);
    setUser(user);
  }, []);

  const updateProfile = useCallback(async (input: UpdateProfileInput) => {
    if (!state.user) return { error: 'not_authenticated' };
    const result = await AuthService.updateProfile(state.user.id, input);
    if (result.ok) {
      await refreshUser();
      return {};
    }
    return { error: result.error };
  }, [state.user, refreshUser]);

  const sendPasswordReset = useCallback(async (email: string) => {
    const result = await AuthService.sendPasswordReset(email);
    if (result.ok) return {};
    return { error: result.error };
  }, []);

  const updatePassword = useCallback(async (newPassword: string) => {
    const result = await AuthService.updatePassword(newPassword);
    if (result.ok) return {};
    return { error: result.error };
  }, []);

  const deleteAccount = useCallback(async () => {
    const result = await AuthService.deleteAccount();
    if (result.ok) {
      setUser(null);
      return {};
    }
    return { error: result.error };
  }, []);

  return (
    <AuthContext.Provider value={{
      ...state,
      signInWithEmail,
      signUpWithEmail,
      signInWithApple,
      signOut,
      refreshUser,
      updateProfile,
      sendPasswordReset,
      updatePassword,
      deleteAccount,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

// ─── HOOK ─────────────────────────────────────────────────────────────────────

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
