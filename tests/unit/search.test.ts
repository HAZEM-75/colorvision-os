import { describe, expect, it } from 'vitest';
import {
  flatten,
  groupHits,
  hitPath,
  moveSelection,
  type Hit,
} from '../../src/features/search/logic';

const h = (kind: Hit['kind'], id: string): Hit => ({
  kind,
  id,
  label: id,
  sublabel: null,
  is_archived: null,
  rank: 1,
});

describe('search logic', () => {
  it('groups by kind in fixed order and flatten follows it', () => {
    const hits = [
      h('project', 'p'),
      h('client', 'c1'),
      h('quotation', 'q'),
      h('client', 'c2'),
    ];
    expect(groupHits(hits).map((g) => g.kind)).toEqual([
      'client',
      'quotation',
      'project',
    ]);
    expect(flatten(hits).map((x) => x.id)).toEqual(['c1', 'c2', 'q', 'p']);
  });
  it('links', () => {
    expect(hitPath(h('quotation', 'x'))).toBe('/quotations/x');
  });
  it('selection wraps', () => {
    expect(moveSelection(-1, 1, 3)).toBe(0);
    expect(moveSelection(-1, -1, 3)).toBe(2);
    expect(moveSelection(2, 1, 3)).toBe(0);
    expect(moveSelection(0, -1, 3)).toBe(2);
    expect(moveSelection(0, 1, 0)).toBe(-1);
  });
});
