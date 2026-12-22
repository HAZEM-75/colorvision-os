/** StatusBadge({tone: 'ok'|'warn'|'danger'|'info'|'neutral', children}). Labels are Arabic and passed by the caller; codes stay English. */
import type { ReactNode } from 'react';

const T = {
  ok: 'bg-ok-soft text-ok',
  warn: 'bg-warn-soft text-warn',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
  neutral: 'bg-brand-soft text-brand',
};

export function StatusBadge({
  tone = 'neutral',
  children,
}: {
  tone?: keyof typeof T;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-block w-fit shrink-0 self-start justify-self-start whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold ${T[tone]}`}
    >
      {children}
    </span>
  );
}
