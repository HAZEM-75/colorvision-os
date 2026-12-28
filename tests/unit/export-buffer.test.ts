import { describe, expect, it } from 'vitest';
import { toArrayBuffer } from '../../src/lib/export/pure';

// A browser ExcelJS write returns a Uint8Array view; postMessage can only transfer an ArrayBuffer.
describe('toArrayBuffer', () => {
  it('passes an ArrayBuffer through', () => {
    const b = new ArrayBuffer(4);
    expect(toArrayBuffer(b)).toBe(b);
  });
  it('copies exactly the bytes of a view that sits inside a larger buffer', () => {
    const big = new Uint8Array([9, 9, 1, 2, 3, 9]).buffer;
    const view = new Uint8Array(big, 2, 3);
    const out = toArrayBuffer(view);
    expect(out).toBeInstanceOf(ArrayBuffer);
    expect([...new Uint8Array(out)]).toEqual([1, 2, 3]);
    expect(out.byteLength).toBe(3);
  });
  it('the result can be transferred', () => {
    const out = toArrayBuffer(new Uint8Array([1, 2, 3]));
    expect(() => structuredClone(out, { transfer: [out] })).not.toThrow();
  });
});
