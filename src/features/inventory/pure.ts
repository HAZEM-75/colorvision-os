/** Pure helpers for the inventory screens. Quantities are text until they are sent: numeric(,3), no floats in money. */
const QTY = /^\d+(\.\d{1,3})?$/;

/** A quantity typed by the user: above zero, at most 3 decimals. Arabic digits are accepted. */
export function parseQuantity(text: string): number | null {
  const t = text
    .trim()
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace('٫', '.');
  if (!QTY.test(t)) return null;
  const n = Number(t);
  return n > 0 ? n : null;
}

/** A count may be zero. */
export function parseCount(text: string): number | null {
  const t = text.trim();
  if (t === '0') return 0;
  return parseQuantity(t);
}

export const MOVEMENT_LABEL: Record<string, string> = {
  opening: 'رصيد افتتاحي',
  purchase: 'شراء',
  issue: 'صرف لمشروع',
  return: 'مرتجع من مشروع',
  adjustment: 'جرد',
  waste: 'هالك',
  transfer: 'نقل',
};

/** Shortage text for the reorder list. */
export const shortageText = (shortage: number, unit: string) =>
  `ناقص ${Number(shortage)} ${unit}`;
