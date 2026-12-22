/** Toast. Wrap the app in <ToastProvider>; call `const toast = useToast(); toast('تم الحفظ'); toast(msg, 'error')`. */
import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from 'react';

type Kind = 'ok' | 'error';
type Item = { id: number; text: string; kind: Kind };
const Ctx = createContext<(text: string, kind?: Kind) => void>(() => undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Item[]>([]);
  const push = useCallback((text: string, kind: Kind = 'ok') => {
    const id = Date.now() + Math.random();
    setItems((l) => [...l, { id, text, kind }]);
    setTimeout(() => setItems((l) => l.filter((i) => i.id !== id)), 5000);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div
        aria-live="polite"
        className="no-print fixed inset-x-3 bottom-20 z-[60] flex flex-col items-center gap-2 md:bottom-4"
      >
        {items.map((i) => (
          <div
            key={i.id}
            role={i.kind === 'error' ? 'alert' : 'status'}
            className={`max-w-md rounded-ctl border px-4 py-3 text-sm font-semibold shadow-lg ${
              i.kind === 'error'
                ? 'border-danger/30 bg-danger-soft text-danger'
                : 'border-ok/30 bg-ok-soft text-ok'
            }`}
          >
            {i.text}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
