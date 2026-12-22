import { supabase } from '../../lib/supabase';
import { unwrap } from '../../lib/rpc';
import { useQuery } from '../../lib/useQuery';

type Row = { id: string; label: string; active: boolean };

/** One load of every picker list. Inactive rows stay in `names` for old documents but not in the pickers. */
export function useLookups() {
  const q = useQuery(async () => {
    const [s, c, ca, ec, pr, em, pa, ag] = await Promise.all([
      unwrap(supabase.from('suppliers').select('id,name,is_active')),
      unwrap(supabase.from('contractors').select('id,name,is_active')),
      unwrap(supabase.from('cash_accounts').select('id,name,is_active')),
      unwrap(supabase.from('expense_categories').select('id,name,is_active')),
      unwrap(
        supabase.from('projects').select('id,project_number,title,lifecycle'),
      ),
      unwrap(supabase.from('profiles').select('id,display_name_ar,is_active')),
      unwrap(supabase.from('partners').select('id,name,is_active')),
      unwrap(supabase.from('contractor_agreement_balances').select('*')),
    ]);
    const named = (
      l: { id: string; name: string; is_active: boolean }[],
    ): Row[] =>
      l
        .map((x) => ({ id: x.id, label: x.name, active: x.is_active }))
        .sort((a, b) => a.label.localeCompare(b.label, 'ar'));
    const projects: Row[] = pr
      .map((p) => ({
        id: p.id,
        label: `${p.project_number} ${p.title}`,
        active: p.lifecycle === 'active',
      }))
      .sort((a, b) => b.label.localeCompare(a.label));
    const employees: Row[] = em.map((e) => ({
      id: e.id,
      label: e.display_name_ar,
      active: e.is_active,
    }));
    const agreements: Row[] = ag.map((a) => ({
      id: a.agreement_id,
      label: `${a.agreement_number} · ${a.contractor_name} · ${a.project_number}`,
      active: a.state === 'active',
    }));
    return {
      suppliers: named(s),
      contractors: named(c),
      cashAccounts: named(ca),
      categories: named(ec),
      projects,
      employees,
      partners: named(pa),
      agreements,
    };
  }, []);
  return q;
}
export type Lookups = NonNullable<ReturnType<typeof useLookups>['data']>;
export const activeOf = (l: Row[]) => l.filter((x) => x.active);
export const nameIn = (l: Row[], id: string | null | undefined) =>
  (id && l.find((x) => x.id === id)?.label) || '—';
