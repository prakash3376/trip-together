import { type FieldLabelProps, TextField } from './form-field';

export type DateFieldProps = FieldLabelProps & {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  minDate?: string;
  maxDate?: string;
};

export function DateField({ value, onChange, disabled, label, error }: DateFieldProps) {
  return (
    <TextField
      label={label}
      error={error}
      value={value}
      onChangeText={onChange}
      placeholder="YYYY-MM-DD"
      autoCorrect={false}
      editable={!disabled}
      maxLength={10}
    />
  );
}
