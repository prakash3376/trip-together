import type { PropsWithChildren, ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export const colors = {
  background: '#F5F5EF',
  surface: '#FFFFFF',
  ink: '#122F2B',
  muted: '#425E56',
  placeholder: '#53675F',
  border: '#D0DBD1',
  inputBorder: '#84988E',
  green: '#124B40',
  lightGreen: '#DFEDE1',
  lime: '#E4F3BB',
  sand: '#F8E8CE',
  error: '#962C24',
  errorSurface: '#F9EAE5',
};

type ScreenProps = PropsWithChildren<{ refreshing?: boolean; onRefresh?: () => void }>;

export function Screen({ children, refreshing = false, onRefresh }: ScreenProps) {
  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.green]} tintColor={colors.green} /> : undefined}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag">
        <View style={styles.column}>{children}</View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function FormScreen({ children, refreshing, onRefresh }: ScreenProps) {
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
      <Screen refreshing={refreshing} onRefresh={onRefresh}>{children}</Screen>
    </KeyboardAvoidingView>
  );
}

export function ErrorMessage({ message }: { message: string }) {
  return <Text accessibilityLiveRegion="polite" style={styles.error}>{message}</Text>;
}

type ButtonProps = {
  label: string; onPress: () => void; secondary?: boolean; disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'quiet' | 'light'; accessibilityLabel?: string; selected?: boolean;
};

export function Button({ label, onPress, secondary, variant = secondary ? 'secondary' : 'primary', disabled = false,
  accessibilityLabel, selected }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, styles[variant], (pressed || disabled) && styles.pressed]}>
      <Text style={[styles.buttonLabel, variant !== 'primary' && styles.secondaryLabel]}>{label}</Text>
    </Pressable>
  );
}

export function PageHeading({ title, detail }: { title: string; detail?: string }) {
  return (
    <View style={styles.heading}>
      <Text accessibilityRole="header" style={typography.title}>{title}</Text>
      {detail ? <Text style={typography.body}>{detail}</Text> : null}
    </View>
  );
}

export function Panel({ children, tone = 'surface' }: PropsWithChildren<{ tone?: 'surface' | 'soft' | 'accent' }>) {
  return <View style={[styles.panel, tone === 'soft' && styles.softPanel, tone === 'accent' && styles.accentPanel]}>{children}</View>;
}

export function SectionHeading({ title }: { title: string }) {
  return <Text accessibilityRole="header" style={typography.section}>{title}</Text>;
}

export function StatusPanel({ title, message, loading = false, action, onAction }: {
  title: string; message?: string; loading?: boolean; action?: string; onAction?: () => void;
}) {
  return (
    <Panel tone="soft">
      <View style={styles.statusTitle}>
        {loading && <ActivityIndicator accessible={false} color={colors.green} />}
        <Text accessibilityLiveRegion="polite" style={[typography.label, styles.statusText]}>{title}</Text>
      </View>
      {message ? <Text style={typography.body}>{message}</Text> : null}
      {action && onAction ? <Button label={action} onPress={onAction} secondary /> : null}
    </Panel>
  );
}

export function ActionPair({ first, second }: { first: ReactNode; second: ReactNode }) {
  const { width, fontScale } = useWindowDimensions();
  const stack = width < 350 || fontScale > 1.25;
  return (
    <View style={[styles.actions, stack && styles.stackedActions]}>
      <View style={!stack && styles.action}>{first}</View>
      <View style={!stack && styles.action}>{second}</View>
    </View>
  );
}

export const typography = StyleSheet.create({
  title: { color: colors.ink, fontSize: 32, lineHeight: 38, fontWeight: '800', letterSpacing: -0.65 },
  section: { color: colors.ink, fontSize: 21, lineHeight: 27, fontWeight: '800' },
  body: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  label: { color: colors.ink, fontSize: 15, lineHeight: 21, fontWeight: '700' },
  caption: { color: colors.muted, fontSize: 13, lineHeight: 19, fontWeight: '600' },
  amount: { color: colors.ink, fontSize: 25, lineHeight: 32, fontWeight: '800', fontVariant: ['tabular-nums'] },
});

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 32 },
  column: { width: '100%', maxWidth: 560, alignSelf: 'center', gap: 16 },
  button: {
    minHeight: 48,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: { backgroundColor: colors.green },
  secondary: { backgroundColor: colors.lightGreen },
  quiet: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  light: { backgroundColor: colors.lime },
  pressed: { opacity: 0.72 },
  error: { color: colors.error, backgroundColor: colors.errorSurface, padding: 12, borderRadius: 10, fontSize: 14, lineHeight: 20 },
  buttonLabel: { color: colors.surface, fontSize: 15, lineHeight: 20, fontWeight: '700', textAlign: 'center' },
  secondaryLabel: { color: colors.ink },
  heading: { gap: 5 },
  panel: { padding: 15, gap: 9, borderRadius: 17, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  softPanel: { backgroundColor: colors.lightGreen },
  accentPanel: { backgroundColor: colors.sand },
  statusTitle: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  statusText: { flexShrink: 1 },
  actions: { flexDirection: 'row', gap: 9 },
  stackedActions: { flexDirection: 'column' },
  action: { flex: 1, minWidth: 0 },
});
