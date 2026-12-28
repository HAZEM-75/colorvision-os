import { BrowserRouter, Navigate, useLocation, useRoutes } from 'react-router';
import { AuthProvider, useAuth } from '../lib/auth';
import { isConfigured } from '../lib/supabase';
import { ToastProvider } from '../components/Toast';
import { LoadingState } from '../components/States';
import { Shell } from './Shell';
import { DisabledScreen } from './DisabledScreen';
import { shellRoutes, standaloneRoutes } from './registry';
import { PageBoundary } from './PageBoundary';
import { UpdatePrompt } from './UpdatePrompt';

/** Sends signed-out users to /login, must-change-password users to /change-password, shows the disabled screen. */
function Guard() {
  const { status, me } = useAuth();
  const loc = useLocation();
  if (status === 'loading') return <LoadingState />;
  if (status === 'signed_out' || !me)
    return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  if (!me.is_active) return <DisabledScreen />;
  if (me.must_change_password)
    return <Navigate to="/change-password" replace />;
  return <Shell />;
}

function Routes() {
  return useRoutes([
    ...standaloneRoutes,
    {
      element: <Guard />,
      children: [
        ...shellRoutes,
        { path: '*', element: <Navigate to="/" replace /> },
      ],
    },
  ]);
}

export function App() {
  if (!isConfigured)
    return (
      <p className="p-6">
        إعدادات الاتصال ناقصة (VITE_SUPABASE_URL و VITE_SUPABASE_ANON_KEY).
      </p>
    );
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <PageBoundary>
            <Routes />
          </PageBoundary>
          <UpdatePrompt />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
