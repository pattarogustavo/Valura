import * as AppleAuthentication from 'expo-apple-authentication';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { withTimeout } from '../lib/timeout';
import type { AuthUser, Result, AuthError, UpdateProfileInput } from '../types';

// How long we'll wait on the network calls that build the full AuthUser
// (validating the JWT + fetching the profile row) before giving up and
// falling back to a minimal user built from the already-local session.
const AUTH_TIMEOUT_MS = 8000;

// ─── HELPERS ─────────────────────────────────────────────────────────────────

function mapError(msg: string): AuthError {
  const m = msg.toLowerCase();
  if (m.includes('invalid login credentials')) return 'invalid_credentials';
  if (m.includes('user already registered'))  return 'email_taken';
  if (m.includes('password should be'))       return 'weak_password';
  if (m.includes('email not confirmed'))      return 'email_not_confirmed';
  if (m.includes('network'))                  return 'network_error';
  return 'unknown';
}

async function buildAuthUser(): Promise<AuthUser | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  return { id: user.id, email: user.email ?? null, profile: profile ?? null };
}

// ─── EMAIL AUTH ───────────────────────────────────────────────────────────────

export async function signUpWithEmail(
  email: string,
  password: string,
  displayName?: string
): Promise<Result<AuthUser>> {
  try {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: displayName },
        emailRedirectTo: 'valura://auth/callback',
      },
    });
    if (error) return { ok: false, error: error.message, code: mapError(error.message) };
    if (!data.user) return { ok: false, error: 'No user returned', code: 'unknown' };

    const user = await buildAuthUser();
    return { ok: true, data: user! };
  } catch (e: any) {
    return { ok: false, error: e.message, code: 'network_error' };
  }
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<Result<AuthUser>> {
  try {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { ok: false, error: error.message, code: mapError(error.message) };

    const user = await buildAuthUser();
    return { ok: true, data: user! };
  } catch (e: any) {
    return { ok: false, error: e.message, code: 'network_error' };
  }
}

export async function sendPasswordReset(email: string): Promise<Result<void>> {
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: 'valura://auth/reset-password',
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true, data: undefined };
  } catch (e: any) {
    return { ok: false, error: e.message };
  }
}

export async function updatePassword(newPassword: string): Promise<Result<void>> {
  try {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) return { ok: false, error: error.message };
    return { ok: true, data: undefined };
  } catch (e: any) {
    return { ok: false, error: e.message };
  }
}

// ─── APPLE SIGN-IN ────────────────────────────────────────────────────────────

export async function signInWithApple(): Promise<Result<AuthUser>> {
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
    });

    const { identityToken } = credential;
    if (!identityToken) {
      return { ok: false, error: 'No identity token returned from Apple', code: 'oauth_cancelled' };
    }

    const { data, error } = await supabase.auth.signInWithIdToken({
      provider: 'apple',
      token: identityToken,
    });
    if (error) return { ok: false, error: error.message, code: mapError(error.message) };

    // Guarda o nome completo (só disponível no primeiro login)
    const fullName = [
      credential.fullName?.givenName,
      credential.fullName?.familyName,
    ].filter(Boolean).join(' ');

    if (fullName && data.user) {
      await supabase.from('profiles')
        .update({ display_name: fullName })
        .eq('id', data.user.id);
    }

    const user = await buildAuthUser();
    return { ok: true, data: user! };
  } catch (e: any) {
    if (e.code === 'ERR_REQUEST_CANCELED') {
      return { ok: false, error: 'Cancelled', code: 'oauth_cancelled' };
    }
    return { ok: false, error: e.message ?? 'Unknown error', code: 'unknown' };
  }
}

// ─── SESSION ──────────────────────────────────────────────────────────────────

export async function getSession() {
  const { data: { session } } = await supabase.auth.getSession();
  return session;
}

/**
 * Builds the full AuthUser (validates the JWT against the Auth server,
 * then fetches the profile row) but never hangs forever: if those network
 * calls don't answer within AUTH_TIMEOUT_MS — which can happen right as
 * the app resumes from the background, before the OS has fully
 * reconnected — this falls back to a minimal user built straight from the
 * already-local `fallbackSession` (just id/email, profile: null) instead
 * of leaving the caller stuck awaiting forever.
 *
 * This is what was behind the "tap to open, stays loading, never enters"
 * bug: the root layout gates the whole app behind `loading`, which only
 * flips once this promise resolves — a single hung fetch here kept the
 * app on its splash screen until force-quit.
 */
export async function getCurrentUser(fallbackSession?: Session | null): Promise<AuthUser | null> {
  try {
    return await withTimeout(buildAuthUser(), AUTH_TIMEOUT_MS);
  } catch {
    // Timeout or a genuine network error — either way, don't propagate:
    // an uncaught rejection here would leave the caller's "loading" state
    // stuck forever, which is the exact bug this function exists to avoid.
    const su = fallbackSession?.user;
    return su ? { id: su.id, email: su.email ?? null, profile: null } : null;
  }
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut();
}

// ─── PROFILE ──────────────────────────────────────────────────────────────────

export async function updateProfile(
  userId: string,
  input: UpdateProfileInput
): Promise<Result<void>> {
  try {
    const { error } = await supabase
      .from('profiles')
      .update(input)
      .eq('id', userId);
    if (error) return { ok: false, error: error.message };
    return { ok: true, data: undefined };
  } catch (e: any) {
    return { ok: false, error: e.message };
  }
}

export async function updateEmail(newEmail: string): Promise<Result<void>> {
  try {
    const { error } = await supabase.auth.updateUser({ email: newEmail });
    if (error) return { ok: false, error: error.message };
    return { ok: true, data: undefined };
  } catch (e: any) {
    return { ok: false, error: e.message };
  }
}

// ─── ACCOUNT DELETION ─────────────────────────────────────────────────────────

export async function deleteAccount(): Promise<Result<void>> {
  try {
    // IMPORTANT: call the Edge Function BEFORE signing out — it needs the
    // active session's JWT to verify who's calling. It never trusts a
    // client-supplied user id; the account deleted is always the caller's
    // own, resolved server-side from the token.
    const { error } = await supabase.functions.invoke('delete-account');
    if (error) return { ok: false, error: error.message };

    await supabase.auth.signOut();
    return { ok: true, data: undefined };
  } catch (e: any) {
    return { ok: false, error: e.message };
  }
}
