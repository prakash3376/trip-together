import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, Keyboard } from 'react-native';

import { ApiError, errorMessage } from '@/api/client';
import { useRetryableSave } from '@/api/use-retryable-save';
import { useAuth } from '@/auth/session';
import { DateField } from '@/components/date-field';
import { TextField } from '@/components/form-field';
import { ItineraryStatus } from '@/components/itinerary-ui';
import { TimeField } from '@/components/time-field';
import { ActionPair, Button, ErrorMessage, FormScreen, PageHeading } from '@/components/ui';
import type { Activity, ActivityDraft, Itinerary } from '@/trips/itinerary';
import { formatTripRange, isCalendarDate } from '@/trips/trip';
import { useItinerary } from '@/trips/use-itinerary';

export default function ActivityEditorScreen() {
  const { activityId, day } = useLocalSearchParams();
  const { result, path, tripId, refresh } = useItinerary();

  if (!path || !tripId) return <ItineraryStatus message="Open an activity from the itinerary." />;
  if (result.status === 'loading') return <ItineraryStatus />;
  if (result.status === 'error') return <ItineraryStatus message={result.message} retry={refresh} />;

  const { trip, activities } = result.value;
  const activity = activities.find((entry) => entry.id === activityId);
  if (activityId !== undefined && !activity) {
    return <ItineraryStatus message="This activity is unavailable." />;
  }

  const initialDate = typeof day === 'string' && isCalendarDate(day) && day >= trip.startDate && day <= trip.endDate
    ? day : trip.startDate;

  return <ActivityForm key={`${tripId}:${activity?.id ?? initialDate}:${activity?.version ?? 0}`}
    trip={trip} tripId={tripId} path={path} initialDate={initialDate} activity={activity} refresh={refresh} />;
}

type ActivityFormProps = {
  trip: Itinerary['trip']; tripId: string; path: string; initialDate: string; activity?: Activity; refresh: () => void;
};

function ActivityForm({ trip, tripId, path, initialDate, activity, refresh }: ActivityFormProps) {
  const router = useRouter();
  const navigation = useNavigation();
  const { request } = useAuth();
  const create = useRetryableSave();
  const inFlight = useRef(false);
  const [draft, setDraft] = useState<ActivityDraft>(() => ({
    title: activity?.title ?? '', date: activity?.date ?? initialDate, time: activity?.time ?? '',
    location: activity?.location ?? '', notes: activity?.notes ?? '',
  }));
  const [submitted, setSubmitted] = useState(false);
  const [pending, setPending] = useState<'save' | 'delete' | null>(null);
  const [problem, setProblem] = useState<{ message: string; stale: boolean } | null>(null);
  const titleError = draft.title.trim() ? undefined : 'Enter an activity title.';
  const locationError = draft.location.trim() ? undefined : 'Enter a location.';
  const dateError = isCalendarDate(draft.date) && draft.date >= trip.startDate && draft.date <= trip.endDate
    ? undefined : 'Choose a date within the trip.';
  const timeError = /^([01]\d|2[0-3]):[0-5]\d$/.test(draft.time) ? undefined : 'Enter a time in 24-hour HH:MM format.';

  function updateField(field: keyof ActivityDraft, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  async function submit(action: 'save' | 'delete') {
    if (inFlight.current || problem?.stale) return;
    if (action === 'save') {
      setSubmitted(true);
      if (titleError || locationError || dateError || timeError) return;
    }

    Keyboard.dismiss();
    inFlight.current = true;
    setPending(action);
    setProblem(null);
    try {
      if (action === 'delete' && activity) {
        await request(`${path}/${activity.id}`, { method: 'DELETE', body: { version: activity.version } });
      } else if (activity) {
        await request(`${path}/${activity.id}`, { method: 'PUT', body: { ...draft, version: activity.version } });
      } else {
        await create(path, { ...draft, title: draft.title.trim(), location: draft.location.trim(), notes: draft.notes.trim() });
      }
      if (navigation.isFocused()) router.dismissTo({ pathname: '/itinerary', params: { id: tripId } });
    } catch (error) {
      const stale = Boolean(activity && error instanceof ApiError && (error.status === 409 || error.status === 404));
      setProblem({ message: errorMessage(error), stale });
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  }

  function confirmDelete() {
    Alert.alert('Delete activity?', 'This removes the activity for everyone in the trip.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void submit('delete') },
    ]);
  }

  return (
    <FormScreen>
      <PageHeading title={activity ? 'Edit activity' : 'Add activity'} detail={`${formatTripRange(trip.startDate, trip.endDate)} · ${trip.timeZone}`} />
      <TextField label="Title" value={draft.title} onChangeText={(value) => updateField('title', value)}
        maxLength={120} editable={!pending} error={submitted ? titleError : undefined} />
      <ActionPair first={<DateField label="Date" value={draft.date} onChange={(value) => updateField('date', value)}
        minDate={trip.startDate} maxDate={trip.endDate} disabled={Boolean(pending)} error={submitted ? dateError : undefined} />}
      second={<TimeField label="Time" value={draft.time} onChange={(value) => updateField('time', value)}
        disabled={Boolean(pending)} error={submitted ? timeError : undefined} />} />
      <TextField label="Location" placeholder="Place name or address" value={draft.location}
        onChangeText={(value) => updateField('location', value)} maxLength={160}
        editable={!pending} error={submitted ? locationError : undefined} />
      <TextField label="Notes (optional)" multiline value={draft.notes}
        onChangeText={(value) => updateField('notes', value)} maxLength={1000} editable={!pending} />
      {submitted && (titleError || locationError || dateError || timeError) && (
        <ErrorMessage message="Check the highlighted fields before saving." />
      )}
      {problem && <ErrorMessage message={problem.message} />}
      {problem?.stale && <Button label="Load latest activity" onPress={refresh} secondary />}
      <Button label={pending === 'save' ? 'Saving…' : 'Save activity'} disabled={Boolean(pending || problem?.stale)}
        onPress={() => void submit('save')} />
      {activity && <Button label={pending === 'delete' ? 'Deleting…' : 'Delete activity'}
        disabled={Boolean(pending || problem?.stale)} onPress={confirmDelete} secondary />}
    </FormScreen>
  );
}
