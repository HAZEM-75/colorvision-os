/** Button. Props: variant 'primary'|'secondary'|'danger'|'ghost', plus any <button> props. Min height 44px on phones (global CSS). */
import type { ButtonHTMLAttributes } from 'react';

const V = {
  primary: 'bg-brand text-on-brand hover:bg-brand-hover border-transparent',
  secondary: 'bg-surface text-ink border-line hover:bg-bg',
  danger: 'bg-danger text-white border-transparent hover:opacity-90',
  ghost: 'bg-transparent text-brand border-transparent hover:bg-brand-soft',
};

export function Button({
  variant = 'primary',
  className = '',
  type = 'button',
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof V }) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-ctl border px-4 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${V[variant]} ${className}`}
      {...p}
    />
  );
}
