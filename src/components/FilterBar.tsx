/** FilterBar({children, onReset?}): a wrapping row of filter fields (use TextInput/Select/DateField inside). */
import type { ReactNode } from 'react';
import { Button } from './Button';

export function FilterBar({
  children,
  onReset,
}: {
  children: ReactNode;
  onReset?: () => void;
}) {
  return (
    <div className="mb-4 grid grid-cols-1 gap-x-3 rounded-card border border-line bg-surface p-3 sm:grid-cols-2 lg:grid-cols-4">
      {children}
      {onReset && (
        <div className="mb-3 flex items-end">
          <Button variant="secondary" onClick={onReset}>
            مسح الفلاتر
          </Button>
        </div>
      )}
    </div>
  );
}
