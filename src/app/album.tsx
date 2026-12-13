import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, SectionList, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AlbumStatus } from '@/components/album-status';
import { AlbumUpload } from '@/components/album-upload';
import { ActionPair, Button, colors, PageHeading, StatusPanel, typography } from '@/components/ui';
import { type Album, type AlbumPhoto, photoSections, useAlbumRoute } from '@/trips/album';
import { formatTripDate } from '@/trips/trip';
import { useTripQuery } from '@/trips/use-trip-query';

export default function AlbumScreen() {
  const router = useRouter();
  const { tripId, path } = useAlbumRoute();
  const { result, refresh } = useTripQuery<Album>(path);
  const [adding, setAdding] = useState(false);
  const { width, fontScale } = useWindowDimensions();
  const columns = width < 355 || fontScale > 1.35 ? 2 : 3;

  if (!path || !tripId) return <AlbumStatus message="Open the album from Trip Overview." />;
  if (result.status === 'loading') return <AlbumStatus />;
  if (result.status === 'error') return <AlbumStatus message={result.message} retry={refresh} />;

  const { trip, photos } = result.value;
  if (adding) return <AlbumUpload trip={trip} path={path} onCancel={() => setAdding(false)}
    onUploaded={() => { setAdding(false); refresh(); }} />;

  return (
    <SafeAreaView style={styles.screen} edges={['bottom', 'left', 'right']}>
      <SectionList
        sections={photoSections(photos, columns)}
        contentContainerStyle={styles.content}
        stickySectionHeadersEnabled={false}
        keyExtractor={(row) => row[0].id}
        ListHeaderComponent={(
          <View style={styles.header}>
            <PageHeading title={trip.name} detail={`${photos.length} ${photos.length === 1 ? 'photo' : 'photos'}`} />
            <ActionPair first={<Button label="Add photo" onPress={() => setAdding(true)} />}
              second={<Button label="Refresh album" onPress={refresh} variant="quiet" />} />
          </View>
        )}
        ListEmptyComponent={<StatusPanel title="No photos yet" message="Tap Add photo to choose a photo and assign it to a trip day." />}
        renderSectionHeader={({ section }) => (
          <Text accessibilityRole="header" style={styles.day}>{formatTripDate(section.day)}</Text>
        )}
        renderItem={({ item: row, index }) => (
          <View style={styles.row}>
            {row.map((photo, column) => (
              <Thumbnail key={photo.thumbnailUrl} photo={photo} position={index * columns + column + 1}
                onPress={() => router.push({ pathname: '/album-photo', params: { id: tripId, photoId: photo.id } })} />
            ))}
            {Array.from({ length: columns - row.length }, (_, column) => <View key={column} style={styles.blankTile} />)}
          </View>
        )}
      />
    </SafeAreaView>
  );
}

function Thumbnail({ photo, position, onPress }: { photo: AlbumPhoto; position: number; onPress: () => void }) {
  const [failed, setFailed] = useState(false);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Open photo ${position} from ${formatTripDate(photo.day)}`}
      accessibilityHint={failed ? 'The thumbnail could not load. Opens the full photo.' : undefined}
      onPress={onPress} style={styles.tile}>
      {failed ? <Text style={styles.tileError}>Open photo</Text> : (
        <Image source={photo.thumbnailUrl} style={styles.image} contentFit="cover" cachePolicy="none"
          recyclingKey={photo.id} onError={() => setFailed(true)} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { width: '100%', maxWidth: 620, alignSelf: 'center', paddingHorizontal: 18, paddingTop: 16, paddingBottom: 24 },
  header: { gap: 11, marginBottom: 16 },
  day: { ...typography.section, marginBottom: 8, marginTop: 12 },
  row: { flexDirection: 'row', gap: 6, marginBottom: 6 },
  tile: { flex: 1, minWidth: 0, aspectRatio: 1, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.lightGreen,
    alignItems: 'center', justifyContent: 'center' },
  blankTile: { flex: 1 },
  image: { width: '100%', height: '100%' },
  tileError: { color: colors.green, fontSize: 14, textAlign: 'center', padding: 4 },
});
