import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ActivityCard, ItineraryStatus } from '@/components/itinerary-ui';
import { ActionPair, Button, colors, PageHeading, Screen, SectionHeading, typography } from '@/components/ui';
import { daysPerPage, itineraryPage, tripDayCount } from '@/trips/itinerary';
import { formatTripDate } from '@/trips/trip';
import { useItinerary } from '@/trips/use-itinerary';

export default function ItineraryScreen() {
  const router = useRouter();
  const { result, tripId, refresh } = useItinerary();
  const [page, setPage] = useState(0);

  if (!tripId) return <ItineraryStatus message="Open the itinerary from Trip Overview." />;
  if (result.status === 'loading') return <ItineraryStatus />;
  if (result.status === 'error') return <ItineraryStatus message={result.message} retry={refresh} />;

  const { trip } = result.value;
  const dayCount = tripDayCount(trip.startDate, trip.endDate);
  const lastPage = Math.ceil(dayCount / daysPerPage) - 1;
  const visiblePage = Math.min(page, lastPage);
  const days = itineraryPage(result.value, visiblePage);

  function changePage(offset: number) {
    setPage(Math.max(0, Math.min(lastPage, visiblePage + offset)));
  }

  return (
    <Screen>
      <PageHeading title={trip.name} detail={`Activity times in ${trip.timeZone}`} />
      <ActionPair first={<Button label="Open today’s plan" onPress={() => router.push({ pathname: '/today', params: { id: tripId } })} secondary />}
        second={<Button label="Refresh itinerary" onPress={refresh} variant="quiet" />} />
      {lastPage > 0 && (
        <View style={styles.pagination}>
          <Text style={typography.body}>
            Days {visiblePage * daysPerPage + 1}–{visiblePage * daysPerPage + days.length} of {dayCount}
          </Text>
          <ActionPair first={<Button label="Previous days" disabled={visiblePage === 0} onPress={() => changePage(-1)} secondary />}
            second={<Button label="Next days" disabled={visiblePage === lastPage} onPress={() => changePage(1)} secondary />} />
        </View>
      )}
      {days.map((day) => (
        <View key={day.date} style={styles.day}>
          <SectionHeading title={formatTripDate(day.date)} />
          {day.activities.length === 0 && <Text style={typography.body}>No activities planned.</Text>}
          <Button label="Add activity" accessibilityLabel={`Add activity for ${formatTripDate(day.date)}`}
            variant={day.activities.length ? 'quiet' : 'secondary'} onPress={() => router.push({
              pathname: '/activity-editor', params: { id: tripId, day: day.date },
            })} />
          {day.activities.map((activity) => (
            <ActivityCard key={activity.id} activity={activity}>
              <Button label="Edit activity" accessibilityLabel={`Edit ${activity.title}`} variant="quiet" onPress={() => router.push({
                pathname: '/activity-editor', params: { id: tripId, activityId: activity.id },
              })} />
            </ActivityCard>
          ))}
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pagination: { gap: 8 },
  day: { borderTopColor: colors.border, borderTopWidth: 1, paddingTop: 13, gap: 10 },
});
