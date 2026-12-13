import type { PropsWithChildren } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, Panel, Screen, SectionHeading, StatusPanel, typography } from './ui';

export function LedgerStatus({ message, retry, loading = 'Loading trip expenses…' }: { message?: string; retry?: () => void; loading?: string }) {
  return (
    <Screen>
      <StatusPanel title={message ? 'Couldn’t load this screen' : loading} message={message} loading={!message}
        action={retry ? 'Try again' : undefined} onAction={retry} />
    </Screen>
  );
}

export function LedgerCard({ children, tone }: PropsWithChildren<{ tone?: 'surface' | 'soft' | 'accent' }>) {
  return <Panel tone={tone}>{children}</Panel>;
}

export function LedgerLine({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.line}>
      <Text style={styles.lineLabel}>{label}</Text>
      <Text style={styles.lineValue}>{value}</Text>
    </View>
  );
}

type MemberChoicesProps = {
  label: string;
  members: { id: string; name: string }[];
  selected: string[];
  onChoose: (id: string) => void;
  disabled: boolean;
  multiple?: boolean;
  detail?: string;
};

export function MemberChoices({ label, members, selected, onChoose, disabled, multiple = false, detail }: MemberChoicesProps) {
  return (
    <View style={styles.choices}>
      <SectionHeading title={label} />
      {detail ? <Text style={typography.body}>{detail}</Text> : null}
      {members.map((member) => {
        const checked = selected.includes(member.id);
        return (
          <Pressable key={member.id} accessibilityRole={multiple ? 'checkbox' : 'radio'} accessibilityLabel={member.name}
            accessibilityState={{ checked, disabled }} disabled={disabled} onPress={() => onChoose(member.id)}
            style={({ pressed }) => [styles.choice, checked && styles.checked, pressed && styles.pressed]}>
            <Text accessible={false} style={styles.indicator}>{checked ? '✓' : multiple ? '□' : '○'}</Text>
            <Text style={[typography.label, styles.choiceLabel]}>{member.name}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 14, rowGap: 2, alignItems: 'baseline' },
  lineLabel: { ...typography.body, flexShrink: 1 },
  lineValue: { ...typography.label, flexShrink: 1, fontVariant: ['tabular-nums'] },
  choices: { gap: 8 },
  choice: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderWidth: 1,
    borderRadius: 12, backgroundColor: colors.surface, borderColor: colors.border },
  checked: { backgroundColor: colors.lightGreen, borderColor: colors.green },
  pressed: { opacity: 0.78 },
  indicator: { color: colors.green, fontSize: 17, width: 18 },
  choiceLabel: { flex: 1 },
});
