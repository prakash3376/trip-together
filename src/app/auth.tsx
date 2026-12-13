import { useState } from 'react';
import { Keyboard, Text } from 'react-native';

import { errorMessage } from '@/api/client';
import { useAuth } from '@/auth/session';
import { TextField } from '@/components/form-field';
import { Button, ErrorMessage, FormScreen, PageHeading, typography } from '@/components/ui';

export default function AuthScreen() {
  const { authenticate } = useAuth();
  const [signingUp, setSigningUp] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const action = signingUp ? 'Sign up' : 'Sign in';

  async function submit() {
    if (pending) return;
    if (!email.trim() || !password || (signingUp && !name.trim())) {
      setError('Fill in all fields to continue.');
      return;
    }

    Keyboard.dismiss();
    setError('');
    setPending(true);
    try {
      await authenticate({ email: email.trim(), password }, signingUp ? name.trim() : undefined);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setPending(false);
    }
  }

  function toggleMode() {
    setError('');
    setPassword('');
    setSigningUp(!signingUp);
  }

  return (
    <FormScreen>
      <PageHeading title={signingUp ? 'Create your account' : 'Sign in'} />
      {signingUp && (
        <TextField label="Name" autoCapitalize="words" autoComplete="name" maxLength={80}
          value={name} onChangeText={setName} editable={!pending} />
      )}
      <TextField label="Email" inputMode="email" autoCapitalize="none" autoCorrect={false}
        autoComplete="email" maxLength={254} value={email} onChangeText={setEmail} editable={!pending} />
      <TextField label="Password" secureTextEntry autoCapitalize="none" autoCorrect={false}
        autoComplete={signingUp ? 'new-password' : 'current-password'} value={password}
        onChangeText={setPassword} editable={!pending} returnKeyType="done" onSubmitEditing={() => void submit()} />
      {signingUp && <Text style={typography.body}>Use at least 8 characters.</Text>}
      {error && <ErrorMessage message={error} />}
      <Button label={pending ? 'Please wait…' : action} disabled={pending} onPress={() => void submit()} />
      <Button label={signingUp ? 'Already have an account? Sign in' : 'Create an account'}
        disabled={pending} onPress={toggleMode} variant="quiet" />
    </FormScreen>
  );
}
