import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Keyboard, Text } from 'react-native';

import { useAuth } from '@/auth/session';
import { TextField } from '@/components/form-field';
import { LedgerCard, LedgerLine, LedgerStatus } from '@/components/ledger-ui';
import { ActionPair, Button, ErrorMessage, FormScreen, PageHeading, Screen, SectionHeading, StatusPanel, typography } from '@/components/ui';
import type { Debt } from '@/trips/expenses';
import { tripLocalClock } from '@/trips/itinerary';
import { formatInr, inrInputValue, parseInr } from '@/trips/money';
import { formatTripDate } from '@/trips/trip';
import { useExpenses, useLedgerSave } from '@/trips/use-expenses';

export default function BalancesScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { result, refresh, path, tripId } = useExpenses();
  const mutation = useLedgerSave();
  const [selected, setSelected] = useState<Debt | null>(null);
  const [amount, setAmount] = useState('');
  const [submitted, setSubmitted] = useState(false);

  if (!path || !tripId) return <LedgerStatus message="Open Balances from Trip Overview." />;
  if (result.status === 'loading') return <LedgerStatus loading="Loading balances…" />;
  if (result.status === 'error') return <LedgerStatus message={result.message} retry={refresh} />;

  const ledger = result.value;
  const names = new Map(ledger.members.map((member) => [member.id, member.name]));
  const memberName = (id: string) => id === user?.id ? 'You' : names.get(id) ?? 'Trip member';
  const repaymentPath = `${path}/repayments`;

  if (selected) {
    const debt = selected;
    const { amountPaise } = parseInr(amount);
    const fieldError = !amountPaise ? 'Enter a positive amount with up to two decimal places.'
      : amountPaise > debt.amountPaise ? 'Enter an amount up to the amount owed.' : undefined;

    async function recordRepayment() {
      setSubmitted(true);
      if (fieldError || !amountPaise) return;
      Keyboard.dismiss();
      if (await mutation.save(repaymentPath, { fromId: debt.fromId, toId: debt.toId, amountPaise })) {
        setSelected(null);
        refresh();
      }
    }

    return (
      <FormScreen>
        <PageHeading title="Record repayment" detail="Only enter an amount already paid outside the app." />
        <LedgerCard tone="soft">
          <LedgerLine label="From" value={memberName(debt.fromId)} />
          <LedgerLine label="To" value={memberName(debt.toId)} />
          <LedgerLine label="Outstanding" value={formatInr(debt.amountPaise)} />
        </LedgerCard>
        <TextField label="Amount paid (INR)" value={amount} onChangeText={setAmount} inputMode="decimal"
          editable={!mutation.pending} error={submitted ? fieldError : undefined} />
        <Button label="Use full amount" onPress={() => setAmount(inrInputValue(debt.amountPaise))} disabled={mutation.pending} secondary />
        {mutation.error && <ErrorMessage message={mutation.error} />}
        <Button label={mutation.pending ? 'Saving…' : 'Save repayment'} onPress={() => void recordRepayment()} disabled={mutation.pending} />
        <Button label="Cancel" onPress={() => { mutation.clearError(); setSelected(null); }} disabled={mutation.pending} variant="quiet" />
      </FormScreen>
    );
  }

  function startRepayment(debt: Debt) {
    setAmount('');
    setSubmitted(false);
    setSelected(debt);
  }

  const outgoing = ledger.balances.filter((debt) => debt.fromId === user?.id);
  const incoming = ledger.balances.filter((debt) => debt.toId === user?.id);
  const other = ledger.balances.filter((debt) => debt.fromId !== user?.id && debt.toId !== user?.id);

  function debtCard(debt: Debt, tone?: 'accent' | 'soft') {
    return (
      <LedgerCard key={`${debt.fromId}:${debt.toId}`} tone={tone}>
        <Text style={typography.amount}>{formatInr(debt.amountPaise)}</Text>
        <LedgerLine label="Owed by" value={memberName(debt.fromId)} />
        <LedgerLine label="Owed to" value={memberName(debt.toId)} />
        <Button label="Record repayment" accessibilityLabel={`Record repayment from ${memberName(debt.fromId)} to ${memberName(debt.toId)}`}
          onPress={() => startRepayment(debt)} variant={tone === 'accent' ? 'primary' : 'quiet'} />
      </LedgerCard>
    );
  }

  return (
    <Screen>
      <PageHeading title={ledger.trip.name} />
      {ledger.balances.length ? (
        <>
          <SectionHeading title="You owe" />
          {outgoing.length ? outgoing.map((debt) => debtCard(debt, 'accent')) : <Text style={typography.body}>You have nothing to repay.</Text>}
          {incoming.length > 0 && <SectionHeading title="Owed to you" />}
          {incoming.map((debt) => debtCard(debt, 'soft'))}
          {other.length > 0 && <SectionHeading title="Between other members" />}
          {other.map((debt) => debtCard(debt))}
        </>
      ) : <StatusPanel title="No outstanding balances" message="If a member owes something after an expense is logged, it will appear here." />}
      <ActionPair first={<Button label="Refresh balances" onPress={refresh} variant="quiet" />}
        second={<Button label="View expenses" onPress={() => router.navigate({ pathname: '/expenses', params: { id: tripId } })} secondary />} />
      <SectionHeading title="Repayment history" />
      {ledger.repayments.length === 0 && <Text style={typography.body}>No repayments recorded yet.</Text>}
      {ledger.repayments.map((repayment) => (
        <LedgerCard key={repayment.id}>
          <LedgerLine label={formatTripDate(tripLocalClock(new Date(repayment.recordedAt), ledger.trip.timeZone).date)} value={formatInr(repayment.amountPaise)} />
          <LedgerLine label="Paid by" value={memberName(repayment.fromId)} />
          <LedgerLine label="Received by" value={memberName(repayment.toId)} />
        </LedgerCard>
      ))}
    </Screen>
  );
}
