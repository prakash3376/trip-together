import { Screen, StatusPanel } from './ui';

export function AlbumStatus({ message, retry, loading = 'Loading the trip album…' }: { message?: string; retry?: () => void; loading?: string }) {
  return (
    <Screen>
      <StatusPanel title={message ? 'Album unavailable' : loading} message={message} loading={!message}
        action={retry ? 'Try again' : undefined} onAction={retry} />
    </Screen>
  );
}
