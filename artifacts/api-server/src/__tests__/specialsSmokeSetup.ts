/** Development-only fixtures. Does not change any catalog or Stripe prices. */
import { db, productsTable, usersTable, customerProfilesTable, storesTable, appSpecialsTable, appSpecialVersionsTable, storeSettingsTable } from '@workspace/db';
import { eq, inArray } from 'drizzle-orm';
import bcrypt from 'bcryptjs';
import { ensureSpecialsSchemaReady } from '../lib/ensureSpecialsSchemaReady.js';
import { loadSpecialCatalog, validateDefinition } from '../lib/appSpecials.js';
import { groupApplies } from '../lib/specialPricing.js';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
if (process.env.NODE_ENV === 'production') throw new Error('Development fixtures must never run in production.');
const output = fileURLToPath(new URL('../../../../generated-artifacts/specials-smoke.json', import.meta.url));
await ensureSpecialsSchemaReady();
if (process.argv.includes('--cleanup')) {
  const state = JSON.parse(await readFile(output, 'utf8'));
  await db.delete(appSpecialVersionsTable).where(eq(appSpecialVersionsTable.offerId, 'qa-specials-combo'));
  await db.delete(appSpecialsTable).where(eq(appSpecialsTable.id, 'qa-specials-combo'));
  if (state.previousEnablement) await db.update(storeSettingsTable).set({ value: state.previousEnablement.value }).where(eq(storeSettingsTable.key, 'customer_app_specials_enabled'));
  else await db.delete(storeSettingsTable).where(eq(storeSettingsTable.key, 'customer_app_specials_enabled'));
  console.log('Development special disabled/restored; fixture offer removed. Test orders retain snapshots.');
  process.exit(0);
}
const [previousEnablement] = await db.select().from(storeSettingsTable).where(eq(storeSettingsTable.key, 'customer_app_specials_enabled'));
const productIds = (await db.select({ id: productsTable.id }).from(productsTable)).map(p => p.id);
const data = await loadSpecialCatalog(productIds);
const eligible = data.products.filter(p => p.isActive && p.isAvailable && !p.isSoldOut && !p.isComingSoon && !p.isStaffOnly && !p.isPosOnly && p.priceCents > 0);
const cookie = eligible.find(p => /cookie/i.test(p.name) && p.category !== 'build_a_box') ?? eligible[0];
const serve = eligible.find(p => /soft.?serve/i.test(p.name) && p.id !== cookie?.id) ?? eligible.find(p => p.id !== cookie?.id);
if (!cookie || !serve) throw new Error('Need two available existing catalog products for the development scenario.');
const selection = (product: typeof cookie) => ({
  productId: product.id, variantId: data.variants.find(v => v.productId === product.id && v.isActive)?.id ?? null,
  includedOptionIds: data.groups.filter(g => g.isActive && groupApplies(g, product) && (g.isRequired || g.minSelections > 0) && g.selectionType !== 'text').flatMap(g => data.options.filter(o => o.groupId === g.id && o.isActive).slice(0, Math.max(1, g.minSelections)).map(o => o.id)),
  extraOptionIds: [],
});
const definition = await validateDefinition({
  name: 'QA Cookie + Soft Serve $12', kind: 'combination', state: 'published', priceCents: 1200,
  startsAt: new Date(Date.now() - 60_000).toISOString(), endsAt: new Date(Date.now() + 3 * 60 * 60_000).toISOString(),
  slots: [{ id: 'cookie', name: 'Cookie', selections: [selection(cookie)] }, { id: 'serve', name: 'Soft Serve', selections: [selection(serve)] }],
});
const passwordHash = await bcrypt.hash('SpecialsQA-Only!2026', 10);
for (const role of ['director', 'customer'] as const) {
  const id = `qa-specials-${role}`, email = `${id}@example.invalid`;
  await db.insert(usersTable).values({ id, email, name: `Specials QA ${role}`, role, passwordHash }).onConflictDoNothing();
  if (role === 'customer') await db.insert(customerProfilesTable).values({ userId: id, referralCode: 'QA-SPECIALS', payAtPickupEnabled: true }).onConflictDoNothing();
}
await db.insert(appSpecialsTable).values({ id: 'qa-specials-combo', version: 1, definition, updatedBy: 'qa-specials-director' }).onConflictDoNothing();
await db.insert(appSpecialVersionsTable).values({ key: 'qa-specials-combo:1', offerId: 'qa-specials-combo', version: 1, definition, actorId: 'qa-specials-director' }).onConflictDoNothing();
await db.insert(storeSettingsTable).values({ key: 'customer_app_specials_enabled', value: 'true', updatedBy: 'qa-specials-director' }).onConflictDoUpdate({ target: storeSettingsTable.key, set: { value: 'true' } });
const stores = await db.select().from(storesTable).where(eq(storesTable.status, 'open'));
const state = { previousEnablement: previousEnablement ?? null, offerId: 'qa-specials-combo', definition, storeId: stores.find(s => s.pickupAvailable)?.id, emails: ['qa-specials-director@example.invalid', 'qa-specials-customer@example.invalid'] };
await mkdir(dirname(output), { recursive: true });
await writeFile(output, JSON.stringify(state, null, 2));
console.log(JSON.stringify({ offerId: state.offerId, storeId: state.storeId, products: [cookie.name, serve.name], emails: state.emails }));
process.exit(0);
