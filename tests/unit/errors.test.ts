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

describe('review-fix and opening-balance errors', () => {
  const say = (message: string) => errorMessage({ code: '55006', message });
  it('names the document to reverse first, and never leaks the English text', () => {
    const paid = say('document_already_paid: reverse PAY-0007 first');
    expect(paid).toContain('PAY-0007');
    expect(paid).not.toContain('document_already_paid');
    const kept = say('deposit_was_kept: reverse DK-0003 first');
    expect(kept).toContain('DK-0003');
    expect(kept).toContain('العربون');
  });
  it('still reads without a document number', () => {
    expect(say('document_already_paid')).toContain('اتدفع');
    expect(say('deposit_was_kept')).toContain('العربون');
  });
  it('lists the open projects that were left out', () => {
    const m = say('open_project_left_out: CV-0001, CV-0004');
    expect(m).toContain('CV-0001, CV-0004');
    expect(m).toContain('المصحّح');
  });
  it('explains the other three', () => {
    expect(say('qc_in_progress: waits for quality approval')).toContain(
      'اعتماد الجودة',
    );
    expect(say('opening_already_posted: reverse it first')).toContain('مسجّلة');
    expect(say('opening_locked: the first month is closed')).toContain('اتقفل');
  });
});
