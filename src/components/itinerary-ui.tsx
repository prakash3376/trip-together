import type { PropsWithChildren } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { Activity } from '@/trips/itinerary';

import { colors, Panel, Screen, StatusPanel, typography } from './ui';

export function ItineraryStatus({ message, retry, loading = 'Loading the itinerary…' }: {
  message?: string; retry?: () => void; loading?: string;
}) {
  return (
    <Screen>
      <StatusPanel title={message ? 'Schedule unavailable' : loading} message={message} loading={!message}
        action={retry ? 'Try again' : undefined} onAction={retry} />
    </Screen>
  );
}

export function ActivityCard({ activity, next = false, children }: PropsWithChildren<{ activity: Activity; next?: boolean }>) {
  return (
    <Panel tone={next ? 'accent' : 'surface'}>
      <View style={styles.timeRow}>
        <Text style={styles.time}>{activity.time}</Text>
        {next && <Text style={typography.label}>Next up</Text>}
      </View>
      <Text style={typography.section}>{activity.title}</Text>
      <Text style={typography.body}>{activity.location}</Text>
      {activity.notes ? <Text style={typography.body}>{activity.notes}</Text> : null}
      {children}
    </Panel>
  );
}

const styles = StyleSheet.create({
  timeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  time: { color: colors.green, backgroundColor: colors.lightGreen, borderRadius: 7, paddingHorizontal: 8, paddingVertical: 4,
    fontSize: 15, lineHeight: 20, fontWeight: '800', fontVariant: ['tabular-nums'] },
});
