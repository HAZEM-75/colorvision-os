import { describe, expect, it } from 'vitest';
import {
  emptyItem,
  fromSaved,
  newDraft,
  toRpcLines,
  type Draft,
} from '../../src/features/opening-balances/lines';

const cash = (over: Partial<Draft> = {}): Draft => ({
  ...newDraft('cash'),
  party: 'acc-1',
  amount: '1250.50',
  ...over,
});

describe('opening balance lines to the database JSON', () => {
  it('turns pounds into piasters without floats', () => {
    const r = toRpcLines([cash()]);
    expect(r).toEqual({
      ok: true,
      lines: [{ kind: 'cash', cash_account_id: 'acc-1', amount: 125050 }],
    });
  });
  it('refuses an empty form and says which line is wrong', () => {
    expect(toRpcLines([]).ok).toBe(false);
    const r = toRpcLines([cash(), cash({ party: '' })]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('سطر 2');
  });
  it('refuses zero and negative amounts, except custody and partner current', () => {
    expect(toRpcLines([cash({ amount: '0' })]).ok).toBe(false);
    expect(toRpcLines([cash({ amount: '-5' })]).ok).toBe(false);
    const partner = {
      ...newDraft('partner_current'),
      party: 'p1',
      amount: '-70',
    };
    expect(toRpcLines([partner])).toEqual({
      ok: true,
      lines: [{ kind: 'partner_current', partner_id: 'p1', amount: -7000 }],
    });
    const custody = { ...newDraft('custody'), party: 'e1', amount: '0' };
    expect(toRpcLines([custody]).ok).toBe(false);
  });
  it('needs a description for a fixed asset and no party', () => {
    const a = { ...newDraft('fixed_asset'), amount: '100' };
    expect(toRpcLines([a]).ok).toBe(false);
    expect(toRpcLines([{ ...a, description: ' Printer ' }])).toEqual({
      ok: true,
      lines: [{ kind: 'fixed_asset', description: 'Printer', amount: 10000 }],
    });
  });
  it('builds an open project from items, deposit and cost', () => {
    const d: Draft = {
      ...newDraft('open_project'),
      party: 'c2',
      title: 'Open job',
      deposit: '2000',
      cost: '600',
      items: [
        {
          description: 'Banner',
          quantity: '10',
          unitPrice: '1000',
          expectedCost: '600',
        },
      ],
    };
    expect(toRpcLines([d])).toEqual({
      ok: true,
      lines: [
        {
          kind: 'open_project',
          client_id: 'c2',
          deposit: 200000,
          cost_to_date: 60000,
          title: 'Open job',
          items: [
            {
              description: 'Banner',
              quantity: 10,
              unit_price: 100000,
              expected_cost: 60000,
            },
          ],
        },
      ],
    });
  });
  it('checks open project items', () => {
    const base: Draft = {
      ...newDraft('open_project'),
      party: 'c2',
      title: 'x',
      items: [{ ...emptyItem(), description: 'a', quantity: '1.2345' }],
    };
    expect(toRpcLines([base]).ok).toBe(false); // 4 decimals
    expect(toRpcLines([{ ...base, items: [] }]).ok).toBe(false);
    expect(toRpcLines([{ ...base, title: ' ' }]).ok).toBe(false);
  });
  it('reads the amounts too large to be real', () => {
    expect(toRpcLines([cash({ amount: '99999999999999' })]).ok).toBe(false);
  });
});

describe('a reversed document back into the form', () => {
  it('keeps the project id of an open project so the correction names it', () => {
    const drafts = fromSaved([
      { kind: 'cash', cash_account_id: 'acc-1', amount: 100000 },
      {
        kind: 'open_project',
        client_id: 'c2',
        project_id: 'proj-1',
        title: 'Open job',
        deposit: 200000,
        cost_to_date: 60000,
      },
    ]);
    expect(drafts).toHaveLength(2);
    expect(drafts[0]!.amount).toBe('1000.00');
    expect(drafts[1]!.projectId).toBe('proj-1');
    const r = toRpcLines(drafts);
    expect(r).toEqual({
      ok: true,
      lines: [
        { kind: 'cash', cash_account_id: 'acc-1', amount: 100000 },
        {
          kind: 'open_project',
          client_id: 'c2',
          deposit: 200000,
          cost_to_date: 60000,
          project_id: 'proj-1',
        },
      ],
    });
  });
  it('skips what it does not know', () => {
    expect(fromSaved([{ kind: 'nonsense' }])).toEqual([]);
    expect(fromSaved(null)).toEqual([]);
  });
});
