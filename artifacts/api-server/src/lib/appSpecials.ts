import { db, appSpecialsTable, storeSettingsTable, productsTable, productVariantsTable, productOptionsTable, productOptionGroupsTable, productCategoriesTable, storesTable, storeOpeningHoursTable, type SpecialDefinition, type SpecialOffer } from '@workspace/db';
import { eq, inArray, and, isNull } from 'drizzle-orm';
import { ensureSpecialsSchemaReady } from './ensureSpecialsSchemaReady.js';
import { evaluateSpecials, groupApplies, type SpecialItem, type SpecialCatalog } from './specialPricing.js';
import { stripClientRewardFlags } from './retailCheckout.js';
import { sydneyDateParts } from './sydneyTime.js';

export const SPECIALS_ENABLED_KEY = 'customer_app_specials_enabled';
export async function specialsEnabled() {
  const [setting] = await db.select().from(storeSettingsTable).where(eq(storeSettingsTable.key, SPECIALS_ENABLED_KEY));
  return setting?.value === 'true';
}
export async function loadOffers(): Promise<SpecialOffer[]> {
  await ensureSpecialsSchemaReady();
  const rows = await db.select().from(appSpecialsTable);
  return rows.map(r => ({ ...r.definition, id: r.id, version: r.version }));
}
export async function loadSpecialCatalog(productIds: string[]): Promise<SpecialCatalog> {
  if (!productIds.length) return { products: [], variants: [], options: [], groups: [] };
  const [products, variants, options, groups, categories] = await Promise.all([
    db.select().from(productsTable).where(inArray(productsTable.id, productIds)),
    db.select().from(productVariantsTable).where(inArray(productVariantsTable.productId, productIds)),
    db.select().from(productOptionsTable),
    db.select().from(productOptionGroupsTable),
    db.select().from(productCategoriesTable),
  ]);
  return { products, variants, options, groups, categories };
}
export async function validateDefinition(raw: unknown): Promise<SpecialDefinition> {
  if (!raw || typeof raw !== 'object') throw new Error('Offer definition is required.');
  const d = raw as SpecialDefinition;
  if (typeof d.name !== 'string' || !d.name.trim() || d.name.length > 120) throw new Error('Enter a name (up to 120 characters).');
  if (!['markdown','combination'].includes(d.kind) || !['draft','published','paused'].includes(d.state)) throw new Error('Invalid offer kind or state.');
  if (!Number.isSafeInteger(d.priceCents) || d.priceCents < 1 || d.priceCents > 100000) throw new Error('Enter a fixed AUD price from $0.01 to $1,000.');
  if (typeof d.startsAt !== 'string' || typeof d.endsAt !== 'string' || !/(Z|[+-]\d{2}:\d{2})$/.test(d.startsAt) || !/(Z|[+-]\d{2}:\d{2})$/.test(d.endsAt) || !Number.isFinite(Date.parse(d.startsAt)) || !Number.isFinite(Date.parse(d.endsAt)) || Date.parse(d.endsAt) <= Date.parse(d.startsAt)) throw new Error('Enter precise start/end instants, with the end later than the start.');
  if (!Array.isArray(d.slots) || (d.kind === 'markdown' ? d.slots.length !== 1 : d.slots.length < 2 || d.slots.length > 6) || new Set(d.slots.map(s => s.id)).size !== d.slots.length) throw new Error('Use one markdown slot or two to six unique combination slots.');
  for (const slot of d.slots) {
    if (typeof slot.id !== 'string' || !slot.id || typeof slot.name !== 'string' || !slot.name.trim() || !Array.isArray(slot.selections) || !slot.selections.length || slot.selections.length > 60) throw new Error('Each slot needs a name and concrete eligible selections.');
    const unique = new Set<string>();
    for (const s of slot.selections) {
      if (!s || typeof s.productId !== 'string' || !s.productId || !(s.variantId === null || typeof s.variantId === 'string') || !Array.isArray(s.includedOptionIds) || !Array.isArray(s.extraOptionIds)) throw new Error('Invalid selection.');
      const key = `${s.productId}:${s.variantId}`;
      if (unique.has(key)) throw new Error('Duplicate product/variant in a slot.');
      unique.add(key);
      const options = [...s.includedOptionIds, ...s.extraOptionIds];
      if (options.length > 40 || options.some(id => typeof id !== 'string') || new Set(options).size !== options.length) throw new Error('Included options and paid extras must be unique and separate.');
    }
  }
  const catalog = await loadSpecialCatalog([...new Set(d.slots.flatMap(s => s.selections.map(c => c.productId)))]);
  for (const slot of d.slots) for (const choice of slot.selections) {
    const product = catalog.products.find(p => p.id === choice.productId);
    if (!product || !product.isActive || product.isStaffOnly || product.isPosOnly || product.productType === 'build_a_box') throw new Error('Choose active customer retail products only.');
    if (choice.variantId && !catalog.variants.some(v => v.id === choice.variantId && v.productId === product.id && v.isActive)) throw new Error('Choose an active variant belonging to this product.');
    const groups = catalog.groups.filter(g => groupApplies(g, product));
    for (const id of [...choice.includedOptionIds, ...choice.extraOptionIds]) {
      const option = catalog.options.find(o => o.id === id && o.isActive && groups.some(g => g.id === o.groupId));
      if (!option || (choice.extraOptionIds.includes(id) && option.priceAdjustmentCents < 0)) throw new Error('Choose valid included options and non-negative paid extras.');
    }
    for (const group of groups) {
      if (group.selectionType === 'text') continue;
      const n = choice.includedOptionIds.filter(id => catalog.options.find(o => o.id === id)?.groupId === group.id).length;
      const min = Math.max(group.minSelections, group.isRequired ? 1 : 0), max = group.selectionType === 'single' ? 1 : group.maxSelections ?? 40;
      if (n < min || n > max) throw new Error(`Included selections must satisfy ${group.name} (${min}–${max}).`);
    }
  }
  return { name: d.name.trim(), kind: d.kind, state: d.state, priceCents: d.priceCents, startsAt: new Date(d.startsAt).toISOString(), endsAt: new Date(d.endsAt).toISOString(), slots: d.slots };
}
export async function evaluatedAppItems(rawItems: unknown, body: Record<string, unknown>, role: string, previewOnly = false) {
  if (!Array.isArray(rawItems)) throw new Error('Items are required.');
  const hasReference = rawItems.some(i => i?.special);
  if (role !== 'customer' || body.orderType === 'table' || body.type === 'table') {
    if (hasReference) throw new Error('Specials are available only in customer app retail checkout.');
    return undefined;
  }
  const enabled = await specialsEnabled();
  if (!enabled) {
    if (hasReference) throw new Error('New specials purchases are currently disabled. Remove the deal; no replacement price has been charged.');
    return undefined;
  }
  const clean = stripClientRewardFlags(rawItems).map((i, n) => ({ ...i, special: rawItems[n]?.special })) as SpecialItem[];
  const now = new Date();
  const fulfillment = body.scheduledFor ? new Date(String(body.scheduledFor)) : now;
  if (!Number.isFinite(fulfillment.getTime()) || fulfillment < now) throw new Error('Choose a valid future fulfillment time.');
  const [offers, catalog] = await Promise.all([loadOffers(), loadSpecialCatalog([...new Set(clean.map(i => i.productId))])]);
  const result = evaluateSpecials(clean, offers, catalog, now, fulfillment, String(body.orderType ?? body.type ?? 'pickup'));
  if (!result.some(i => i.specialSnapshot)) return undefined;
  if (previewOnly) return result;
  if (!body.storeId || typeof body.storeId !== 'string') throw new Error('Choose a store before quoting specials.');
  const [store] = await db.select().from(storesTable).where(and(eq(storesTable.id, body.storeId), isNull(storesTable.deletedAt)));
  if (!store || store.status !== 'open' || ((body.orderType ?? body.type) !== 'delivery' && !store.pickupAvailable)) throw new Error('This store is not accepting this order.');
  const parts = sydneyDateParts(fulfillment);
  const [hours] = await db.select().from(storeOpeningHoursTable).where(and(eq(storeOpeningHoursTable.storeId, store.id), eq(storeOpeningHoursTable.dayOfWeek, parts.dayOfWeek)));
  if (!hours || hours.isClosed) throw new Error('The selected store is closed on the fulfillment day.');
  const minutes = parts.hour * 60 + parts.minute;
  const timeMinutes = (value: string) => { const [h,m] = value.split(':').map(Number); return h! * 60 + m!; };
  if (hours.openTime && hours.closeTime) {
    const start = timeMinutes(hours.openTime), end = timeMinutes(hours.closeTime);
    if (!(start < end ? minutes >= start && minutes < end : minutes >= start || minutes < end)) throw new Error('Choose a fulfillment time during store trading hours.');
  }
  const [globalCutoff] = store.orderCutoffTime ? [] : await db.select().from(storeSettingsTable).where(eq(storeSettingsTable.key, 'order_cutoff_time'));
  const cutoff = store.orderCutoffTime ?? globalCutoff?.value;
  if (cutoff && sydneyDateParts(now).hour * 60 + sydneyDateParts(now).minute >= timeMinutes(cutoff)) throw new Error('Orders are closed after this store’s cutoff time.');
  return result;
}
