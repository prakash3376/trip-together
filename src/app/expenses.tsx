import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Keyboard, Text, View } from 'react-native';

import { useAuth } from '@/auth/session';
import { DateField } from '@/components/date-field';
import { TextField } from '@/components/form-field';
import { LedgerCard, LedgerLine, LedgerStatus, MemberChoices } from '@/components/ledger-ui';
import { ActionPair, Button, ErrorMessage, FormScreen, PageHeading, Screen, SectionHeading, StatusPanel, typography } from '@/components/ui';
import type { Ledger } from '@/trips/expenses';
import { tripLocalClock } from '@/trips/itinerary';
import { formatInr, parseInr } from '@/trips/money';
import { formatTripDate, isCalendarDate } from '@/trips/trip';
import { useExpenses, useLedgerSave } from '@/trips/use-expenses';

export default function ExpensesScreen() {
  const router = useRouter();
  const { form } = useLocalSearchParams();
  const { user } = useAuth();
  const { result, refresh, tripId, path } = useExpenses();
  const saveExpense = useLedgerSave();
  const [adding, setAdding] = useState(form === 'new');
  const [showBudgets, setShowBudgets] = useState(false);

  if (!tripId || !path) return <LedgerStatus message="Open Expenses from Trip Overview." />;
  if (result.status === 'loading') return <LedgerStatus />;
  if (result.status === 'error') return <LedgerStatus message={result.message} retry={refresh} />;

  const ledger = result.value;
  const names = new Map(ledger.members.map((member) => [member.id, member.name]));
  if (adding) return <ExpenseForm ledger={ledger} userId={user?.id} path={path} mutation={saveExpense}
    onCancel={() => { saveExpense.clearError(); setAdding(false); }}
    onSaved={() => { setAdding(false); setShowBudgets(false); refresh(); }} />;

  return (
    <Screen>
      <PageHeading title={ledger.trip.name} />
      <LedgerCard tone="soft">
        <Text style={typography.caption}>Total trip spending</Text>
        <Text style={typography.amount}>{formatInr(ledger.totalPaise)}</Text>
        <Button label="Log expense" onPress={() => setAdding(true)} />
      </LedgerCard>
      <ActionPair first={<Button label="View balances" onPress={() => router.navigate({ pathname: '/balances', params: { id: tripId } })} secondary />}
        second={<Button label="Refresh expenses" onPress={refresh} variant="quiet" />} />
      <ActionPair
        first={<Button label="Expense history" selected={!showBudgets} variant={showBudgets ? 'quiet' : 'secondary'} onPress={() => setShowBudgets(false)} />}
        second={<Button label="Member budgets" selected={showBudgets} variant={showBudgets ? 'secondary' : 'quiet'} onPress={() => setShowBudgets(true)} />}
      />
      {showBudgets && <SectionHeading title="Spending by member" />}
      {showBudgets && ledger.members.map((member) => {
        const remaining = ledger.trip.budgetPaise - member.spentPaise;
        return (
          <LedgerCard key={member.id}>
            <Text style={typography.section}>{member.name}</Text>
            <LedgerLine label="Share of expenses" value={formatInr(member.spentPaise)} />
            <LedgerLine label="Budget per person" value={formatInr(ledger.trip.budgetPaise)} />
            <LedgerLine label={remaining < 0 ? 'Over budget' : 'Remaining'} value={formatInr(Math.abs(remaining))} />
          </LedgerCard>
        );
      })}
      {!showBudgets && ledger.expenses.length === 0 && (
        <StatusPanel title="No expenses yet" message="Log a shared cost to see who paid and how it was split." />
      )}
      {!showBudgets && ledger.expenses.map((expense) => (
        <LedgerCard key={expense.id}>
          <Text style={typography.section}>{expense.description}</Text>
          <LedgerLine label={formatTripDate(expense.date)} value={formatInr(expense.amountPaise)} />
          <LedgerLine label="Paid by" value={names.get(expense.payerId) ?? 'Trip member'} />
          <Text style={typography.label}>Split between</Text>
          {expense.shares.map((share) => (
            <LedgerLine key={share.memberId} label={names.get(share.memberId) ?? 'Trip member'} value={formatInr(share.amountPaise)} />
          ))}
        </LedgerCard>
      ))}
    </Screen>
  );
}

type ExpenseFormProps = {
  ledger: Ledger; userId?: string; path: string; mutation: ReturnType<typeof useLedgerSave>;
  onCancel: () => void; onSaved: () => void;
};

function ExpenseForm({ ledger, userId, path, mutation, onCancel, onSaved }: ExpenseFormProps) {
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(() => tripLocalClock(new Date(), ledger.trip.timeZone).date);
  const [payer, setPayer] = useState(userId ?? '');
  const [participants, setParticipants] = useState(() => ledger.members.map(({ id }) => id));
  const [submitted, setSubmitted] = useState(false);
  const { amountPaise } = parseInr(amount);
  const dateValid = isCalendarDate(date);
  const payerName = ledger.members.find((member) => member.id === payer)?.name;
  const splitNames = ledger.members.filter(({ id }) => participants.includes(id)).map(({ name }) => name);

  function toggleParticipant(id: string) {
    setParticipants((current) => current.includes(id) ? current.filter((member) => member !== id) : [...current, id]);
  }

  async function submit() {
    setSubmitted(true);
    if (!description.trim() || !amountPaise || !dateValid || !participants.length || !payer) return;
    Keyboard.dismiss();
    if (await mutation.save(path, {
      description: description.trim(), amountPaise, date, payerId: payer, participantIds: [...participants].sort(),
    })) onSaved();
  }

  return (
    <FormScreen>
      <PageHeading title="Log expense" detail={ledger.trip.name} />
      <LedgerCard>
        <TextField label="Amount (INR)" value={amount} onChangeText={setAmount} inputMode="decimal" placeholder="e.g. 900.50"
          style={typography.amount} editable={!mutation.pending}
          error={submitted && !amountPaise ? 'Enter a positive amount with up to two decimal places.' : undefined} />
        <TextField label="Description" value={description} onChangeText={setDescription} maxLength={160} placeholder="e.g. Dinner after the hike"
          editable={!mutation.pending} error={submitted && !description.trim() ? 'Enter a description.' : undefined} />
        <DateField label="Expense date" value={date} onChange={setDate} disabled={mutation.pending}
          error={submitted && !dateValid ? 'Enter a valid date.' : undefined} />
      </LedgerCard>
      <MemberChoices label="Paid by" members={ledger.members} selected={[payer]} onChoose={setPayer} disabled={mutation.pending} />
      {submitted && !payer && <ErrorMessage message="Select who paid." />}
      <MemberChoices label="Split equally among" detail={`${participants.length} selected`} members={ledger.members} selected={participants}
        onChoose={toggleParticipant} disabled={mutation.pending} multiple />
      {submitted && participants.length === 0 && <ErrorMessage message="Select at least one member to share the expense." />}
      <LedgerCard tone="soft">
        <SectionHeading title="Review expense" />
        <LedgerLine label="Amount" value={amountPaise ? formatInr(amountPaise) : 'Enter amount'} />
        <LedgerLine label="Paid by" value={payerName ?? 'Select payer'} />
        <View>
          <Text style={typography.caption}>Split equally among</Text>
          <Text style={typography.body}>{splitNames.length ? splitNames.join(', ') : 'Select members'}</Text>
        </View>
      </LedgerCard>
      {mutation.error && <ErrorMessage message={mutation.error} />}
      <Button label={mutation.pending ? 'Saving…' : 'Save expense'} onPress={() => void submit()} disabled={mutation.pending} />
      <Button label="Cancel" onPress={onCancel} disabled={mutation.pending} variant="quiet" />
    </FormScreen>
  );
}
