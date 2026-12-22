/**
 * Auth state. The database is the authority; this only mirrors get_my_session() for the UI.
 * status: loading | signed_out | ready. `me.must_change_password` / `me.is_active` drive the guard.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { supabase } from './supabase';
import { rpc } from './rpc';
import { usernameToEmail } from './username-email';

export type Me = {
  id: string;
  username: string;
  display_name_ar: string;
  is_active: boolean;
  must_change_password: boolean;
  capabilities: string[];
};
type Status = 'loading' | 'signed_out' | 'ready';

type AuthValue = {
  status: Status;
  me: Me | null;
  can: (capability: string) => boolean;
  signIn: (username: string, password: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
};

const Ctx = createContext<AuthValue | null>(null);

/** Forget everything local: auth tokens, session storage and any Cache Storage entries. */
async function clearLocalState() {
  try {
    for (const k of Object.keys(localStorage))
      if (k.startsWith('sb-')) localStorage.removeItem(k);
    sessionStorage.clear();
    if ('caches' in window)
      for (const k of await caches.keys()) await caches.delete(k);
  } catch {
    /* storage blocked: nothing to clear */
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [me, setMe] = useState<Me | null>(null);

  const refresh = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      setMe(null);
      setStatus('signed_out');
      return;
    }
    try {
      const m = await rpc<Me>('get_my_session');
      setMe(m);
      setStatus('ready');
    } catch {
      // Token rejected (user banned or removed): treat as signed out.
      setMe(null);
      setStatus('signed_out');
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load of the session
    void refresh();
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setMe(null);
        setStatus('signed_out');
      }
    });
    // A user deactivated mid-session is noticed when they come back to the tab.
    const onFocus = () =>
      document.visibilityState === 'visible' && void refresh();
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      sub.subscription.unsubscribe();
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [refresh]);

  const signIn = useCallback(
    async (username: string, password: string) => {
      const { error } = await supabase.auth.signInWithPassword({
        email: usernameToEmail(username),
        password,
      });
      if (error) return false;
      await rpc('record_login').catch(() => undefined);
      await refresh();
      return true;
    },
    [refresh],
  );

  const signOut = useCallback(async () => {
    await supabase.auth.signOut().catch(() => undefined);
    await clearLocalState();
    setMe(null);
    setStatus('signed_out');
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      status,
      me,
      can: (c) =>
        Boolean(
          me?.is_active &&
          !me.must_change_password &&
          me.capabilities.includes(c),
        ),
      signIn,
      signOut,
      refresh,
    }),
    [status, me, signIn, signOut, refresh],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
}
