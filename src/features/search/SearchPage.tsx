import { useSearchParams } from 'react-router';
import { PageHeader } from '../../components/PageHeader';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import { HitRow } from './HitRow';
import { KIND_LABEL, groupHits } from './logic';
import { useSearch } from './useSearch';

export function SearchPage() {
  const [params] = useSearchParams();
  const text = params.get('q') ?? '';
  const { pending, hits, error, reload } = useSearch(text, 100, 0);
  return (
    <div>
      <PageHeader
        title="نتائج البحث"
        subtitle={text ? `«${text}»` : undefined}
      />
      {!text.trim() ? (
        <EmptyState
          title="اكتب كلمة للبحث"
          hint="اسم عميل أو رقم تليفون أو رقم عرض أو مشروع"
        />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : pending ? (
        <LoadingState label="جاري البحث..." />
      ) : hits.length === 0 ? (
        <EmptyState
          title="لا توجد نتائج"
          hint="جرّب كلمة أقصر أو رقم التليفون"
        />
      ) : (
        groupHits(hits).map((g) => (
          <section key={g.kind} className="mb-4">
            <h2 className="mb-1 text-sm font-bold text-muted">
              {KIND_LABEL[g.kind]} ({g.hits.length})
            </h2>
            <div className="divide-y divide-line rounded-card border border-line bg-surface">
              {g.hits.map((h) => (
                <HitRow key={h.kind + h.id} hit={h} />
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
