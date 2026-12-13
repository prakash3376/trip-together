import { useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';

import { errorMessage } from '@/api/client';
import { useAuth } from '@/auth/session';

type Outcome<T> = { status: 'error'; message: string } | { status: 'ready'; value: T };
type Loaded<T> = { sessionId: number; path: string; attempt: number; outcome: Outcome<T> };

export function useTripQuery<T>(path: string | null, { loadOnMount = false } = {}) {
  const navigation = useNavigation();
  const { isCurrentSession, request, sessionId } = useAuth();
  const [loaded, setLoaded] = useState<Loaded<T> | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!path || sessionId === null) return;
    let pending: object | null = null;
    const invalidate = () => { pending = null; };

    function load(target: string, owner: number) {
      if (pending || !isCurrentSession()) return;
      const task = {};
      pending = task;
      function finish(outcome: Outcome<T>) {
        if (pending !== task) return;
        pending = null;
        if (isCurrentSession()) setLoaded({ sessionId: owner, path: target, attempt, outcome });
      }
      void request<T>(target).then(
        (value) => finish({ status: 'ready', value }),
        (error) => finish({ status: 'error', message: errorMessage(error) }),
      );
    }

    const unsubscribeFocus = navigation.addListener('focus', () => load(path, sessionId));
    const unsubscribeBlur = navigation.addListener('blur', invalidate);
    // The protected home screen can mount before the initial focus notification.
    if (loadOnMount || navigation.isFocused()) load(path, sessionId);
    return () => {
      invalidate();
      unsubscribeFocus();
      unsubscribeBlur();
    };
  }, [navigation, path, sessionId, attempt, isCurrentSession, loadOnMount, request]);

  const result = loaded?.sessionId === sessionId && loaded.path === path && loaded.attempt === attempt
    ? loaded.outcome : { status: 'loading' as const };
  return { result, refresh: () => {
    if (isCurrentSession()) setAttempt((previous) => previous + 1);
  } };
}
