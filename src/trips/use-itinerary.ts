import { useLocalSearchParams } from 'expo-router';

import type { Itinerary } from './itinerary';
import { useTripQuery } from './use-trip-query';

export function useItinerary() {
  const { id } = useLocalSearchParams();
  const tripId = typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id) ? id : null;
  const path = tripId ? `/trips/${tripId}/itinerary` : null;
  return { ...useTripQuery<Itinerary>(path), tripId, path };
}
