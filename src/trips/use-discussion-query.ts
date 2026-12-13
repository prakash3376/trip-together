import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { ApiError, errorMessage } from '@/api/client';
import { useAuth } from '@/auth/session';

const pollEveryMs = 25000;
type QueryKey = { sessionId: number; path: string };
type Snapshot<T> = QueryKey & { data?: T; error?: string };

export function useDiscussionQuery<T>(path: string | null, poll = false, onLoaded?: (data: T) => void) {
  const { isCurrentSession, request, sessionId } = useAuth();
  const [snapshot, setSnapshot] = useState<Snapshot<T> | null>(null);
  const [refreshingQuery, setRefreshingQuery] = useState<QueryKey | null>(null);
  const refreshCurrent = useRef<(() => void) | null>(null);

  useFocusEffect(useCallback(() => {
    if (!path || sessionId === null || !isCurrentSession()) return;
    const key = { path, sessionId };
    let focused = true;
    let foreground = AppState.currentState === 'active' || !AppState.currentState;
    let pending = false;
    let repeat = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    const canLoad = () => focused && foreground && isCurrentSession();

    async function load(followUp = false) {
      if (!canLoad()) return;
      if (pending) {
        repeat ||= followUp;
        return;
      }
      pending = true;
      try {
        const data = await request<T>(key.path);
        if (canLoad()) {
          setSnapshot({ ...key, data });
          onLoaded?.(data);
        }
      } catch (error) {
        if (canLoad()) {
          const denied = error instanceof ApiError && [401, 403, 404].includes(error.status);
          setSnapshot((previous) => ({ ...key, error: errorMessage(error),
            data: !denied && previous?.sessionId === key.sessionId && previous.path === key.path
              ? previous.data : undefined }));
        }
      } finally {
        pending = false;
        if (focused && isCurrentSession()) {
          if (repeat && foreground) {
            repeat = false;
            void load();
          } else {
            setRefreshingQuery(null);
          }
        }
      }
    }

    function startTimer() {
      if (poll && canLoad()) timer = setInterval(() => { void load(); }, pollEveryMs);
    }

    refreshCurrent.current = () => {
      if (!canLoad()) return;
      setRefreshingQuery(key);
      void load(true);
    };
    const listener = AppState.addEventListener('change', (state) => {
      if (!isCurrentSession()) return;
      const active = state === 'active';
      if (active === foreground) return;
      foreground = active;
      clearInterval(timer);
      if (foreground) {
        void load(true);
        startTimer();
      }
    });
    void load();
    startTimer();
    return () => {
      focused = false;
      refreshCurrent.current = null;
      listener.remove();
      clearInterval(timer);
    };
  }, [isCurrentSession, onLoaded, path, poll, request, sessionId]));

  const current = snapshot?.sessionId === sessionId && snapshot.path === path ? snapshot : null;
  return { data: current?.data, error: current?.error, loading: !current,
    refreshing: refreshingQuery?.sessionId === sessionId && refreshingQuery.path === path,
    refresh: () => { if (isCurrentSession()) refreshCurrent.current?.(); } };
}
