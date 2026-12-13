import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';

import { errorMessage } from '@/api/client';
import { useRetryableSave } from '@/api/use-retryable-save';

import type { Ledger } from './expenses';
import { useTripQuery } from './use-trip-query';

export function useExpenses() {
  const { id } = useLocalSearchParams();
  const tripId = typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id) ? id : null;
  const path = tripId ? `/trips/${tripId}/expenses` : null;
  return { ...useTripQuery<Ledger>(path), tripId, path };
}

export function useLedgerSave() {
  const send = useRetryableSave();
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function save(path: string, body: object) {
    if (inFlight.current) return false;
    inFlight.current = true;
    setPending(true);
    setError('');
    try {
      await send(path, body);
      return true;
    } catch (error) {
      setError(errorMessage(error));
      return false;
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return { save, pending, error, clearError: () => setError('') };
}
