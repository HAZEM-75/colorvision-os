/**
 * Form fields; every field has a visible label.
 * Field({label, error?, hint?, children(a11yProps)}) is the base. TextInput, TextArea, Select, DateField wrap it.
 * TextInput({label, value, onChange(string), type?, required?, ltr?, error?, hint?, ...input props})
 * Select({label, value, onChange(string), options:[{value,label}], placeholder?})
 * DateField({label, value 'YYYY-MM-DD', onChange(string)})
 */
import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

type A11y = {
  id: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
};
export const controlClass =
  'block w-full min-h-10 rounded-ctl border border-line bg-surface px-3 py-2 text-base text-ink placeholder:text-muted/70 disabled:bg-bg disabled:text-muted aria-[invalid=true]:border-danger';

export function Field({
  label,
  error,
  hint,
  required,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: (a: A11y) => ReactNode;
}) {
  const id = useId();
  const d = error || hint ? `${id}-d` : undefined;
  return (
    <div className="mb-3 block">
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">
        {label}
        {required && <span className="text-danger"> *</span>}
      </label>
      {children({
        id,
        'aria-describedby': d,
        'aria-invalid': error ? true : undefined,
      })}
      {(error || hint) && (
        <p
          id={d}
          className={`mt-1 text-xs ${error ? 'text-danger' : 'text-muted'}`}
          role={error ? 'alert' : undefined}
        >
          {error || hint}
        </p>
      )}
    </div>
  );
}

type TIProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'onChange' | 'value' | 'id'
> & {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  hint?: string;
  ltr?: boolean;
};

export function TextInput({
  label,
  value,
  onChange,
  error,
  hint,
  ltr,
  className = '',
  required,
  ...rest
}: TIProps) {
  return (
    <Field label={label} error={error} hint={hint} required={required}>
      {(a) => (
        <input
          {...a}
          {...rest}
          required={required}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`${controlClass} ${ltr ? 'ltr' : ''} ${className}`}
        />
      )}
    </Field>
  );
}

export function TextArea({
  label,
  value,
  onChange,
  error,
  hint,
  required,
  rows = 3,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  hint?: string;
  required?: boolean;
  rows?: number;
}) {
  return (
    <Field label={label} error={error} hint={hint} required={required}>
      {(a) => (
        <textarea
          {...a}
          rows={rows}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={controlClass}
        />
      )}
    </Field>
  );
}

export function Select({
  label,
  value,
  onChange,
  options,
  placeholder,
  error,
  required,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
  error?: string;
  required?: boolean;
}) {
  return (
    <Field label={label} error={error} required={required}>
      {(a) => (
        <select
          {...a}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={controlClass}
        >
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

export function DateField(p: Omit<TIProps, 'type' | 'ltr'>) {
  return <TextInput {...p} type="date" ltr />;
}
