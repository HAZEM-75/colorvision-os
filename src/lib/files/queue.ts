/**
 * Upload queue in IndexedDB, files only (financial data is never queued).
 * Runs while the app is open: resumes on `online` and on start. No service-worker sync.
 */
export type QueueStatus = 'pending' | 'uploading' | 'confirmed' | 'failed';
export type QueueItem = {
  id: string;
  blob: Blob;
  kind: string;
  name?: string;
  status: QueueStatus;
  attempts: number;
  nextAt: number; // epoch ms, earliest next try
  /** Set when the upload was already requested: the one-time URL, the hash and the optional thumbnail. */
  meta?: {
    fileId: string;
    uploadUrl: string;
    mime: string;
    sha256: string;
    thumb?: Blob | null;
  };
};

export interface QueueStore {
  put(item: QueueItem): Promise<void>;
  all(): Promise<QueueItem[]>;
}

export const MAX_ATTEMPTS = 5;
export const backoffMs = (attempts: number) =>
  Math.min(60_000, 2_000 * 2 ** Math.max(0, attempts - 1));

export function idbStore(): QueueStore {
  const open = () =>
    new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('cv-upload-queue', 1);
      r.onupgradeneeded = () =>
        r.result.createObjectStore('items', { keyPath: 'id' });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  const run = async <T>(
    mode: IDBTransactionMode,
    f: (s: IDBObjectStore) => IDBRequest<T>,
  ) => {
    const db = await open();
    return new Promise<T>((res, rej) => {
      const r = f(db.transaction('items', mode).objectStore('items'));
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  };
  return {
    put: async (i) => void (await run('readwrite', (s) => s.put(i))),
    all: () => run('readonly', (s) => s.getAll()),
  };
}

/** `send` does request -> PUT -> confirm for one item; throw to fail the attempt. */
export function createQueue(
  store: QueueStore,
  send: (item: QueueItem) => Promise<void>,
  now: () => number = Date.now,
) {
  let running = false;
  let again = false; // run() was called during a pass: items added meanwhile are due now
  const add = async (
    blob: Blob,
    kind: string,
    name?: string,
    meta?: QueueItem['meta'],
  ) => {
    const item: QueueItem = {
      id: crypto.randomUUID(),
      blob,
      kind,
      name,
      meta,
      status: 'pending',
      attempts: 0,
      nextAt: 0,
    };
    await store.put(item);
    return item;
  };
  const list = () => store.all();
  /** One pass over due items. Items stuck in `uploading` (app closed mid-send) are retried. */
  const run = async () => {
    if (running) {
      again = true;
      return;
    }
    running = true;
    try {
      do {
        again = false;
        for (const it of await store.all()) {
          if (it.status === 'confirmed' || it.status === 'failed') continue;
          if (it.nextAt > now()) continue;
          await store.put({ ...it, status: 'uploading' });
          try {
            await send(it);
            await store.put({ ...it, status: 'confirmed' });
          } catch {
            const attempts = it.attempts + 1;
            await store.put({
              ...it,
              attempts,
              status: attempts >= MAX_ATTEMPTS ? 'failed' : 'pending',
              nextAt: now() + backoffMs(attempts),
            });
          }
        }
      } while (again);
    } finally {
      running = false;
    }
  };
  /** Manual retry of a failed item. */
  const retry = async (id: string) => {
    const it = (await store.all()).find((i) => i.id === id);
    if (it)
      await store.put({ ...it, status: 'pending', attempts: 0, nextAt: 0 });
  };
  const start = () => {
    const go = () => void run();
    window.addEventListener('online', go);
    const t = setInterval(go, 15_000);
    go();
    return () => {
      window.removeEventListener('online', go);
      clearInterval(t);
    };
  };
  return { add, list, run, retry, start };
}
