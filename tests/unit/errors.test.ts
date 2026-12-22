import { describe, expect, it } from 'vitest';
import { errorMessage, toAppError } from '../../src/lib/errors';

describe('error mapping', () => {
  it('maps database codes to Arabic and never leaks the raw message', () => {
    const e = toAppError({
      code: '42501',
      message: 'permission denied for table secret_stuff',
    });
    expect(e.message).toContain('صلاحية');
    expect(e.message).not.toContain('secret_stuff');
  });
  it('uses period hints', () => {
    expect(
      errorMessage({
        code: '55006',
        message: 'accounting period 2026-12 is closed',
      }),
    ).toContain('مقفول');
    expect(
      errorMessage({
        code: '55006',
        message: 'only the latest closed period can be reopened',
      }),
    ).toContain('آخر شهر');
  });
  it('maps edge function codes and falls back for unknown input', () => {
    expect(errorMessage({ code: 'last_manager' })).toContain('مستخدم');
    expect(
      errorMessage({ code: 'xx', message: 'boom stack trace' }),
    ).not.toContain('boom');
    expect(errorMessage(null)).toBeTruthy();
    expect(errorMessage(new TypeError('Failed to fetch'))).toContain('اتصال');
  });
});
