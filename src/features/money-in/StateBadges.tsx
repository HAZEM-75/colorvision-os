import { supabase } from '../../lib/supabase';
import { unwrap } from '../../lib/rpc';
import { useAuth } from '../../lib/auth';
import { useQuery } from '../../lib/useQuery';
import { StatusBadge } from '../../components/StatusBadge';
import type { Tone } from '../projects/labels';

export const PRODUCTION: Record<string, [string, Tone]> = {
  not_started: ['الإنتاج: لسه ما بدأش', 'neutral'],
  in_progress: ['الإنتاج: شغال', 'info'],
  in_review: ['الإنتاج: في المراجعة', 'info'],
  ready_for_delivery: ['الإنتاج: جاهز للتسليم', 'ok'],
  partially_delivered: ['الإنتاج: اتسلّم جزء', 'warn'],
  delivered: ['الإنتاج: اتسلّم', 'ok'],
};
const FINANCE: Record<string, [string, Tone]> = {
  unpaid: ['المالية: لسه ما اتدفعش', 'danger'],
  partially_paid: ['المالية: مدفوع جزء', 'warn'],
  paid: ['المالية: مدفوع بالكامل', 'ok'],
  settled: ['المالية: متسوّى', 'ok'],
};

/** Derived tracks of a project. A finance view with no row means no finance.view: say so, never "unpaid". */
export function StateBadges({ projectId }: { projectId: string }) {
  const { can } = useAuth();
  const res = useQuery(async () => {
    const [p, f] = await Promise.all([
      unwrap<{ production_state: string | null }[]>(
        supabase
          .from('project_production_state')
          .select('production_state')
          .eq('project_id', projectId),
      ),
      unwrap<{ finance_state: string | null }[]>(
        supabase
          .from('project_finance_state')
          .select('finance_state')
          .eq('project_id', projectId),
      ),
    ]);
    return { p: p[0]?.production_state, f: f[0]?.finance_state };
  }, [projectId]);
  const prod = res.data?.p ? PRODUCTION[res.data.p] : undefined;
  const fin = res.data?.f ? FINANCE[res.data.f] : undefined;
  return (
    <>
      {prod && <StatusBadge tone={prod[1]}>{prod[0]}</StatusBadge>}
      {can('finance.view') && fin ? (
        <StatusBadge tone={fin[1]}>{fin[0]}</StatusBadge>
      ) : (
        !res.loading && (
          <StatusBadge tone="neutral">المالية: مفيش صلاحية</StatusBadge>
        )
      )}
    </>
  );
}
