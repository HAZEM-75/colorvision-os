import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { callFunction, unwrap } from '../../lib/rpc';
import { errorMessage } from '../../lib/errors';
import { capabilityLabel } from '../../lib/labels';
import { formatDate } from '../../lib/dates';
import { useQuery } from '../../lib/useQuery';
import { useToast } from '../../components/Toast';
import { PageHeader } from '../../components/PageHeader';
import { DataTable } from '../../components/DataTable';
import { StatusBadge } from '../../components/StatusBadge';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { TextInput } from '../../components/Field';

type Profile = {
  id: string;
  username: string;
  display_name_ar: string;
  phone: string | null;
  is_active: boolean;
  must_change_password: boolean;
  created_at: string;
};
type Cap = { user_id: string; capability: string };

export function UsersPage() {
  const toast = useToast();
  const users = useQuery(
    () =>
      unwrap<Profile[]>(
        supabase.from('profiles').select('*').order('created_at'),
      ),
    [],
  );
  const caps = useQuery(
    () => unwrap<Cap[]>(supabase.from('user_capabilities').select('*')),
    [],
  );
  const allCaps = useQuery(
    () =>
      unwrap<{ code: string }[]>(
        supabase.from('capabilities').select('code').order('code'),
      ),
    [],
  );
  const [editing, setEditing] = useState<Profile | 'new' | null>(null);
  const [secret, setSecret] = useState<{
    username: string;
    password: string;
  } | null>(null);

  const reloadAll = () => {
    users.reload();
    caps.reload();
  };
  const rows = users.data ?? [];

  return (
    <>
      <PageHeader
        title="المستخدمين"
        subtitle="الحسابات والصلاحيات. المستخدمين مبيتمسحوش، بيتوقفوا بس."
        actions={<Button onClick={() => setEditing('new')}>مستخدم جديد</Button>}
      />
      <DataTable
        columns={[
          { key: 'n', header: 'الاسم', render: (u) => u.display_name_ar },
          {
            key: 'u',
            header: 'اسم المستخدم',
            render: (u) => <span className="ltr">{u.username}</span>,
          },
          {
            key: 's',
            header: 'الحالة',
            render: (u) => (
              <span className="flex flex-wrap gap-1">
                <StatusBadge tone={u.is_active ? 'ok' : 'danger'}>
                  {u.is_active ? 'نشط' : 'موقوف'}
                </StatusBadge>
                {u.must_change_password && (
                  <StatusBadge tone="warn">كلمة مرور مؤقتة</StatusBadge>
                )}
              </span>
            ),
          },
          {
            key: 'c',
            header: 'الصلاحيات',
            render: (u) =>
              (caps.data ?? []).filter((c) => c.user_id === u.id).length,
          },
          {
            key: 'd',
            header: 'أُنشئ في',
            render: (u) => formatDate(u.created_at),
          },
          {
            key: 'a',
            header: '',
            render: (u) => (
              <Button variant="secondary" onClick={() => setEditing(u)}>
                تعديل
              </Button>
            ),
          },
        ]}
        rows={rows}
        rowKey={(u) => u.id}
        loading={users.loading}
        error={users.error}
        onRetry={users.reload}
        emptyTitle="مفيش مستخدمين"
        page={0}
        pageSize={1000}
        total={rows.length}
        onPageChange={() => undefined}
      />
      {editing && (
        <UserDialog
          key={editing === 'new' ? 'new' : editing.id}
          user={editing === 'new' ? null : editing}
          userCaps={
            editing === 'new'
              ? []
              : (caps.data ?? [])
                  .filter((c) => c.user_id === editing.id)
                  .map((c) => c.capability)
          }
          allCaps={(allCaps.data ?? []).map((c) => c.code)}
          onClose={() => setEditing(null)}
          onDone={(msg, pw) => {
            reloadAll();
            if (pw) setSecret(pw);
            else toast(msg);
            setEditing(null);
          }}
        />
      )}
      <Dialog
        open={secret !== null}
        onClose={() => setSecret(null)}
        title="كلمة المرور المؤقتة"
        footer={
          <Button onClick={() => setSecret(null)}>تم، نسخت كلمة المرور</Button>
        }
      >
        <p
          role="alert"
          className="mb-3 rounded-ctl bg-warn-soft p-3 text-sm font-semibold text-warn"
        >
          الكلمة دي بتظهر مرة واحدة بس ومش بتتسجل في أي مكان. انسخها وسلّمها
          للمستخدم دلوقتي.
        </p>
        <p className="mb-1 text-sm text-muted">
          المستخدم: <span className="ltr">{secret?.username}</span>
        </p>
        <div className="flex items-center gap-2">
          <code className="ltr flex-1 select-all break-all rounded-ctl bg-bg p-3 text-base font-bold">
            {secret?.password}
          </code>
          <Button
            variant="secondary"
            onClick={() =>
              navigator.clipboard.writeText(secret?.password ?? '').then(
                () => toast('تم النسخ'),
                () => toast('مقدرتش أنسخ، انسخها يدوي', 'error'),
              )
            }
          >
            نسخ
          </Button>
        </div>
        <p className="mt-3 text-xs text-muted">
          المستخدم هيطلب منه تغيير الكلمة في أول دخول.
        </p>
      </Dialog>
    </>
  );
}

function UserDialog({
  user,
  userCaps,
  allCaps,
  onClose,
  onDone,
}: {
  user: Profile | null;
  userCaps: string[];
  allCaps: string[];
  onClose: () => void;
  onDone: (msg: string, pw?: { username: string; password: string }) => void;
}) {
  const [username, setUsername] = useState(user?.username ?? '');
  const [name, setName] = useState(user?.display_name_ar ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [caps, setCaps] = useState<string[]>(userCaps);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr('');
    try {
      await fn();
    } catch (e) {
      setErr(errorMessage(e));
      setBusy(false);
    }
  };

  const save = () =>
    run(async () => {
      if (!name.trim()) throw { code: 'validation' };
      if (!user) {
        if (!username.trim()) throw { code: 'validation' };
        const r = await callFunction<{ temporary_password: string }>(
          'admin-users',
          {
            action: 'create',
            username: username.trim(),
            display_name_ar: name.trim(),
            phone: phone.trim() || undefined,
          },
        );
        onDone('تم إنشاء المستخدم', {
          username: username.trim(),
          password: r.temporary_password,
        });
        return;
      }
      await callFunction('admin-users', {
        action: 'update_profile',
        user_id: user.id,
        display_name_ar: name.trim(),
        phone: phone.trim() || undefined,
      });
      const changed =
        caps.length !== userCaps.length ||
        caps.some((c) => !userCaps.includes(c));
      if (changed)
        await callFunction('admin-users', {
          action: 'set_capabilities',
          user_id: user.id,
          capabilities: caps,
        });
      onDone('تم الحفظ');
    });

  const setActive = (active: boolean) =>
    run(async () => {
      await callFunction('admin-users', {
        action: 'set_active',
        user_id: user!.id,
        active,
      });
      onDone(active ? 'تم تفعيل المستخدم' : 'تم إيقاف المستخدم');
    });

  const issue = () =>
    run(async () => {
      if (
        !window.confirm(
          'هيتم إصدار كلمة مرور مؤقتة جديدة وتسجيل خروج المستخدم من كل أجهزته. تكمل؟',
        )
      ) {
        setBusy(false);
        return;
      }
      const r = await callFunction<{ temporary_password: string }>(
        'admin-users',
        {
          action: 'issue_temporary_password',
          user_id: user!.id,
        },
      );
      onDone('', { username: user!.username, password: r.temporary_password });
    });

  return (
    <Dialog
      open
      onClose={onClose}
      title={user ? `تعديل: ${user.display_name_ar}` : 'مستخدم جديد'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button disabled={busy} onClick={save}>
            {user ? 'حفظ' : 'إنشاء'}
          </Button>
        </>
      }
    >
      {err && (
        <p
          role="alert"
          className="mb-3 rounded-ctl bg-danger-soft p-2 text-sm font-semibold text-danger"
        >
          {err}
        </p>
      )}
      {!user && (
        <TextInput
          label="اسم المستخدم"
          value={username}
          onChange={setUsername}
          required
          ltr
          autoCapitalize="none"
        />
      )}
      <TextInput
        label="الاسم بالعربي"
        value={name}
        onChange={setName}
        required
      />
      <TextInput
        label="رقم التليفون"
        value={phone}
        onChange={setPhone}
        ltr
        inputMode="tel"
      />
      {user ? (
        <>
          <fieldset className="mb-4">
            <legend className="mb-1 text-sm font-semibold">الصلاحيات</legend>
            <div className="grid gap-1 sm:grid-cols-2">
              {allCaps.map((c) => (
                <label
                  key={c}
                  className="flex min-h-9 items-center gap-2 text-sm"
                >
                  <input
                    type="checkbox"
                    className="size-5"
                    checked={caps.includes(c)}
                    onChange={(e) =>
                      setCaps((l) =>
                        e.target.checked ? [...l, c] : l.filter((x) => x !== c),
                      )
                    }
                  />
                  {capabilityLabel(c)}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-wrap gap-2 border-t border-line pt-3">
            <Button variant="secondary" disabled={busy} onClick={issue}>
              إصدار كلمة مرور مؤقتة
            </Button>
            <Button
              variant={user.is_active ? 'danger' : 'secondary'}
              disabled={busy}
              onClick={() => setActive(!user.is_active)}
            >
              {user.is_active ? 'إيقاف المستخدم' : 'تفعيل المستخدم'}
            </Button>
          </div>
        </>
      ) : (
        <p className="text-xs text-muted">
          المستخدم الجديد بياخد كل الصلاحيات، وبيظهر له كلمة مرور مؤقتة مرة
          واحدة.
        </p>
      )}
    </Dialog>
  );
}
