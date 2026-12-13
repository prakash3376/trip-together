import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AuthProvider, useAuth } from '@/auth/session';
import { errorMessage } from '@/api/client';
import { Button, colors, ErrorMessage } from '@/components/ui';

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <RootStack />
    </AuthProvider>
  );
}

function RootStack() {
  const { sessionId, restore, retryRestore, signOut } = useAuth();
  const [discarding, setDiscarding] = useState(false);
  const [discardError, setDiscardError] = useState('');

  async function discardSession() {
    setDiscardError('');
    setDiscarding(true);
    try {
      await signOut();
    } catch (error) {
      setDiscardError(errorMessage(error));
    } finally {
      setDiscarding(false);
    }
  }
  if (restore.state !== 'ready') {
    return (
      <SafeAreaView style={styles.restore}>
        {restore.state === 'error' ? (
          <>
            <ErrorMessage message={restore.message} />
            {discardError && <ErrorMessage message={discardError} />}
            <Button label="Try again" onPress={() => { setDiscardError(''); retryRestore(); }} disabled={discarding} />
            <Button label="Sign out on this device" onPress={() => void discardSession()} disabled={discarding} secondary />
          </>
        ) : <ActivityIndicator accessibilityLabel="Restoring session" color={colors.green} />}
      </SafeAreaView>
    );
  }

  return (
    <Stack
      key={sessionId ?? 'signed-out'}
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.ink,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.background },
      }}>
      <Stack.Protected guard={sessionId !== null}>
        <Stack.Screen name="index" options={{ title: 'Trip Together' }} />
        <Stack.Screen name="create-trip" options={{ title: 'Create Trip' }} />
        <Stack.Screen name="trip-overview" options={{ title: 'Trip Overview' }} />
        <Stack.Screen name="discussion" options={{ title: 'Trip Discussion' }} />
        <Stack.Screen name="discussion-compose" options={{ title: 'New Post' }} />
        <Stack.Screen name="discussion-thread" options={{ title: 'Thread' }} />
        <Stack.Screen name="itinerary" options={{ title: 'Itinerary' }} />
        <Stack.Screen name="today" options={{ title: 'Today' }} />
        <Stack.Screen name="activity-editor" options={{ title: 'Activity' }} />
        <Stack.Screen name="expenses" options={{ title: 'Expenses' }} />
        <Stack.Screen name="balances" options={{ title: 'Balances' }} />
        <Stack.Screen name="album" options={{ title: 'Trip Album' }} />
        <Stack.Screen name="album-photo" options={{ title: 'Photo' }} />
        <Stack.Screen name="join-trip" options={{ title: 'Join Trip' }} />
      </Stack.Protected>
      <Stack.Protected guard={sessionId === null}>
        <Stack.Screen name="auth" options={{ title: 'Trip Together' }} />
      </Stack.Protected>
    </Stack>
  );
}

const styles = StyleSheet.create({
  restore: { flex: 1, backgroundColor: colors.background, justifyContent: 'center', padding: 24, gap: 16 },
});
