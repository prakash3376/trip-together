import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Keyboard, Pressable, StyleSheet, Text } from 'react-native';

import { formatTripDate } from '@/trips/trip';

import type { DateFieldProps } from './date-field';
import { Field, fieldBox } from './form-field';
import { colors } from './ui';

export function DateField({ label, error, value, onChange, disabled = false, minDate, maxDate }: DateFieldProps) {
  const display = value ? formatTripDate(value) : 'Select date';

  function openCalendar() {
    Keyboard.dismiss();
    DateTimePickerAndroid.open({
      mode: 'date',
      value: value ? new Date(`${value}T12:00:00`) : new Date(),
      minimumDate: minDate ? new Date(`${minDate}T00:00:00`) : undefined,
      maximumDate: maxDate ? new Date(`${maxDate}T23:59:59`) : undefined,
      onValueChange: (_, date) => {
        const year = String(date.getFullYear()).padStart(4, '0');
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        onChange(`${year}-${month}-${day}`);
      },
    });
  }

  return (
    <Field label={label} error={error}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${display}`}
        accessibilityHint="Opens the calendar"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={openCalendar}
        style={({ pressed }) => [fieldBox.base, styles.control, error && fieldBox.invalid, pressed && styles.pressed]}>
        <Text style={[styles.value, !value && styles.placeholder]}>{display}</Text>
        <Text accessible={false} style={styles.indicator}>▾</Text>
      </Pressable>
    </Field>
  );
}

const styles = StyleSheet.create({
  control: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  pressed: { backgroundColor: colors.lightGreen },
  value: { color: colors.ink, fontSize: 16, flex: 1 },
  placeholder: { color: colors.placeholder },
  indicator: { color: colors.green, fontSize: 16 },
});
