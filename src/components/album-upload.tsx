import { randomUUID } from 'expo-crypto';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { useAuth } from '@/auth/session';
import type { Album } from '@/trips/album';
import { tripLocalClock } from '@/trips/itinerary';
import { isCalendarDate } from '@/trips/trip';

import { DateField } from './date-field';
import { Button, colors, ErrorMessage, FormScreen, PageHeading, Panel, typography } from './ui';

type Props = { trip: Album['trip']; path: string; onCancel: () => void; onUploaded: () => void };

export function AlbumUpload({ trip, path, onCancel, onUploaded }: Props) {
  const { request } = useAuth();
  const [day, setDay] = useState(() => {
    const today = tripLocalClock(new Date(), trip.timeZone).date;
    return today < trip.startDate ? trip.startDate : today > trip.endDate ? trip.endDate : today;
  });
  const [asset, setAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [picking, setPicking] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [problem, setProblem] = useState('');
  const [failed, setFailed] = useState(false);
  const uploadInFlight = useRef(false);
  const attempts = useRef(new Map<string, string>());
  const uploading = progress !== null;
  const busy = picking || uploading;
  const dateValid = isCalendarDate(day) && day >= trip.startDate && day <= trip.endDate;

  async function choosePhoto() {
    setPicking(true);
    try {
      const selection = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'], quality: 0.9,
        preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
        shouldDownloadFromNetwork: true,
      });
      if (selection.canceled) return;
      setProblem('');
      setFailed(false);
      attempts.current.clear();
      const picked = selection.assets[0];
      if ((picked.fileSize ?? picked.file?.size ?? 0) >= 10 * 1024 * 1024) {
        setAsset(null);
        setProblem('Choose a photo smaller than 10 MB.');
      } else {
        setAsset(picked);
      }
    } catch (error) {
      setProblem(errorMessage(error));
    } finally {
      setPicking(false);
    }
  }

  async function submit() {
    if (!asset || !dateValid || uploadInFlight.current) return;
    uploadInFlight.current = true;
    setProblem('');
    setFailed(false);
    setProgress(0);
    try {
      let uploadId = attempts.current.get(day);
      if (!uploadId) {
        uploadId = randomUUID();
        attempts.current.set(day, uploadId);
      }
      const form = new FormData();
      form.append('day', day);
      form.append('uploadId', uploadId);
      const file = asset.file ?? ({ uri: asset.uri, name: asset.fileName || 'photo', type: asset.mimeType || 'image/jpeg' } as unknown as Blob);
      form.append('photo', file);
      await request(path, { method: 'POST', body: form, onUploadProgress: setProgress });
      onUploaded();
    } catch (error) {
      setProblem(errorMessage(error));
      setFailed(true);
    } finally {
      uploadInFlight.current = false;
      setProgress(null);
    }
  }

  return (
    <FormScreen>
      <PageHeading title="Add photo" detail={trip.name} />
      <Panel>
        {asset ? <Image accessibilityLabel="Selected photo preview" source={asset.uri} style={styles.preview}
          cachePolicy="none" contentFit="contain" /> : <Text style={typography.body}>Choose a JPEG, PNG, or WebP photo under 10 MB.</Text>}
        <Button label={picking ? 'Opening photo picker…' : asset ? 'Choose another photo' : 'Choose photo'}
          onPress={() => void choosePhoto()} disabled={busy} variant={asset ? 'quiet' : 'primary'} />
      </Panel>
      <DateField label="Trip day" value={day} onChange={setDay} minDate={trip.startDate} maxDate={trip.endDate}
        disabled={busy} error={dateValid ? undefined : 'Choose a day within the trip dates.'} />
      {progress !== null && (
        <Panel tone="soft">
          <Text style={typography.label} accessibilityLiveRegion="polite">
            {progress < 100 ? 'Uploading photo' : 'Saving to trip album…'}
          </Text>
          <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: progress }} style={styles.track}>
            <View style={[styles.fill, { width: `${progress}%` }]} />
          </View>
          <Text style={typography.caption}>{progress}% transferred</Text>
        </Panel>
      )}
      {problem && <ErrorMessage message={problem} />}
      <Button label={uploading ? 'Uploading…' : failed ? 'Retry upload' : 'Upload photo'}
        onPress={() => void submit()} disabled={busy || !asset || !dateValid} />
      <Button label="Cancel" onPress={onCancel} disabled={busy} variant="quiet" />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  preview: { width: '100%', height: 210, borderRadius: 12, backgroundColor: '#101F1D' },
  track: { backgroundColor: colors.surface, height: 10, borderRadius: 5, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: colors.green },
});
