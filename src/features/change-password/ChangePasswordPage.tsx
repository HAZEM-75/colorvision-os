import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { useAuth } from '../../lib/auth';
import { callFunction } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { Button } from '../../components/Button';
import { LoadingState } from '../../components/States';
import { TextInput } from '../../components/Field';

const MIN = 10;

export function ChangePasswordPage() {
  const { status, me, signOut } = useAuth();
  const nav = useNavigate();
  const [cur, setCur] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (status === 'loading') return <LoadingState />;
  if (status === 'signed_out' || !me) return <Navigate to="/login" replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!me.must_change_password && !cur)
      return setError('اكتب كلمة المرور الحالية');
    if (pw.length < MIN)
      return setError(`كلمة المرور لازم تكون ${MIN} خانات على الأقل`);
    if (pw !== pw2) return setError('كلمتا المرور مش متطابقتين');
    setBusy(true);
    setError('');
    try {
      await callFunction('change-password', {
        new_password: pw,
        ...(me.must_change_password ? {} : { current_password: cur }),
      });
      await signOut();
      nav('/login', {
        replace: true,
        state: { notice: 'تم تغيير كلمة المرور. سجّل الدخول بالكلمة الجديدة.' },
      });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto mt-12 w-full max-w-sm px-3 md:mt-24">
      <h1 className="mb-1 text-center text-xl font-bold">تغيير كلمة المرور</h1>
      {me.must_change_password && (
        <p className="mb-4 text-center text-sm text-muted">
          لازم تغيّر كلمة المرور المؤقتة قبل ما تكمل.
        </p>
      )}
      <form
        onSubmit={submit}
        className="rounded-card border border-line bg-surface p-5"
      >
        {error && (
          <p
            role="alert"
            className="mb-3 rounded-ctl bg-danger-soft p-2 text-sm font-semibold text-danger"
          >
            {error}
          </p>
        )}
        {!me.must_change_password && (
          <TextInput
            label="كلمة المرور الحالية"
            type="password"
            value={cur}
            onChange={setCur}
            required
            ltr
            autoComplete="current-password"
          />
        )}
        <TextInput
          label="كلمة المرور الجديدة"
          type="password"
          value={pw}
          onChange={setPw}
          required
          ltr
          autoComplete="new-password"
          hint={`${MIN} خانات على الأقل`}
        />
        <TextInput
          label="أعد كتابة كلمة المرور"
          type="password"
          value={pw2}
          onChange={setPw2}
          required
          ltr
          autoComplete="new-password"
        />
        <div className="flex gap-2">
          <Button type="submit" className="flex-1" disabled={busy}>
            {busy ? 'جاري الحفظ...' : 'حفظ'}
          </Button>
          <Button variant="secondary" onClick={() => void signOut()}>
            خروج
          </Button>
        </div>
      </form>
    </main>
  );
}
