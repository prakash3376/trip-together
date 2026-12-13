import { type ComponentPropsWithRef, type PropsWithChildren, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { colors, typography } from './ui';

export type FieldLabelProps = { label: string; error?: string };

export function Field({ label, error, children }: PropsWithChildren<FieldLabelProps>) {
  return (
    <View style={styles.field}>
      <Text style={typography.label}>{label}</Text>
      {children}
      {error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    </View>
  );
}

export function TextField({ label, error, ...inputProps }: FieldLabelProps & ComponentPropsWithRef<typeof TextInput>) {
  const [focused, setFocused] = useState(false);
  return (
    <Field label={label} error={error}>
      <TextInput
        {...inputProps}
        accessibilityLabel={label}
        placeholderTextColor={colors.placeholder}
        selectionColor={colors.green}
        underlineColorAndroid="transparent"
        onFocus={(event) => { setFocused(true); inputProps.onFocus?.(event); }}
        onBlur={(event) => { setFocused(false); inputProps.onBlur?.(event); }}
        style={[styles.inputText, fieldBox.base, inputProps.multiline && styles.multiline,
          focused && styles.focused, error && fieldBox.invalid, inputProps.style]}
      />
    </Field>
  );
}

export const fieldBox = StyleSheet.create({
  base: {
    backgroundColor: colors.surface,
    borderColor: colors.inputBorder,
    borderWidth: 1,
    borderRadius: 12,
    minHeight: 52,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  invalid: { borderColor: colors.error },
});

const styles = StyleSheet.create({
  field: { gap: 6 },
  inputText: { fontSize: 16, color: colors.ink },
  focused: { borderColor: colors.green, backgroundColor: '#FAFEFA' },
  multiline: { minHeight: 94, textAlignVertical: 'top' },
  error: { color: colors.error, fontSize: 14, lineHeight: 20 },
});
