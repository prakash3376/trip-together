import { useCallback, useRef, useState } from 'react';
import { Keyboard, Text } from 'react-native';

import { errorMessage } from '@/api/client';
import { useRetryableSave } from '@/api/use-retryable-save';
import { useAuth } from '@/auth/session';
import { DiscussionPost, DiscussionStatus } from '@/components/discussion-ui';
import { TextField } from '@/components/form-field';
import { Button, ErrorMessage, FormScreen, PageHeading, Screen, SectionHeading, StatusPanel, typography } from '@/components/ui';
import { discussionTextLimit, type DiscussionThread, useDiscussionRoute } from '@/trips/discussion';
import { useDiscussionQuery } from '@/trips/use-discussion-query';

export default function DiscussionThreadScreen() {
  const { threadPath } = useDiscussionRoute();
  const { request } = useAuth();
  const save = useRetryableSave();
  const readReceipt = useRef<string | null>(null);
  const busy = useRef(false);
  const [reply, setReply] = useState('');
  const [working, setWorking] = useState<'reply' | 'pin' | null>(null);
  const [problem, setProblem] = useState<{ message: string; action: 'reply' | 'pin' } | null>(null);

  const markRead = useCallback((thread: DiscussionThread) => {
    if (!threadPath) return;
    const stamp = `${threadPath}:${thread.revision}`;
    if (readReceipt.current === stamp) return;
    readReceipt.current = stamp;
    void request<void>(`${threadPath}/read`, { method: 'POST', body: { revision: thread.revision } }).catch(() => {
      if (readReceipt.current === stamp) readReceipt.current = null;
    });
  }, [request, threadPath]);

  const { data, loading, error, refreshing, refresh } = useDiscussionQuery<DiscussionThread>(threadPath, true, markRead);
  if (!threadPath) return <Screen><StatusPanel title="Choose a discussion" message="Open a thread from the Discussion list." /></Screen>;
  if (loading) return <DiscussionStatus title="Loading the thread…" />;
  if (!data) return <DiscussionStatus title="Couldn’t load this discussion" error={error} retry={refresh} />;

  async function submit(action: 'reply' | 'pin', path: string, pinned = false) {
    if (busy.current || (action === 'reply' && !reply.trim())) return;
    busy.current = true;
    setWorking(action);
    setProblem(null);
    Keyboard.dismiss();
    try {
      if (action === 'reply') {
        await save(`${path}/replies`, { text: reply.trim() });
        setReply('');
      } else {
        await request<void>(`${path}/pin`, { method: 'PUT', body: { pinned } });
      }
      refresh();
    } catch (cause) {
      setProblem({ message: errorMessage(cause), action });
    } finally {
      busy.current = false;
      setWorking(null);
    }
  }

  return (
    <FormScreen refreshing={refreshing} onRefresh={refresh}>
      <PageHeading title={data.kind === 'announcement' ? 'Announcement' : 'Discussion'} />
      {error ? <ErrorMessage message="Couldn’t refresh the thread. Pull down to try again." /> : null}
      <DiscussionPost message={data} timeZone={data.timeZone} announcement={data.kind === 'announcement'} pinned={data.pinned} />
      {data.canPin && <Button label={working === 'pin' ? 'Saving…' : data.pinned ? 'Unpin announcement' : 'Pin announcement'}
        variant="quiet" disabled={Boolean(working)} onPress={() => void submit('pin', threadPath, !data.pinned)} />}
      {problem?.action === 'pin' ? <ErrorMessage message={problem.message} /> : null}
      <SectionHeading title={`Replies (${data.replies.length})`} />
      {data.replies.length === 0 && <Text style={typography.body}>No replies yet. Start the conversation below.</Text>}
      {data.replies.map((entry) => <DiscussionPost key={entry.id} message={entry} timeZone={data.timeZone} />)}
      <TextField label="Write a reply" value={reply} onChangeText={setReply} multiline maxLength={discussionTextLimit} editable={!working} />
      {problem?.action === 'reply' ? <ErrorMessage message={problem.message} /> : null}
      <Button label={working === 'reply' ? 'Sending…' : problem?.action === 'reply' ? 'Retry reply' : 'Send reply'}
        disabled={Boolean(working) || !reply.trim()} onPress={() => void submit('reply', threadPath)} />
    </FormScreen>
  );
}
