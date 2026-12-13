import { randomUUID } from 'expo-crypto';
import { useState } from 'react';

import { useAuth } from '@/auth/session';

import { createSaveRetries } from './save-retries';

export function useRetryableSave() {
  const { request } = useAuth();
  const [retries] = useState(() => createSaveRetries(randomUUID));

  return function save<T>(path: string, body: object) {
    return retries.send(path, body, (data) => request<T>(path, { method: 'POST', body: data }));
  };
}
