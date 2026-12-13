import * as SecureStore from 'expo-secure-store';
import { createContext, type PropsWithChildren, useCallback, useContext, useEffect, useRef, useState } from 'react';

import { ApiError, type ApiOptions, apiRequest, errorMessage } from '@/api/client';

import { signOutLocally } from './local-sign-out';
import { runSessionRequest } from './session-request';

type User = { id: string; name: string; email: string };
type Credentials = { email: string; password: string };
type AuthResponse = { token: string; user: User };
type Session = AuthResponse & { id: number };
type Restore = { state: 'loading' | 'ready' } | { state: 'error'; message: string };

type Auth = {
  user: User | null;
  sessionId: number | null;
  isCurrentSession: () => boolean;
  restore: Restore;
  retryRestore: () => void;
  authenticate: (credentials: Credentials, name?: string) => Promise<void>;
  signOut: () => Promise<void>;
  request: <T>(path: string, options?: ApiOptions) => Promise<T>;
};

const tokenKey = 'trip-together.session-token';
const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [restore, setRestore] = useState<Restore>({ state: 'loading' });
  const [restoreAttempt, setRestoreAttempt] = useState(0);
  const currentToken = useRef<string | null>(null);
  const activeSessionId = useRef<number | null>(null);
  const nextSessionId = useRef(0);
  const clearingSession = useRef<Promise<void> | null>(null);

  const startSession = useCallback((auth: AuthResponse) => {
    const id = ++nextSessionId.current;
    currentToken.current = auth.token;
    activeSessionId.current = id;
    setSession({ ...auth, id });
  }, []);

  const clearSession = useCallback(async (token: string | null) => {
    if (currentToken.current !== token) return;
    if (!clearingSession.current) {
      clearingSession.current = SecureStore.deleteItemAsync(tokenKey).then(() => {
        currentToken.current = null;
        activeSessionId.current = null;
        setSession(null);
      }).finally(() => {
        clearingSession.current = null;
      });
    }
    await clearingSession.current;
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function restoreSession() {
      try {
        const token = await SecureStore.getItemAsync(tokenKey);
        if (cancelled) return;
        currentToken.current = token;
        if (token) {
          let user: User | null = null;
          try {
            user = await apiRequest<User>('/auth/me', {}, token);
          } catch (error) {
            if (!(error instanceof ApiError) || error.status !== 401) throw error;
            if (!cancelled) await clearSession(token);
          }
          if (user && !cancelled) {
            startSession({ token, user });
          }
        }
        if (!cancelled) setRestore({ state: 'ready' });
      } catch (error) {
        if (!cancelled) setRestore({ state: 'error', message: errorMessage(error) });
      }
    }

    void restoreSession();
    return () => { cancelled = true; };
  }, [restoreAttempt, clearSession, startSession]);

  function retryRestore() {
    setRestore({ state: 'loading' });
    setRestoreAttempt((attempt) => attempt + 1);
  }

  async function authenticate(credentials: Credentials, name?: string) {
    const path = name === undefined ? '/auth/sign-in' : '/auth/sign-up';
    const nextSession = await apiRequest<AuthResponse>(path, { method: 'POST', body: { ...credentials, name } });
    await SecureStore.setItemAsync(tokenKey, nextSession.token);
    startSession(nextSession);
  }

  const sessionId = session?.id ?? null;
  const isCurrentSession = useCallback(
    () => sessionId !== null && activeSessionId.current === sessionId,
    [sessionId],
  );
  const token = session?.token;
  const request = useCallback(<T,>(path: string, options?: ApiOptions) => {
    const guardedOptions = options && 'onUploadProgress' in options
      ? { ...options, onUploadProgress: (percent: number) => {
        if (isCurrentSession()) options.onUploadProgress(percent);
      } }
      : options;
    return runSessionRequest(
      isCurrentSession,
      () => apiRequest<T>(path, guardedOptions, token),
      async (error) => {
        if (error instanceof ApiError && error.status === 401 && token) await clearSession(token);
      },
    );
  }, [token, isCurrentSession, clearSession]);

  async function signOut() {
    const savedToken = currentToken.current;
    await signOutLocally(() => clearSession(savedToken), savedToken
      ? () => apiRequest<void>('/auth/sign-out', { method: 'POST' }, savedToken)
      : undefined);
    setRestore({ state: 'ready' });
  }

  return (
    <AuthContext.Provider value={{
      user: session?.user ?? null, sessionId, isCurrentSession, restore, retryRestore, authenticate, signOut, request,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth requires an AuthProvider');
  return auth;
}
