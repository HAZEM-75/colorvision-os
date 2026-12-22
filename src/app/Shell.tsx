/** Shell: sidebar on desktop; top bar + slide-down drawer on phones. Shows only registered pages the user may open. */
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { useAuth } from '../lib/auth';
import { Button } from '../components/Button';
import { startUploads } from '../components/files/uploadQueue';
import { GlobalSearch } from '../features/search/GlobalSearch';
import { NAV_GROUPS, navItems } from './registry';

function Nav({ onNavigate }: { onNavigate?: () => void }) {
  const { can } = useAuth();
  const { pathname } = useLocation();
  const items = navItems.filter((i) => !i.capability || can(i.capability));
  return (
    <nav aria-label="القائمة الرئيسية">
      {NAV_GROUPS.map((g) => {
        const list = items.filter((i) => i.group === g);
        if (list.length === 0) return null;
        return (
          <div key={g} className="mb-4">
            <p className="mb-1 px-3 text-xs font-bold text-muted">{g}</p>
            {list.map((i) => (
              <NavLink
                key={i.path}
                to={i.path}
                end={i.path === '/'}
                onClick={onNavigate}
                className={({ isActive }) =>
                  // Only the most specific menu item is highlighted (e.g. /settings/division-rules, not /settings too).
                  `block min-h-11 rounded-ctl px-3 py-2.5 text-sm font-semibold ${isActive && !items.some((o) => o.path.length > i.path.length && o.path.startsWith(i.path + '/') && (pathname === o.path || pathname.startsWith(o.path + '/'))) ? 'bg-brand text-on-brand' : 'text-ink hover:bg-brand-soft'}`
                }
              >
                {i.label}
              </NavLink>
            ))}
          </div>
        );
      })}
    </nav>
  );
}

export function Shell() {
  const { me, signOut } = useAuth();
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
            <Button variant="secondary" onClick={() => void signOut()}>
              تسجيل الخروج
            </Button>
          </div>
        </header>
        {open && (
          <div className="no-print border-b border-line bg-surface p-3 md:hidden">
            <Nav onNavigate={() => setOpen(false)} />
          </div>
        )}
        <main className="mx-auto max-w-6xl p-3 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
