import { Button } from '../components/Button';
import { useAuth } from '../lib/auth';

export function DisabledScreen() {
  const { signOut } = useAuth();
  return (
    <main className="mx-auto mt-24 max-w-md rounded-card border border-line bg-surface p-6 text-center">
      <h1 className="mb-2 text-xl font-bold">الحساب موقوف</h1>
      <p className="mb-4 text-sm text-muted">
        حسابك اتوقف. كلم مسؤول النظام لو محتاج ترجع تشتغل.
      </p>
      <Button variant="secondary" onClick={() => void signOut()}>
        تسجيل الخروج
      </Button>
    </main>
  );
}
