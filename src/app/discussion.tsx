import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { DiscussionStatus } from '@/components/discussion-ui';
import { Button, colors, ErrorMessage, PageHeading, Screen, SectionHeading, StatusPanel, typography } from '@/components/ui';
import { type DiscussionList, discussionTimestamp, useDiscussionRoute } from '@/trips/discussion';
import { useDiscussionQuery } from '@/trips/use-discussion-query';

export default function DiscussionScreen() {
  const router = useRouter();
  const { path, tripId } = useDiscussionRoute();
  const { data, error, loading, refreshing, refresh } = useDiscussionQuery<DiscussionList>(path, true);

  if (!tripId) return <Screen><StatusPanel title="Choose a trip" message="Open Discussion from Trip Overview." /></Screen>;
  if (loading) return <DiscussionStatus title="Loading discussions…" />;
  if (!data) return <DiscussionStatus title="Couldn’t load discussions" error={error} retry={refresh} />;

  const pinned = data.threads.filter((thread) => thread.pinned);
  const recent = data.threads.filter((thread) => !thread.pinned);
  const { timeZone } = data;

  function renderThread(thread: DiscussionList['threads'][number]) {
    const label = [thread.pinned ? 'Pinned announcement' : thread.kind === 'announcement' ? 'Announcement' : 'Discussion',
      thread.unread ? 'Unread' : undefined, thread.authorName, thread.text].filter(Boolean).join('. ');
    return (
      <Pressable key={thread.id} accessibilityRole="button" accessibilityLabel={label}
        accessibilityHint="Opens the thread and its replies"
        onPress={() => router.push({ pathname: '/discussion-thread', params: { id: tripId, threadId: thread.id } })}
        style={({ pressed }) => [styles.thread, thread.pinned && styles.pinned, pressed && styles.pressed]}>
        <View style={styles.row}>
          <Text style={typography.label}>{thread.authorName}</Text>
          {thread.unread && <Text style={styles.unread}>Unread</Text>}
        </View>
        <Text numberOfLines={3} style={styles.preview}>{thread.text}</Text>
        <View style={styles.row}>
          {thread.kind === 'announcement' && !thread.pinned && <Text style={typography.caption}>Announcement</Text>}
          <Text style={typography.caption}>{discussionTimestamp(thread.createdAt, timeZone)}</Text>
          <Text style={typography.caption}>{thread.replyCount} {thread.replyCount === 1 ? 'reply' : 'replies'}</Text>
        </View>
      </Pressable>
    );
  }

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <PageHeading title="Discussion" detail={data.tripName} />
      <Button label="New post" onPress={() => router.push({ pathname: '/discussion-compose', params: { id: tripId } })} />
      {error ? <ErrorMessage message="Couldn’t refresh discussions. Pull down to try again." /> : null}
      {data.threads.length === 0 && <StatusPanel title="No discussions yet" message="Tap New post to start a conversation with your trip." />}
      {pinned.length > 0 && <SectionHeading title="Pinned announcements" />}
      {pinned.map(renderThread)}
      {recent.length > 0 && <SectionHeading title="Recent discussions" />}
      {recent.map(renderThread)}
    </Screen>
  );
}

const styles = StyleSheet.create({
  thread: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: 14, gap: 8 },
  pinned: { backgroundColor: colors.sand },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 5 },
  preview: { ...typography.body, color: colors.ink },
  unread: { ...typography.caption, color: colors.green, fontWeight: '800', backgroundColor: colors.lightGreen,
    borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 },
  pressed: { opacity: 0.72 },
});
