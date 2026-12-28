/** Shell: sidebar on desktop; top bar + slide-down drawer on phones. Shows only registered pages the user may open. */
import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { useAuth } from '../lib/auth';
import { Button } from '../components/Button';
import { startUploads } from '../components/files/uploadQueue';
import { GlobalSearch } from '../features/search/GlobalSearch';
import { NotificationBell } from '../features/notifications/NotificationBell';
import { PageBoundary } from './PageBoundary';
import { NAV_GROUPS, navItems, type NavItem } from './registry';

/** Most used pages, shown first in the phone menu (search is always in the top bar). The first 5 the user may open. */
const PHONE_TOP = [
  '/',
  '/projects',
  '/work-items/execution',
  '/work-items/printing',
  '/collections',
  '/quotations',
];

function NavItemLink({
  item,
  active,
  onNavigate,
}: {
  item: NavItem;
  active: boolean;
  onNavigate?: () => void;
}) {
  return (
    <NavLink
      to={item.path}
      end={item.path === '/'}
      onClick={onNavigate}
      className={`block min-h-11 rounded-ctl px-3 py-2.5 text-sm font-semibold ${active ? 'bg-brand text-on-brand' : 'text-ink hover:bg-brand-soft'}`}
    >
      {item.label}
    </NavLink>
  );
}

function NavGroup({
  label,
  startOpen,
  children,
}: {
  label: string;
  startOpen: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(startOpen);
  return (
    <div className="mb-1">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-11 w-full items-center justify-between rounded-ctl px-3 py-2 text-sm font-bold text-muted hover:bg-bg"
      >
        {label}
        <span aria-hidden="true">{open ? '−' : '+'}</span>
      </button>
      {open && children}
    </div>
  );
}

function Nav({
  phone,
  onNavigate,
}: {
  phone?: boolean;
  onNavigate?: () => void;
}) {
  const { can } = useAuth();
  const { pathname } = useLocation();
  const items = navItems.filter((i) => !i.capability || can(i.capability));
  // Only the most specific menu item is highlighted (e.g. /settings/division-rules, not /settings too).
  const active = items
    .filter(
      (i) =>
        pathname === i.path ||
        (i.path !== '/' && pathname.startsWith(i.path + '/')),
    )
    .sort((a, b) => b.path.length - a.path.length)[0];
  // A page without its own item (e.g. /work-items/<id>) still opens the group of its section.
  const section = pathname.split('/')[1];
  const activeGroup = (
    active ?? items.find((i) => i.path.split('/')[1] === section)
  )?.group;
  const link = (i: NavItem) => (
    <NavItemLink
      key={i.path}
      item={i}
      active={i === active}
      onNavigate={onNavigate}
    />
  );
  return (
    <nav aria-label="القائمة الرئيسية">
      {phone && (
        <div className="mb-2 border-b border-line pb-2">
          {PHONE_TOP.flatMap((p) => items.find((i) => i.path === p) ?? [])
            .slice(0, 5)
            .map(link)}
        </div>
      )}
      {NAV_GROUPS.map((g) => {
        const list = items.filter((i) => i.group === g);
        if (list.length === 0) return null;
        // The key resets a group when it becomes, or stops being, the group of the open page.
        return (
          <NavGroup
            key={`${g}|${g === activeGroup}`}
            label={g}
            startOpen={g === activeGroup}
          >
            {list.map(link)}
          </NavGroup>
        );
      })}
    </nav>
  );
}

export function Shell() {
  const { me, signOut } = useAuth();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => startUploads(), []); // resume queued file uploads
  return (
    <div className="min-h-screen md:flex">
      <aside className="no-print hidden w-60 shrink-0 border-e border-line bg-surface p-3 md:block">
        {/* PLACEHOLDER: company logo goes here (not decided yet). */}
        <p className="mb-4 px-3 text-lg font-bold">Colorvision OS</p>
        <Nav />
      </aside>
      <div className="min-w-0 flex-1">
        <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-line bg-surface px-3 py-2">
          <Button
            variant="secondary"
            className="md:hidden"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? 'إغلاق' : 'القائمة'}
          </Button>
          <GlobalSearch />
          <span className="hidden text-sm text-muted md:inline">
            {me?.display_name_ar}
          </span>
          <div className="flex gap-2">
            <NotificationBell />
            <Button variant="secondary" onClick={() => void signOut()}>
              تسجيل الخروج
            </Button>
          </div>
        </header>
        {open && (
          <div className="no-print border-b border-line bg-surface p-3 md:hidden">
            <Nav phone onNavigate={() => setOpen(false)} />
          </div>
        )}
        <main className="mx-auto max-w-6xl p-3 md:p-6">
          <PageBoundary path={pathname}>
            <Outlet />
          </PageBoundary>
        </main>
      </div>
    </div>
  );
}
