import { useNavigation, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Keyboard, Text } from 'react-native';

import { errorMessage } from '@/api/client';
import { useRetryableSave } from '@/api/use-retryable-save';
import { DiscussionStatus } from '@/components/discussion-ui';
import { TextField } from '@/components/form-field';
import { ActionPair, Button, ErrorMessage, FormScreen, PageHeading, Screen, StatusPanel, typography } from '@/components/ui';
import { type DiscussionKind, type DiscussionList, discussionTextLimit, type ThreadPreview, useDiscussionRoute } from '@/trips/discussion';
import { useDiscussionQuery } from '@/trips/use-discussion-query';

export default function DiscussionComposeScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const save = useRetryableSave();
  const { path, tripId } = useDiscussionRoute();
  const { data, error, loading, refresh } = useDiscussionQuery<DiscussionList>(path);
  const [text, setText] = useState('');
  const [kind, setKind] = useState<DiscussionKind>('discussion');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const inFlight = useRef(false);

  if (!path || !tripId) return <Screen><StatusPanel title="Choose a trip" message="Open Discussion to write a post." /></Screen>;
  if (loading) return <DiscussionStatus title="Getting the discussion ready…" />;
  if (!data) return <DiscussionStatus title="Couldn’t open the composer" error={error} retry={refresh} />;

  async function post(target: string, id: string) {
    if (inFlight.current || !text.trim()) return;
    inFlight.current = true;
    setSaving(true);
    setSaveError('');
    Keyboard.dismiss();
    try {
      const thread = await save<ThreadPreview>(target, { text: text.trim(), kind });
      if (navigation.isFocused()) router.replace({ pathname: '/discussion-thread', params: { id, threadId: thread.id } });
    } catch (cause) {
      setSaveError(errorMessage(cause));
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return (
    <FormScreen>
      <PageHeading title="New post" detail={data.tripName} />
      {data.canAnnounce && <ActionPair
        first={<Button label="Discussion" selected={kind === 'discussion'} variant={kind === 'discussion' ? 'secondary' : 'quiet'}
          disabled={saving} onPress={() => setKind('discussion')} />}
        second={<Button label="Announcement" selected={kind === 'announcement'} variant={kind === 'announcement' ? 'secondary' : 'quiet'}
          disabled={saving} onPress={() => setKind('announcement')} />}
      />}
      <TextField label="Post text" placeholder={kind === 'announcement' ? 'Share an important trip update' : 'Ask a question or share an update'}
        value={text} onChangeText={setText} multiline maxLength={discussionTextLimit} editable={!saving} />
      <Text style={typography.caption}>{text.length} / {discussionTextLimit}</Text>
      {saveError ? <ErrorMessage message={saveError} /> : null}
      <Button label={saving ? 'Posting…' : saveError ? 'Retry post' : kind === 'announcement' ? 'Post announcement' : 'Post discussion'}
        disabled={saving || !text.trim()} onPress={() => void post(path, tripId)} />
    </FormScreen>
  );
}
