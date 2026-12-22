import { supabase } from '../../lib/supabase';
import { unwrap } from '../../lib/rpc';
import { useQuery } from '../../lib/useQuery';

type Opt = { value: string; label: string };

/** Active users and contractors for assignment selects. */
export function useLookups() {
  const res = useQuery(async () => {
    const [p, c] = await Promise.all([
      unwrap<{ id: string; display_name_ar: string; is_active: boolean }[]>(
        supabase.from('profiles').select('id,display_name_ar,is_active'),
      ),
      unwrap<{ id: string; name: string; is_active: boolean }[]>(
        supabase.from('contractors').select('id,name,is_active'),
      ),
    ]);
    return {
      users: p
        .filter((x) => x.is_active)
        .map((x): Opt => ({ value: x.id, label: x.display_name_ar })),
      contractors: c
        .filter((x) => x.is_active)
        .map((x): Opt => ({ value: x.id, label: x.name })),
    };
  }, []);
  return {
    users: res.data?.users ?? [],
    contractors: res.data?.contractors ?? [],
  };
}
