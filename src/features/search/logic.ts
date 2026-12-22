/** Pure helpers for global search: grouping, link targets, keyboard selection. */
export type Hit = {
  kind: 'client' | 'quotation' | 'project';
  id: string;
  label: string;
  sublabel: string | null;
  is_archived: boolean | null;
  rank: number;
};

export const KIND_ORDER: Hit['kind'][] = ['client', 'quotation', 'project'];
export const KIND_LABEL: Record<Hit['kind'], string> = {
  client: 'العملاء',
  quotation: 'عروض الأسعار',
  project: 'المشاريع',
};

export function hitPath(h: Pick<Hit, 'kind' | 'id'>): string {
  const base = {
    client: 'clients',
    quotation: 'quotations',
    project: 'projects',
  }[h.kind];
  return `/${base}/${h.id}`;
}

/** Exact number or phone match (see projects.md: rank 3). */
export const isExact = (h: Hit) => h.rank >= 3;

/** Groups keep the server's best-first order inside each kind. */
export function groupHits(hits: Hit[]) {
  return KIND_ORDER.map((kind) => ({
    kind,
    hits: hits.filter((h) => h.kind === kind),
  })).filter((g) => g.hits.length > 0);
}

/** Flat display order = group order, so arrow keys follow what is on screen. */
export const flatten = (hits: Hit[]) => groupHits(hits).flatMap((g) => g.hits);

/** Arrow-key movement; -1 means nothing selected. Wraps around. */
export function moveSelection(
  cur: number,
  delta: 1 | -1,
  count: number,
): number {
  if (count === 0) return -1;
  if (cur < 0) return delta === 1 ? 0 : count - 1;
  return (cur + delta + count) % count;
}
