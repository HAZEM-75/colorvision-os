import { describe, expect, it } from 'vitest';
import { fitSize } from '../../src/lib/files/compress';
import { sha256Hex } from '../../src/lib/files/hash';
import {
  backoffMs,
  createQueue,
  MAX_ATTEMPTS,
  type QueueItem,
  type QueueStore,
} from '../../src/lib/files/queue';

function fake(): QueueStore {
  const m = new Map<string, QueueItem>();
  return {
    put: async (i) => void m.set(i.id, i),
    all: async () => [...m.values()],
  };
}

describe('fitSize', () => {
  it('shrinks the long side and keeps ratio', () => {
    expect(fitSize(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitSize(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 });
  });
  it('never upscales', () => {
    expect(fitSize(800, 600, 1600)).toEqual({ width: 800, height: 600 });
  });
});

describe('sha256Hex', () => {
  it('hashes a known string', async () => {
    const b = new TextEncoder().encode('abc');
    expect(await sha256Hex(b.buffer as ArrayBuffer)).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});

describe('upload queue', () => {
  it('pending -> confirmed on success', async () => {
    const q = createQueue(fake(), async () => {});
    await q.add(new Blob(['x']), 'photo');
    await q.run();
    expect((await q.list())[0]!.status).toBe('confirmed');
  });
  it('sends items added while a pass is running', async () => {
    const q = createQueue(fake(), async (i) => {
      if (i.name !== 'a') return;
      await q.add(new Blob(['y']), 'photo', 'b');
      void q.run();
    });
    await q.add(new Blob(['x']), 'photo', 'a');
    await q.run();
    expect((await q.list()).map((i) => i.status)).toEqual([
      'confirmed',
      'confirmed',
    ]);
  });
  it('failure backs off, then fails after max attempts; retry resets', async () => {
    let t = 0;
    const q = createQueue(
      fake(),
      async () => {
        throw new Error('net');
      },
      () => t,
    );
    const it = await q.add(new Blob(['x']), 'photo');
    await q.run();
    let cur = (await q.list())[0]!;
    expect([cur.status, cur.attempts, cur.nextAt]).toEqual([
      'pending',
      1,
      backoffMs(1),
    ]);
    await q.run(); // not due yet
    expect((await q.list())[0]!.attempts).toBe(1);
    for (let i = 1; i < MAX_ATTEMPTS; i++) {
      t += 10 * 60_000;
      await q.run();
    }
    cur = (await q.list())[0]!;
    expect(cur.status).toBe('failed');
    await q.retry(it.id);
    expect((await q.list())[0]!.status).toBe('pending');
  });
});
