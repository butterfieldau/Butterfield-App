import { loadOffers, loadSpecialCatalog, specialsEnabled } from './appSpecials.js';
import { offerStatus } from './specialPricing.js';
import { randomUUID } from 'node:crypto';

export function publicPushProduct(product: {
  isActive?: boolean; isAvailable?: boolean; isSoldOut?: boolean; isComingSoon?: boolean;
} | undefined): boolean {
  return !!product && product.isActive !== false && product.isAvailable !== false &&
    !product.isSoldOut && !product.isComingSoon;
}

export async function resolvePushDestination(destination: { kind: 'home' | 'product' | 'special'; id?: string } | undefined) {
  if (!destination || destination.kind === 'home') return { destinationType: 'home' };
  const id = destination.id?.trim();
  if (!id || id.length > 200) throw new Error('Choose a product or special before sending.');
  if (destination.kind === 'product') {
    const catalog = await loadSpecialCatalog([id]);
    if (!publicPushProduct(catalog.products.find(p => p.id === id))) {
      throw new Error('This product is no longer available. Choose another product.');
    }
    return {
      destinationType: 'product', destinationId: id, actionType: 'screen',
      actionValue: `/product?id=${encodeURIComponent(id)}`,
    };
  }
  const offer = (await loadOffers()).find(o => o.id === id);
  if (!(await specialsEnabled()) || !offer || offerStatus(offer) !== 'live') {
    throw new Error('This special is not currently running. Choose a live special.');
  }
  const catalog = await loadSpecialCatalog(offer.slots.flatMap(s => s.selections.map(p => p.productId)));
  if (!offer.slots.length || !offer.slots.every(slot =>
    slot.selections.some(selection => publicPushProduct(catalog.products.find(p => p.id === selection.productId))))) {
    throw new Error('This special has unavailable products. Choose another special.');
  }
  return {
    destinationType: 'special', destinationId: id, actionType: 'screen',
    // Existing app releases already know this route; newer releases also open
    // the selected offer immediately instead of stopping at the menu.
    actionValue: `/(customer)/menu?specialId=${encodeURIComponent(id)}&pushId=${randomUUID()}`,
  };
}
