import { useLocalSearchParams } from 'expo-router';

export const discussionTextLimit = 2000;
export type DiscussionKind = 'discussion' | 'announcement';

export type DiscussionMessage = { id: string; authorName: string; text: string; createdAt: string };
export type ThreadPreview = DiscussionMessage & {
  kind: DiscussionKind; pinned: boolean; revision: number; lastActivityAt: string; replyCount: number;
};
export type DiscussionList = {
  tripName: string; timeZone: string; canAnnounce: boolean; threads: (ThreadPreview & { unread: boolean })[];
};
export type DiscussionThread = ThreadPreview & { replies: DiscussionMessage[]; timeZone: string; canPin: boolean };

export function discussionPath(tripId: string | string[] | undefined) {
  return typeof tripId === 'string' && /^[a-f0-9]{24}$/i.test(tripId) ? `/trips/${tripId}/discussion` : null;
}

export function useDiscussionRoute() {
  const { id, threadId } = useLocalSearchParams();
  const path = discussionPath(id);
  return {
    path,
    tripId: path && typeof id === 'string' ? id : null,
    threadPath: path && typeof threadId === 'string' && /^[a-f0-9]{24}$/i.test(threadId) ? `${path}/${threadId}` : null,
  };
}

export function discussionTimestamp(value: string, timeZone: string) {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone, month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
  }).format(new Date(value));
}
