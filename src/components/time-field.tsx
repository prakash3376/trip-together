import { type FieldLabelProps, TextField } from './form-field';

export type TimeFieldProps = FieldLabelProps & { value: string; onChange: (value: string) => void; disabled?: boolean };

export function TimeField({ label, error, value, onChange, disabled }: TimeFieldProps) {
  return <TextField label={label} error={error} placeholder="HH:MM" value={value} onChangeText={onChange}
    editable={!disabled} autoCorrect={false} maxLength={5} />;
}
