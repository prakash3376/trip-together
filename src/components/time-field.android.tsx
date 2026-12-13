import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Keyboard, Pressable, StyleSheet, Text } from 'react-native';

import { Field, fieldBox } from './form-field';
import type { TimeFieldProps } from './time-field';
import { colors } from './ui';

export function TimeField({ label, error, value, onChange, disabled }: TimeFieldProps) {
  function openClock() {
    Keyboard.dismiss();
    const pickerTime = new Date(2000, 0, 1, 9, 0);
    if (value) {
      const [hour, minute] = value.split(':').map(Number);
      pickerTime.setHours(hour, minute);
    }
    DateTimePickerAndroid.open({
      mode: 'time', value: pickerTime, is24Hour: true,
      onValueChange: (_, time) => onChange(
        `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}`,
      ),
    });
  }

  return (
    <Field label={label} error={error}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}, ${value || 'Select time'}`}
        accessibilityState={{ disabled }} disabled={disabled} onPress={openClock}
        style={({ pressed }) => [fieldBox.base, error && fieldBox.invalid, pressed && styles.pressed]}>
        <Text style={[styles.value, !value && styles.placeholder]}>{value || 'Select time'}</Text>
      </Pressable>
    </Field>
  );
}

const styles = StyleSheet.create({
  pressed: { backgroundColor: colors.lightGreen },
  value: { color: colors.ink, fontSize: 16 },
  placeholder: { color: colors.placeholder },
});
