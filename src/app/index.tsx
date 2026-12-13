import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { useAuth } from '@/auth/session';
import { ActionPair, Button, colors, ErrorMessage, Screen, StatusPanel, typography } from '@/components/ui';
import { formatInr } from '@/trips/money';
import { formatTripRange, type TripSummary } from '@/trips/trip';
import { useTripQuery } from '@/trips/use-trip-query';

export default function HomeScreen() {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const { result, refresh } = useTripQuery<TripSummary[]>('/trips', { loadOnMount: true });
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');

  async function handleSignOut() {
    if (signingOut) return;
    setSignOutError('');
    setSigningOut(true);
    try {
      await signOut();
    } catch (error) {
      setSignOutError(errorMessage(error));
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <Screen>
      <View style={styles.hero}>
        <Text accessibilityRole="header" style={[typography.title, styles.heroTitle]}>
          My trips
        </Text>
        <ActionPair
          first={<Button label="Create Trip" variant="light" disabled={signingOut} onPress={() => router.push('/create-trip')} />}
          second={<Button label="Join Trip" variant="quiet" disabled={signingOut} onPress={() => router.push('/join-trip')} />}
        />
      </View>
      <View style={styles.list}>
        {result.status === 'loading' && <StatusPanel title="Loading your trips…" loading />}
        {result.status === 'error' && (
          <StatusPanel title="Couldn’t load your trips" message={result.message}
            action={signingOut ? undefined : 'Retry loading trips'} onAction={refresh} />
        )}
        {result.status === 'ready' && result.value.length === 0 && (
          <StatusPanel title="No trips yet" message="Create a trip or join one with an invite code." />
        )}
        {result.status === 'ready' && result.value.map((trip) => {
          const dates = formatTripRange(trip.startDate, trip.endDate);
          return <Pressable key={trip.id} accessibilityRole="button" disabled={signingOut}
            accessibilityLabel={`${trip.name}, ${trip.destination}, ${dates}, ${formatInr(trip.budgetPaise)} per person`}
            accessibilityHint="Opens Trip Overview"
            onPress={() => router.push({ pathname: '/trip-overview', params: { id: trip.id } })}
            style={({ pressed }) => [styles.trip, pressed && styles.tripPressed]}>
            <View style={styles.tripHeading}>
              <Text style={[typography.section, styles.tripName]}>{trip.name}</Text>
              <Text accessible={false} style={styles.chevron}>›</Text>
            </View>
            <Text style={typography.label}>{trip.destination}</Text>
            <Text style={typography.body}>{dates}</Text>
            <View style={styles.budget}><Text style={typography.caption}>{formatInr(trip.budgetPaise)} per person</Text></View>
          </Pressable>;
        })}
      </View>
      <View style={styles.list}>
        <Text style={typography.body}>Signed in as {user?.name}</Text>
        {signOutError && <ErrorMessage message={signOutError} />}
        <Button label={signingOut ? 'Signing out…' : 'Sign out'} disabled={signingOut} onPress={() => void handleSignOut()} variant="quiet" />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.green, borderRadius: 22, padding: 18, gap: 15 },
  heroTitle: { color: colors.surface },
  list: { gap: 10 },
  trip: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 18, padding: 15, gap: 4 },
  tripHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  tripName: { flex: 1 },
  chevron: { color: colors.green, fontSize: 25, lineHeight: 28 },
  budget: { alignSelf: 'flex-start', maxWidth: '100%', backgroundColor: colors.lightGreen, marginTop: 5, paddingVertical: 5, paddingHorizontal: 9, borderRadius: 8 },
  tripPressed: { backgroundColor: colors.lightGreen },
});
