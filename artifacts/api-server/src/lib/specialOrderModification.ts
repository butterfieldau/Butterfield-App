import { computeOrderTotal, type OrderItemInput } from './orderPricing.js';

type StoredItem = OrderItemInput & {
  specialSnapshot?: { groupId: string; chargedUnitCents: number };
  special?: unknown; unitCents?: number; lineCents?: number; name?: string; productName?: string;
};
function signature(item: StoredItem) {
  return JSON.stringify([item.productId, item.variantId ?? null, item.quantity, (item.selectedOptions ?? []).map(o => [o.groupId, o.optionId, (o as { textValue?: string }).textValue ?? null]).sort()]);
}
/** Untouched groups retain historic cents. Changing any component invalidates its entire group. */
export function preservedSpecialIndexes(original: StoredItem[], proposed: StoredItem[]) {
  const result = new Map<number, StoredItem>();
  const groups = new Map<string, StoredItem[]>();
  for (const item of original) if (item.specialSnapshot) {
    const group = groups.get(item.specialSnapshot.groupId) ?? [];
    group.push(item); groups.set(item.specialSnapshot.groupId, group);
  }
  const used = new Set<number>();
  for (const group of groups.values()) {
    const matches = group.map(item => proposed.findIndex((p, index) => !used.has(index) && signature(p) === signature(item)));
    if (matches.some(i => i < 0) || new Set(matches).size !== matches.length) continue;
    matches.forEach((index, n) => { used.add(index); result.set(index, group[n]!); });
  }
  return result;
}
export async function priceSpecialOrderModification(original: StoredItem[], proposed: StoredItem[]) {
  const preserved = preservedSpecialIndexes(original, proposed);
  const clean = proposed.map(item => {
    const { special: _r, specialSnapshot: _s, unitCents: _u, lineCents: _l, ...rest } = item;
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 100) throw new Error('Invalid modification quantity.');
    return rest;
  });
  const regularIndexes = clean.flatMap((_, n) => preserved.has(n) ? [] : [n]);
  const regular = regularIndexes.length ? await computeOrderTotal(regularIndexes.map(n => clean[n]!), 'pickup', 0, 'pay_at_pickup') : undefined;
  return clean.map((item, n) => {
    const stored = preserved.get(n);
    const priced = regular?.itemizedCents[regularIndexes.indexOf(n)];
    const unitCents = stored?.specialSnapshot?.chargedUnitCents ?? priced!.unitCents;
    const lineCents = unitCents * item.quantity;
    return {
      ...(stored ?? item),
      ...(stored ? {} : { special: undefined, specialSnapshot: undefined }),
      quantity: item.quantity, unitCents, lineCents, unitPriceCents: unitCents, totalPriceCents: lineCents, totalCents: lineCents,
    };
  });
}
