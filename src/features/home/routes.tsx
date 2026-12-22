import type { RouteObject } from 'react-router';
import { EmptyState } from '../../components/States';
import { PageHeader } from '../../components/PageHeader';
import { useAuth } from '../../lib/auth';

function Home() {
  const { me } = useAuth();
  return (
    <>
      <PageHeader title={`أهلاً ${me?.display_name_ar ?? ''}`} />
      <EmptyState
        title="لسه مفيش شغل متسجل"
        hint="هتظهر هنا الشغلانات والمهام بمجرد ما نضيف العملاء والمشاريع."
      />
    </>
  );
}

export const routes: RouteObject[] = [{ path: '/', element: <Home /> }];
export const nav = [{ group: 'الشغل', label: 'الرئيسية', path: '/' }];
