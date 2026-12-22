/** Registers the app-shell service worker (production only) and offers a reload when a new version is ready. */
import { useEffect, useState } from 'react';
import { Button } from '../components/Button';

export function UpdatePrompt() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').then((reg) => {
      const check = () =>
        reg.waiting &&
        navigator.serviceWorker.controller &&
        setWaiting(reg.waiting);
      check();
      reg.addEventListener('updatefound', () =>
        reg.installing?.addEventListener('statechange', check),
      );
    });
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!reloaded) {
        reloaded = true;
        location.reload();
      }
    });
  }, []);
  if (!waiting) return null;
  return (
    <div
      role="status"
      className="no-print fixed inset-x-3 bottom-3 z-50 flex items-center justify-between gap-3 rounded-card border border-line bg-surface p-3 shadow-lg md:inset-x-auto md:end-4 md:w-96"
    >
      <span className="text-sm font-semibold">في نسخة جديدة من التطبيق</span>
      <Button onClick={() => waiting.postMessage('skipWaiting')}>تحديث</Button>
    </div>
  );
}
