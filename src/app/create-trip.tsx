import { useNavigation, useRouter } from 'expo-router';
import { type ComponentRef, useRef, useState } from 'react';
import { Keyboard, type TextInput } from 'react-native';

import { errorMessage } from '@/api/client';
import { useRetryableSave } from '@/api/use-retryable-save';
import { DateField } from '@/components/date-field';
import { TextField } from '@/components/form-field';
import { ActionPair, Button, ErrorMessage, FormScreen, PageHeading, Panel, SectionHeading } from '@/components/ui';
import { emptyDraft, type TripDraft, type TripSummary, validateTrip } from '@/trips/trip';

export default function CreateTripScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const save = useRetryableSave();
  const [draft, setDraft] = useState(emptyDraft);
  const [submitted, setSubmitted] = useState(false);
  const [pending, setPending] = useState(false);
  const [apiError, setApiError] = useState('');
  const inFlight = useRef(false);
  const destinationInput = useRef<ComponentRef<typeof TextInput>>(null);
  const result = validateTrip(draft);
  const errors = submitted && 'errors' in result ? result.errors : undefined;

  function updateField(field: keyof TripDraft, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  async function createTrip() {
    if (inFlight.current) return;
    setSubmitted(true);
    setApiError('');
    if ('errors' in result) return;

    Keyboard.dismiss();
    inFlight.current = true;
    setPending(true);
    try {
      const trip = await save<TripSummary>('/trips', result.trip);
      if (navigation.isFocused()) router.replace({ pathname: '/trip-overview', params: { id: trip.id } });
    } catch (error) {
      setApiError(errorMessage(error));
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <FormScreen>
      <PageHeading title="Plan a trip" detail="Set your destination, dates, and budget per person." />
      <Panel>
      <TextField
        label="Trip name"
        placeholder="e.g. Long weekend in Goa"
        value={draft.name}
        onChangeText={(value) => updateField('name', value)}
        error={errors?.name}
        autoCapitalize="words"
        maxLength={120}
        editable={!pending}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => destinationInput.current?.focus()}
      />
      <TextField
        ref={destinationInput}
        label="Destination"
        placeholder="e.g. Goa, India"
        value={draft.destination}
        onChangeText={(value) => updateField('destination', value)}
        error={errors?.destination}
        autoCapitalize="words"
        maxLength={160}
        editable={!pending}
        returnKeyType="done"
      />
      </Panel>
      <Panel>
        <SectionHeading title="Travel dates" />
        <ActionPair first={<DateField
        label="Start date"
        value={draft.startDate}
        onChange={(value) => updateField('startDate', value)}
        error={errors?.startDate}
        disabled={pending}
      />} second={<DateField
        label="End date"
        value={draft.endDate}
        onChange={(value) => updateField('endDate', value)}
        error={errors?.endDate}
        disabled={pending}
      />} />
      </Panel>
      <TextField
        label="Budget per person (INR)"
        placeholder="e.g. 5000.50"
        value={draft.budget}
        onChangeText={(value) => updateField('budget', value)}
        error={errors?.budget}
        editable={!pending}
        inputMode="decimal"
        returnKeyType="done"
      />
      {errors && <ErrorMessage message="Check the highlighted fields before creating your trip." />}
      {apiError && <ErrorMessage message={apiError} />}
      <Button label={pending ? 'Creating trip…' : 'Create Trip'} disabled={pending} onPress={() => void createTrip()} />
    </FormScreen>
  );
}
