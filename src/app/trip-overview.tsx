import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { useAuth } from '@/auth/session';
import { ActionPair, Button, colors, ErrorMessage, Panel, Screen, SectionHeading, StatusPanel, typography } from '@/components/ui';
import { discussionPath } from '@/trips/discussion';
import { formatInr } from '@/trips/money';
import { formatTripRange, type TripDetails } from '@/trips/trip';
import { useTripQuery } from '@/trips/use-trip-query';
import { useDiscussionQuery } from '@/trips/use-discussion-query';

export default function TripOverviewScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const { user } = useAuth();
  const path = typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id) ? `/trips/${id}` : null;
  const { result, refresh } = useTripQuery<TripDetails>(path);
  const forum = discussionPath(id);
  const { data: unreadDiscussion } = useDiscussionQuery<{ count: number }>(forum ? `${forum}/unread` : null);
  const [shareError, setShareError] = useState('');

  if (!path || result.status !== 'ready') {
    return (
      <Screen>
        {!path && <StatusPanel title="Choose a trip" message="Open a trip from My trips to see its details." />}
        {path && result.status === 'loading' && <StatusPanel title="Loading trip details…" loading />}
        {path && result.status === 'error' && (
          <StatusPanel title="Couldn’t load this trip" message={result.message} action="Try again" onAction={refresh} />
        )}
        <Button label="Back to My trips" onPress={() => router.dismissTo('/')} variant="quiet" />
      </Screen>
    );
  }

  const trip = result.value;

  async function shareInvite() {
    setShareError('');
    try {
      await Share.share({ message: `Join ${trip.name} in Trip Together with invite code ${trip.inviteCode}.` });
    } catch (error) {
      setShareError(errorMessage(error));
    }
  }

  return (
    <Screen>
      <View style={styles.hero}>
        <Text accessibilityRole="header" style={[typography.title, styles.heroText]}>{trip.name}</Text>
        <View style={styles.summary}>
          <Text style={[typography.label, styles.heroText]}>{trip.destination}</Text>
          <Text style={[typography.body, styles.heroDetail]}>{formatTripRange(trip.startDate, trip.endDate)}</Text>
          <Text style={[typography.body, styles.heroDetail]}>{formatInr(trip.budgetPaise)} budget per person</Text>
        </View>
        <Button label="Open today’s plan" variant="light" onPress={() => router.push({ pathname: '/today', params: { id: trip.id } })} />
      </View>
      <View style={styles.links}>
        <ActionPair
          first={<TripLink label="Itinerary" detail="Plans by day" onPress={() => router.push({ pathname: '/itinerary', params: { id: trip.id } })} />}
          second={<TripLink label="Trip Album" detail="Find or add photos" onPress={() => router.push({ pathname: '/album', params: { id: trip.id } })} />}
        />
        <ActionPair
          first={<TripLink label="Expenses" detail="Log shared spending" onPress={() => router.push({ pathname: '/expenses', params: { id: trip.id } })} />}
          second={<TripLink label="Balances" detail="See what you owe" onPress={() => router.push({ pathname: '/balances', params: { id: trip.id } })} />}
        />
        <TripLink label="Discussion" detail="Posts and announcements" badge={unreadDiscussion?.count}
          onPress={() => router.push({ pathname: '/discussion', params: { id: trip.id } })} />
      </View>
      <Panel tone="soft">
        <SectionHeading title="Invite friends" />
        <Text style={typography.caption}>Invite code</Text>
        <Text selectable style={styles.code}>{trip.inviteCode}</Text>
        <Text style={typography.body}>Friends enter this code in Join Trip after signing in.</Text>
        {shareError ? <ErrorMessage message={shareError} /> : null}
        <Button label="Share invite code" onPress={() => void shareInvite()} variant="quiet" />
      </Panel>
      <Panel>
        <SectionHeading title={`Members (${trip.members.length})`} />
        {trip.members.map((member) => (
          <View key={member.id} style={styles.member}>
            <Text style={typography.label}>{member.name}{member.id === user?.id ? ' (you)' : ''}</Text>
            {member.id === trip.creatorId && <Text style={typography.caption}>Organizer</Text>}
          </View>
        ))}
        <Button label="Refresh members" onPress={refresh} variant="quiet" />
      </Panel>
      <Button label="Back to My trips" onPress={() => router.dismissTo('/')} variant="quiet" />
    </Screen>
  );
}

function TripLink({ label, detail, onPress, badge = 0 }: { label: string; detail: string; onPress: () => void; badge?: number }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={badge ? `${label}, ${badge} unread ${badge === 1 ? 'thread' : 'threads'}` : label}
      accessibilityHint={detail} onPress={onPress}
      style={({ pressed }) => [styles.link, pressed && styles.linkPressed]}>
      <View style={styles.linkText}>
        <Text style={typography.label}>{label}</Text>
        <Text style={typography.caption}>{detail}</Text>
      </View>
      {badge > 0 ? <Text accessible={false} style={styles.badge}>{badge > 99 ? '99+' : badge}</Text> : null}
      <Text accessible={false} style={styles.chevron}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.green, borderRadius: 22, padding: 18, gap: 13 },
  heroText: { color: colors.surface },
  heroDetail: { color: colors.lightGreen },
  summary: { gap: 2 },
  links: { gap: 9 },
  link: { flex: 1, minHeight: 65, borderRadius: 15, borderWidth: 1, backgroundColor: colors.surface, borderColor: colors.border, padding: 11,
    flexDirection: 'row', alignItems: 'center', gap: 6 },
  linkPressed: { backgroundColor: colors.lightGreen },
  linkText: { flex: 1, gap: 2 },
  chevron: { color: colors.green, fontSize: 23, lineHeight: 25 },
  badge: { ...typography.label, color: colors.surface, backgroundColor: colors.green, paddingHorizontal: 9,
    paddingVertical: 3, borderRadius: 16, textAlign: 'center' },
  member: { paddingVertical: 7, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 5 },
  code: { color: colors.green, fontSize: 21, lineHeight: 28, fontWeight: '800', letterSpacing: 0.8 },
});
