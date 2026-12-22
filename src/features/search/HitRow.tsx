import { Link } from 'react-router';
import { StatusBadge } from '../../components/StatusBadge';
import { hitPath, isExact, type Hit } from './logic';

export function HitRow({
  hit,
  id,
  active,
  onPick,
}: {
  hit: Hit;
  id?: string;
  active?: boolean;
  onPick?: () => void;
}) {
  return (
    <Link
      id={id}
      role={id ? 'option' : undefined}
      aria-selected={id ? !!active : undefined}
      to={hitPath(hit)}
      onClick={onPick}
      tabIndex={id ? -1 : undefined}
      className={`flex min-h-11 items-center justify-between gap-2 px-3 py-2 text-sm ${active ? 'bg-brand-soft' : 'hover:bg-brand-soft'}`}
    >
      <span className="min-w-0">
        <span className="block truncate font-semibold">{hit.label}</span>
        {hit.sublabel && (
          <span className="block truncate text-xs text-muted">
            {hit.sublabel}
          </span>
        )}
      </span>
      <span className="flex shrink-0 gap-1">
        {isExact(hit) && <StatusBadge tone="ok">تطابق تام</StatusBadge>}
        {hit.is_archived && <StatusBadge tone="warn">مؤرشف</StatusBadge>}
      </span>
    </Link>
  );
}
