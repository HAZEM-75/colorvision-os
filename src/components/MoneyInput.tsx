/**
 * Money typed in pounds (Arabic or Latin digits), parsed as text into bigint piasters, never through floats.
 * MoneyInput({label, value: string, onChange(text, result: MoneyResult), required?, allowNegative?, hint?})
 * Keep the text in your state; read `parseMoney(text)` on submit. Shows the Arabic error after the user leaves the field.
 */
import { useState } from 'react';
import { TextInput } from './Field';
import {
  MONEY_ERROR_AR,
  parseMoney,
  toLatinDigits,
  type MoneyResult,
} from '../lib/money';

export function MoneyInput({
  label,
  value,
  onChange,
  required,
  allowNegative,
  hint,
}: {
  label: string;
  value: string;
  onChange: (text: string, result: MoneyResult) => void;
  required?: boolean;
  allowNegative?: boolean;
  hint?: string;
}) {
  const [touched, setTouched] = useState(false);
  const r = parseMoney(value, { allowNegative });
  const error =
    touched && !r.ok && (value.trim() !== '' || required)
      ? MONEY_ERROR_AR[r.reason]
      : undefined;
  return (
    <TextInput
      label={label}
      value={value}
      required={required}
      hint={hint ?? 'بالجنيه، مثال: 1250.50'}
      error={error}
      ltr
      inputMode="decimal"
      autoComplete="off"
      onChange={(t) => onChange(t, parseMoney(t, { allowNegative }))}
      onBlur={() => {
        setTouched(true);
        if (r.ok) onChange(toLatinDigits(value).trim(), r);
      }}
    />
  );
}
