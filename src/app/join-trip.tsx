import { useNavigation, useRouter } from 'expo-router';
import { useState } from 'react';
import { Keyboard } from 'react-native';

import { errorMessage } from '@/api/client';
import { useAuth } from '@/auth/session';
import { TextField } from '@/components/form-field';
import { Button, FormScreen, PageHeading } from '@/components/ui';
import type { TripSummary } from '@/trips/trip';

export default function JoinTripScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { request } = useAuth();
  const [code, setCode] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function joinTrip() {
    if (pending) return;
    if (!/^[A-F0-9]{16}$/i.test(code.trim())) {
      setError('Enter a valid 16-character invite code.');
      return;
    }

    Keyboard.dismiss();
    setError('');
    setPending(true);
    try {
      const trip = await request<TripSummary>('/trips/join', { method: 'POST', body: { inviteCode: code.trim() } });
      if (navigation.isFocused()) router.replace({ pathname: '/trip-overview', params: { id: trip.id } });
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setPending(false);
    }
  }

  return (
    <FormScreen>
      <PageHeading title="Join a trip" detail="Paste or type the 16-character code your friend shared." />
      <TextField label="Invite code" value={code} autoCapitalize="characters" autoCorrect={false}
        editable={!pending} onChangeText={(value) => { setCode(value); setError(''); }}
        returnKeyType="go" onSubmitEditing={() => void joinTrip()} error={error || undefined} />
      <Button label={pending ? 'Joining trip…' : 'Join Trip'} disabled={pending} onPress={() => void joinTrip()} />
    </FormScreen>
  );
}
