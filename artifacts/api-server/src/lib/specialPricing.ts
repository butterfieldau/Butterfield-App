import type { Product, ProductVariant, ProductOption, ProductOptionGroup, ProductCategory, SpecialOffer, SpecialSelection, SpecialSnapshot, SpecialReference } from '@workspace/db';
import type { OrderItemInput } from './orderPricing.js';
import { sydneyDateParts } from './sydneyTime.js';

export type SpecialItem = OrderItemInput & { special?: SpecialReference; specialSnapshot?: SpecialSnapshot; name?: string; productName?: string };
export type SpecialCatalog = { products: Product[]; variants: ProductVariant[]; options: ProductOption[]; groups: ProductOptionGroup[]; categories?: ProductCategory[] };
export function offerStatus(offer: SpecialOffer, now = new Date()) {
  if (offer.state !== 'published') return offer.state;
  if (now.getTime() < Date.parse(offer.startsAt)) return 'scheduled';
  return now.getTime() < Date.parse(offer.endsAt) ? 'live' : 'ended';
}
export function offerEligible(offer: SpecialOffer, now: Date, fulfillment: Date) {
  return offerStatus(offer, now) === 'live'
    && fulfillment.getTime() >= Date.parse(offer.startsAt)
    && fulfillment.getTime() < Date.parse(offer.endsAt);
}
function ids(value: string | null) { return value ? JSON.parse(value) as string[] : []; }
export function groupApplies(group: ProductOptionGroup, product: Product) {
  if (!group.isActive || ids(group.excludeProductIds).includes(product.id)) return false;
  const products = ids(group.appliesToProductIds), categories = ids(group.appliesToCategoryIds);
  return products.includes(product.id) || (!!product.categoryId && categories.includes(product.categoryId));
}
/** Largest remainder allocation: integer cents, stable ties, exactly the advertised total. */
export function allocateCents(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  const exact = weights.map(w => sum > 0 ? total * w / sum : total / weights.length);
  const result = exact.map(Math.floor);
  const order = exact.map((value, index) => ({ index, remainder: value - result[index]! }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  const remaining = total - result.reduce((a, b) => a + b, 0);
  for (let n = 0; n < remaining; n++) result[order[n]!.index]!++;
  return result;
}
function selectionFor(item: SpecialItem, choices: SpecialSelection[]) {
  return choices.find(s => s.productId === item.productId && s.variantId === (item.variantId ?? null));
}
function validateItem(item: SpecialItem, catalog: SpecialCatalog, fulfillment: Date, type: string) {
  if (!Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 100) throw new Error('Special quantities must be whole numbers from 1 to 100.');
  const product = catalog.products.find(p => p.id === item.productId);
  if (!product || !product.isActive || !product.isAvailable || product.isSoldOut || product.isComingSoon || product.isStaffOnly || product.isPosOnly) throw new Error('A special selection is sold out or unavailable.');
  if (type === 'delivery' && product.isPickupOnly) throw new Error(`${product.name} is pickup only.`);
  const category = catalog.categories?.find(c => c.id === product.categoryId);
  if (category && (!category.isActive || !category.showPublic || (type === 'delivery' ? !category.isDeliveryAvailable : !category.isPickupAvailable))) throw new Error(`${product.name} is not available for this fulfillment method.`);
  if (item.quantity < product.minOrderQty || (product.maxOrderQty != null && item.quantity > product.maxOrderQty) || (product.stockCount != null && item.quantity > product.stockCount)) throw new Error(`${product.name} does not allow this quantity.`);
  if (product.leadTimeMins && fulfillment.getTime() < Date.now() + product.leadTimeMins * 60000) throw new Error(`${product.name} requires more preparation time.`);
  const parts = sydneyDateParts(fulfillment);
  if (product.availableDays) {
    const days = ids(product.availableDays).map(x => String(x).toLowerCase());
    const day = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'][parts.dayOfWeek]!;
    if (days.length && !days.some(x => x === day || x === day.slice(0,3) || x === String(parts.dayOfWeek))) throw new Error(`${product.name} is not available on this day.`);
  }
  if (product.availableTimes) {
    const [start, end] = product.availableTimes.split('-').map(v => v.split(':').reduce((h, v, i) => h + Number(v) * (i ? 1 : 60), 0));
    const mins = parts.hour * 60 + parts.minute;
    if (start != null && end != null && !(start <= end ? mins >= start && mins < end : mins >= start || mins < end)) throw new Error(`${product.name} is not available at this time.`);
  }
  let base = product.salePriceCents ?? product.priceCents;
  if (item.variantId) {
    const variant = catalog.variants.find(v => v.id === item.variantId && v.productId === product.id && v.isActive);
    if (!variant) throw new Error('Invalid or inactive special variant.');
    base = variant.priceCents;
  }
  const options = item.selectedOptions ?? [];
  if (!Array.isArray(options) || options.length > 40 || new Set(options.map(o => `${o.groupId}:${o.optionId ?? 'text'}`)).size !== options.length) throw new Error('Duplicated or excessive options.');
  const applicable = catalog.groups.filter(g => groupApplies(g, product));
  for (const selected of options) {
    const textGroup = applicable.find(g => g.id === selected.groupId && g.selectionType === 'text');
    if (!selected.optionId && textGroup) {
      if (typeof (selected as { textValue?: unknown }).textValue !== 'string' || String((selected as { textValue?: unknown }).textValue).length > 500) throw new Error('Invalid special preparation note.');
      continue;
    }
    const option = catalog.options.find(o => o.id === selected.optionId && o.isActive);
    if (!option || selected.groupId !== option.groupId || !applicable.some(g => g.id === option.groupId)) throw new Error('Invalid option for this special selection.');
    base += option.priceAdjustmentCents;
  }
  for (const group of applicable) {
    if (group.selectionType === 'text') continue;
    const n = options.filter(o => o.groupId === group.id).length;
    const min = Math.max(group.minSelections, group.isRequired ? 1 : 0);
    const max = group.selectionType === 'single' ? 1 : group.maxSelections ?? 40;
    if (n < min || n > max) throw new Error(`Choose ${min}–${max} options for ${group.name}.`);
  }
  return { product, base };
}
function extraPrice(item: SpecialItem, selection: SpecialSelection, catalog: SpecialCatalog) {
  const selected = (item.selectedOptions ?? []).filter(o => o.optionId).map(o => o.optionId!);
  if (!selection.includedOptionIds.every(id => selected.includes(id)) || selected.some(id => !selection.includedOptionIds.includes(id) && !selection.extraOptionIds.includes(id))) throw new Error('This option is not included or allowed in the special.');
  return selection.extraOptionIds.filter(id => selected.includes(id)).reduce((sum, id) => {
    const price = catalog.options.find(o => o.id === id)!.priceAdjustmentCents;
    if (price < 0) throw new Error('Special extras cannot have negative prices.');
    return sum + price;
  }, 0);
}

/** Only called by server-established customer app context. Other channels never enter here. */
export function evaluateSpecials(items: SpecialItem[], offers: SpecialOffer[], catalog: SpecialCatalog, now: Date, fulfillment: Date, type: string) {
  if (items.length > 100) throw new Error('Too many cart lines.');
  const result = items.map(item => {
    const { specialSnapshot: _snapshot, ...rest } = item;
    return { ...rest } as SpecialItem;
  });
  const live = offers.filter(o => offerEligible(o, now, fulfillment));
  const bundles = new Map<string, number[]>();
  result.forEach((item, index) => {
    if (item.special) {
      if (typeof item.special.groupId !== 'string' || !item.special.groupId || item.special.groupId.length > 100) throw new Error('Invalid deal group.');
      const indexes = bundles.get(item.special.groupId) ?? [];
      indexes.push(index); bundles.set(item.special.groupId, indexes);
    }
  });
  for (const [groupId, indexes] of bundles) {
    const first = result[indexes[0]!]!;
    const offer = live.find(o => o.id === first.special!.id && o.version === first.special!.version && o.kind === 'combination');
    if (!offer) throw new Error('This deal has ended, changed or been paused. Remove it or choose a current deal; no replacement price has been charged.');
    if (indexes.length !== offer.slots.length || new Set(indexes.map(i => result[i]!.special!.slotId)).size !== offer.slots.length) throw new Error('Every deal requires exactly one selection in every slot.');
    const validated = indexes.map(i => {
      const item = result[i]!;
      if (item.isFreeReward || item.special!.id !== offer.id || item.special!.version !== offer.version || item.quantity !== first.quantity) throw new Error('Invalid or mismatched deal components.');
      const slot = offer.slots.find(s => s.id === item.special!.slotId);
      const selection = slot && selectionFor(item, slot.selections);
      if (!selection) throw new Error('This product or variant is not included in this deal.');
      const { base, product } = validateItem(item, catalog, fulfillment, type);
      const extras = extraPrice(item, selection, catalog);
      return { base, product, extras };
    });
    const allocated = allocateCents(offer.priceCents, validated.map(v => Math.max(0, v.base - v.extras)));
    indexes.forEach((index, n) => {
      const v = validated[n]!, item = result[index]!;
      item.name = item.productName = `${offer.name} · ${v.product.name}`;
      item.specialSnapshot = { ...item.special!, groupId, name: offer.name, originalUnitCents: v.base, chargedUnitCents: allocated[n]! + v.extras, extrasCents: v.extras };
    });
  }
  result.forEach((item, index) => {
    if (item.special || item.isFreeReward) return;
    const matches = live.filter(o => o.kind === 'markdown').flatMap(offer => {
      const selection = selectionFor(item, offer.slots[0]!.selections);
      if (!selection) return [];
      // A normal customisation not covered by this markdown stays regular price.
      const selected = (item.selectedOptions ?? []).map(o => o.optionId);
      if (!selection.includedOptionIds.every(id => selected.includes(id)) || selected.some(id => !selection.includedOptionIds.includes(id!) && !selection.extraOptionIds.includes(id!))) return [];
      return [{ offer, selection }];
    });
    if (!matches.length) return;
    const { base, product } = validateItem(item, catalog, fulfillment, type);
    const priced = matches.map(m => ({ ...m, extras: extraPrice(item, m.selection, catalog) }))
      .sort((a, b) => a.offer.priceCents + a.extras - b.offer.priceCents - b.extras || a.offer.id.localeCompare(b.offer.id))[0]!;
    const charged = Math.min(base, priced.offer.priceCents + priced.extras);
    if (charged >= base) return;
    item.name = item.productName = `${priced.offer.name} · ${product.name}`;
    item.specialSnapshot = { id: priced.offer.id, version: priced.offer.version, groupId: `markdown:${index}`, slotId: priced.offer.slots[0]!.id, name: priced.offer.name, originalUnitCents: base, chargedUnitCents: charged, extrasCents: priced.extras };
  });
  // Stock and quantity constraints apply across regular + deal units, not per line.
  for (const product of catalog.products) {
    if (!result.some(i => i.productId === product.id && i.specialSnapshot)) continue;
    const quantity = result.filter(i => i.productId === product.id).reduce((n, i) => n + i.quantity, 0);
    if ((product.maxOrderQty != null && quantity > product.maxOrderQty) || (product.stockCount != null && quantity > product.stockCount)) throw new Error(`${product.name} exceeds available quantity.`);
  }
  // Snapshot preparation labels and selected choices from the catalog, not client claims.
  for (const item of result) {
    if (!item.specialSnapshot) continue;
    if (item.variantId) (item as SpecialItem & { variantName: string }).variantName = catalog.variants.find(v => v.id === item.variantId)!.name;
    item.selectedOptions = (item.selectedOptions ?? []).map(selection => {
      const option = catalog.options.find(o => o.id === selection.optionId);
      const group = catalog.groups.find(g => g.id === selection.groupId);
      return { ...selection, optionName: option?.name, groupName: group?.name, priceAdjustmentCents: option?.priceAdjustmentCents ?? 0 };
    });
  }
  return result;
}
