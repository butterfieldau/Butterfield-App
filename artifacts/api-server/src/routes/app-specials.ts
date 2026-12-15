import { Router } from 'express';
import { randomUUID } from 'crypto';
import { db, appSpecialsTable, appSpecialVersionsTable, storeSettingsTable } from '@workspace/db';
import { eq, sql } from 'drizzle-orm';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { requireManagerPermission } from '../middlewares/managerPermission.js';
import { loadOffers, specialsEnabled, validateDefinition, SPECIALS_ENABLED_KEY, loadSpecialCatalog } from '../lib/appSpecials.js';
import { offerStatus } from '../lib/specialPricing.js';
import { quoteAppCheckout } from '../lib/appPriceAgreement.js';
import { ensureSpecialsSchemaReady } from '../lib/ensureSpecialsSchemaReady.js';

export const customerSpecialsRouter = Router();
customerSpecialsRouter.use(requireAuth);
customerSpecialsRouter.get('/', async (req, res) => {
  if (req.user!.role !== 'customer') return res.status(403).json({ error: 'Customer app only.' });
  const enabled = await specialsEnabled();
  const offers = enabled ? (await loadOffers()).filter(o => offerStatus(o) === 'live') : [];
  // Customer-safe concrete catalog choices, no cost/wholesale data.
  const catalog = await loadSpecialCatalog([...new Set(offers.flatMap(o => o.slots.flatMap(s => s.selections.map(c => c.productId))))]);
  const safe = offers.map(o => ({ ...o, status: offerStatus(o), slots: o.slots.map(s => ({ ...s, selections: s.selections.filter(c => {
    const p = catalog.products.find(p => p.id === c.productId);
    return p?.isActive && p.isAvailable && !p.isSoldOut && !p.isComingSoon;
  }) })) })).filter(o => o.slots.every(s => s.selections.length));
  return res.json({ enabled, data: safe });
});
customerSpecialsRouter.post('/quote', async (req, res) => {
  try { return res.json(await quoteAppCheckout(req.user!, req.body ?? {})); }
  catch (error) { return res.status(400).json({ error: (error as Error).message }); }
});
export const directorSpecialsRouter = Router();
// This router shares /director with the manager-enabled routers. Restrict
// only specials paths; otherwise this guard blocks every manager endpoint.
directorSpecialsRouter.use('/app-specials', requireRole('director', 'manager', 'master'), requireManagerPermission('products'));
directorSpecialsRouter.get('/app-specials', async (_req, res) => {
  const [offers, enabled] = await Promise.all([loadOffers(), specialsEnabled()]);
  return res.json({ enabled, data: offers.map(o => ({ ...o, status: offerStatus(o) })) });
});
directorSpecialsRouter.post('/app-specials/enablement', async (req, res) => {
  if (typeof req.body?.enabled !== 'boolean') return res.status(400).json({ error: 'enabled must be a boolean.' });
  await db.insert(storeSettingsTable).values({ key: SPECIALS_ENABLED_KEY, value: String(req.body.enabled), updatedBy: req.user!.id })
    .onConflictDoUpdate({ target: storeSettingsTable.key, set: { value: String(req.body.enabled), updatedAt: new Date(), updatedBy: req.user!.id } });
  req.log.info({ actorId: req.user!.id, enabled: req.body.enabled }, 'App specials enablement changed');
  return res.json({ enabled: req.body.enabled });
});
directorSpecialsRouter.post('/app-specials', async (req, res) => {
  try {
    await ensureSpecialsSchemaReady();
    const definition = await validateDefinition(req.body);
    const id = randomUUID(), version = 1;
    await db.transaction(async tx => {
      await tx.insert(appSpecialsTable).values({ id, version, definition, updatedBy: req.user!.id });
      await tx.insert(appSpecialVersionsTable).values({ key: `${id}:${version}`, offerId: id, version, definition, actorId: req.user!.id });
    });
    return res.status(201).json({ ...definition, id, version, status: offerStatus({ ...definition, id, version }) });
  } catch (error) { return res.status(400).json({ error: (error as Error).message }); }
});
directorSpecialsRouter.put('/app-specials/:id', async (req, res) => {
  try {
    await ensureSpecialsSchemaReady();
    let definition;
    if (req.body?.state === 'paused') {
      const existing = (await loadOffers()).find(o => o.id === req.params.id);
      if (!existing) throw new Error('Offer not found.');
      const { id: _id, version: _version, ...current } = existing;
      definition = { ...current, state: 'paused' as const };
    } else definition = await validateDefinition(req.body);
    const offer = await db.transaction(async tx => {
      const rows = await tx.execute(sql`SELECT version FROM app_specials WHERE id=${req.params.id} FOR UPDATE`);
      const current = rows.rows[0] as { version: number } | undefined;
      if (!current) throw new Error('Offer not found.');
      if (current.version !== req.body.version) throw new Error('Another director changed this offer. Reload before editing.');
      const version = current.version + 1;
      await tx.update(appSpecialsTable).set({ definition, version, updatedBy: req.user!.id, updatedAt: new Date() }).where(eq(appSpecialsTable.id, req.params.id));
      await tx.insert(appSpecialVersionsTable).values({ key: `${req.params.id}:${version}`, offerId: req.params.id, version, definition, actorId: req.user!.id });
      return { ...definition, id: req.params.id, version };
    });
    return res.json({ ...offer, status: offerStatus(offer) });
  } catch (error) { return res.status(400).json({ error: (error as Error).message }); }
});
