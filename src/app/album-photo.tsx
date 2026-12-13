import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AlbumStatus } from '@/components/album-status';
import { colors, typography } from '@/components/ui';
import { type PhotoAccess, useAlbumRoute } from '@/trips/album';
import { formatTripDate } from '@/trips/trip';
import { useTripQuery } from '@/trips/use-trip-query';

export default function AlbumPhotoScreen() {
  const { path, photoId } = useAlbumRoute();
  const photoPath = path && photoId ? `${path}/${photoId}` : null;
  const { result, refresh } = useTripQuery<PhotoAccess>(photoPath);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);

  if (!photoPath) return <AlbumStatus message="Open a photo from the album." />;
  if (result.status === 'loading') return <AlbumStatus loading="Getting the full photo…" />;
  if (result.status === 'error') return <AlbumStatus message={result.message} retry={refresh} />;
  const photo = result.value;
  if (failedUrl === photo.url) return <AlbumStatus message="Could not load the photo. Try again for a fresh link."
    retry={() => { setFailedUrl(null); setLoadedUrl(null); refresh(); }} />;

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.screen}>
      <View style={styles.top}>
        <Text accessibilityRole="header" style={styles.date}>{formatTripDate(photo.day)}</Text>
      </View>
      <Image accessibilityLabel={`Trip photo from ${formatTripDate(photo.day)}`} source={photo.url}
        style={styles.photo} contentFit="contain" cachePolicy="none" onLoad={() => setLoadedUrl(photo.url)}
        onError={() => setFailedUrl(photo.url)} />
      {loadedUrl !== photo.url && <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.loading]}>
        <ActivityIndicator color={colors.lime} accessibilityLabel="Loading full photo" />
      </View>}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#101F1D' },
  top: { paddingHorizontal: 18, paddingVertical: 13 },
  date: { ...typography.label, color: colors.lightGreen },
  photo: { flex: 1 },
  loading: { alignItems: 'center', justifyContent: 'center' },
});
