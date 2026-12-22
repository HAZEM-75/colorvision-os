import { useState, type FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../../lib/auth';
import { Button } from '../../components/Button';
import { TextInput } from '../../components/Field';

export function LoginPage() {
  const { status, me, signIn } = useAuth();
  const loc = useLocation();
  const notice = (loc.state as { notice?: string } | null)?.notice;
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (status === 'ready' && me)
    return (
      <Navigate
        to={me.must_change_password ? '/change-password' : '/'}
        replace
      />
    );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const ok = await signIn(username.trim(), password).catch(() => false);
    // One message for every failure: it never reveals whether the username exists.
    if (!ok) setError('اسم المستخدم أو كلمة المرور غير صحيحة');
    setBusy(false);
  };

  return (
    <main className="mx-auto mt-12 w-full max-w-sm px-3 md:mt-24">
      {/* PLACEHOLDER: company logo goes here (not decided yet). */}
      <h1 className="mb-1 text-center text-2xl font-bold">Colorvision OS</h1>
      <p className="mb-6 text-center text-sm text-muted">تسجيل الدخول</p>
      <form
        onSubmit={submit}
        className="rounded-card border border-line bg-surface p-5"
      >
        {notice && (
          <p
            role="status"
            className="mb-3 rounded-ctl bg-ok-soft p-2 text-sm font-semibold text-ok"
          >
            {notice}
          </p>
        )}
        {error && (
          <p
            role="alert"
            className="mb-3 rounded-ctl bg-danger-soft p-2 text-sm font-semibold text-danger"
          >
            {error}
          </p>
        )}
        <TextInput
          label="اسم المستخدم"
          value={username}
          onChange={setUsername}
          required
          ltr
          autoComplete="username"
          autoCapitalize="none"
        />
        <TextInput
          label="كلمة المرور"
          type="password"
          value={password}
          onChange={setPassword}
          required
          ltr
          autoComplete="current-password"
        />
        <Button
          type="submit"
          className="w-full"
          disabled={busy || !username.trim() || !password}
        >
          {busy ? 'جاري الدخول...' : 'دخول'}
        </Button>
      </form>
    </main>
  );
}
