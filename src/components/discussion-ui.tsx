import { StyleSheet, Text, View } from 'react-native';

import { type DiscussionMessage, discussionTimestamp } from '@/trips/discussion';

import { colors, Panel, Screen, StatusPanel, typography } from './ui';

export function DiscussionStatus({ title, error, retry }: { title: string; error?: string; retry?: () => void }) {
  return <Screen><StatusPanel title={title} message={error} loading={!error}
    action={retry ? 'Try again' : undefined} onAction={retry} /></Screen>;
}

export function DiscussionPost({ message, timeZone, announcement, pinned }: {
  message: DiscussionMessage; timeZone: string; announcement?: boolean; pinned?: boolean;
}) {
  return (
    <Panel tone={announcement ? 'accent' : 'surface'}>
      {announcement ? <Text style={typography.caption}>{pinned ? 'Pinned announcement' : 'Announcement'}</Text> : null}
      <View style={styles.byline}>
        <Text style={typography.label}>{message.authorName}</Text>
        <Text style={typography.caption}>{discussionTimestamp(message.createdAt, timeZone)}</Text>
      </View>
      <Text selectable style={styles.message}>{message.text}</Text>
    </Panel>
  );
}

const styles = StyleSheet.create({
  byline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 6 },
  message: { ...typography.body, color: colors.ink },
});
