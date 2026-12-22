/** EmptyState({title, hint?, action?}), LoadingState({label?}), ErrorState({message, onRetry?}). Arabic text only, no raw errors. */
import type { ReactNode } from 'react';
import { Button } from './Button';

export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-card border border-dashed border-line bg-surface p-8 text-center">
      <p className="font-semibold">{title}</p>
      {hint && <p className="mt-1 text-sm text-muted">{hint}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function LoadingState({
  label = 'جاري التحميل...',
}: {
  label?: string;
}) {
  return (
    <div role="status" className="p-8 text-center text-sm text-muted">
      {label}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-card border border-danger/30 bg-danger-soft p-6 text-center"
    >
      <p className="font-semibold text-danger">{message}</p>
      {onRetry && (
        <div className="mt-3 flex justify-center">
          <Button variant="secondary" onClick={onRetry}>
            إعادة المحاولة
          </Button>
        </div>
      )}
    </div>
  );
}
