import * as Linking from 'expo-linking';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState, Text } from 'react-native';

import { ActivityCard, ItineraryStatus } from '@/components/itinerary-ui';
import { ActionPair, Button, ErrorMessage, PageHeading, Panel, Screen, SectionHeading, StatusPanel, typography } from '@/components/ui';
import { type Activity, directionsUrl, todaySchedule } from '@/trips/itinerary';
import { formatTripDate } from '@/trips/trip';
import { useItinerary } from '@/trips/use-itinerary';

export default function TodayScreen() {
  const router = useRouter();
  const { result, tripId, refresh } = useItinerary();
  const [now, setNow] = useState(() => new Date());
  const [directionsError, setDirectionsError] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    const update = () => setNow(new Date());
    update();
    const timer = setInterval(update, 15000);
    const appState = AppState.addEventListener('change', (state) => { if (state === 'active') update(); });
    return () => { clearInterval(timer); appState.remove(); };
  }, []));

  if (!tripId) return <ItineraryStatus message="Open Today from Trip Overview." />;
  if (result.status === 'loading') return <ItineraryStatus loading="Loading today’s plan…" />;
  if (result.status === 'error') return <ItineraryStatus message={result.message} retry={refresh} />;

  const { trip } = result.value;
  const schedule = todaySchedule(result.value, now);
  const nextIndex = schedule.status === 'during' ? schedule.entries.findIndex(({ id }) => id === schedule.nextId) : -1;
  const spotlight = schedule.status === 'during' && nextIndex > 0 ? schedule.entries[nextIndex] : undefined;
  const openItinerary = () => router.push({ pathname: '/itinerary', params: { id: tripId } });

  async function openDirections(location: string, id: string) {
    setDirectionsError(null);
    try {
      await Linking.openURL(directionsUrl(location));
    } catch {
      setDirectionsError(id);
    }
  }

  function directions(activity: Activity, featured = false) {
    return (
      <>
        {directionsError === activity.id && <ErrorMessage message="Could not open Google Maps. Try again." />}
        <Button label="Open directions" accessibilityLabel={`Open directions to ${activity.location}`}
          onPress={() => void openDirections(activity.location, activity.id)} secondary={!featured} />
      </>
    );
  }

  return (
    <Screen>
      <PageHeading title={formatTripDate(schedule.date)} detail={`${trip.name} · ${trip.timeZone}`} />
      {spotlight && <Panel tone="accent">
        <Text style={typography.label}>Next up at {spotlight.time}</Text>
        <Text style={typography.section}>{spotlight.title}</Text>
        <Text style={typography.body}>{spotlight.location}</Text>
        {directions(spotlight, true)}
      </Panel>}
      <ActionPair first={<Button label="Log expense" onPress={() => router.push({ pathname: '/expenses', params: { id: tripId, form: 'new' } })} secondary />}
        second={<Button label="Refresh schedule" onPress={refresh} variant="quiet" />} />
      {schedule.status === 'before' && (
        <StatusPanel title="Your trip is coming up" message={`Starts ${formatTripDate(trip.startDate)}.`} action="View itinerary" onAction={openItinerary} />
      )}
      {schedule.status === 'after' && (
        <StatusPanel title="This trip has ended" message={`Ended ${formatTripDate(trip.endDate)}.`} action="View itinerary" onAction={openItinerary} />
      )}
      {schedule.status === 'during' && schedule.entries.length === 0 && (
        <StatusPanel title="Nothing planned today" message="Open the itinerary to add an activity." action="View itinerary" onAction={openItinerary} />
      )}
      {schedule.status === 'during' && schedule.entries.length > 0 && !schedule.nextId && (
        <StatusPanel title="No upcoming stops" message="All of today’s activities have started." />
      )}
      {schedule.status === 'during' && schedule.entries.length > 0 && <SectionHeading title="Today’s schedule" />}
      {schedule.status === 'during' && schedule.entries.map((activity) => (
        <ActivityCard key={activity.id} activity={activity} next={activity.id === schedule.nextId}>
          {spotlight?.id !== activity.id && directions(activity, activity.id === schedule.nextId)}
        </ActivityCard>
      ))}
    </Screen>
  );
}
