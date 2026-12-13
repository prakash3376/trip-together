import { useLocalSearchParams } from 'expo-router';

export type AlbumPhoto = { id: string; uploaderId: string; day: string; thumbnailUrl: string };
export type PhotoAccess = { id: string; uploaderId: string; day: string; url: string; expiresAt: number };
export type Album = {
  trip: { name: string; startDate: string; endDate: string; timeZone: string };
  photos: AlbumPhoto[];
  expiresAt: number;
};

function routeId(value: string | string[] | undefined) {
  return typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value) ? value : null;
}

export function useAlbumRoute() {
  const params = useLocalSearchParams();
  const tripId = routeId(params.id);
  return { tripId, photoId: routeId(params.photoId), path: tripId ? `/trips/${tripId}/album` : null };
}

export function photoSections(photos: AlbumPhoto[], columns: number) {
  const days = new Map<string, AlbumPhoto[][]>();
  for (const photo of photos) {
    let rows = days.get(photo.day);
    if (!rows) {
      rows = [];
      days.set(photo.day, rows);
    }
    const row = rows.at(-1);
    if (row && row.length < columns) row.push(photo);
    else rows.push([photo]);
  }
  return Array.from(days, ([day, data]) => ({ key: day, day, data }));
}
