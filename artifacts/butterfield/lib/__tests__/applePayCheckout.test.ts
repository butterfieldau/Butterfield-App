import { describe, expect, it, vi } from 'vitest';
import {
  buildApplePayCheckoutKey,
  formatApplePayAmount,
  isUsableApplePayIntent,
  runApplePayConfirmation,
  type ApplePayIntentSnapshot,
} from '../applePayCheckout';

const checkout = {
  items: [{ productId: 'cookie', quantity: 2, selectedOptions: [{ optionId: 'warm' }] }],
  orderType: 'delivery',
  discountCode: ' welcome ',
  claimedRewardId: 'reward-1',
  loyaltyPointsUsed: 100,
  useFreeCoffeeReward: false,
  storeId: 'store-1',
  deliveryAddress: '1 Main St, Sydney NSW 2000',
};

describe('Apple Pay checkout intent', () => {
  it('keys a prepared intent to the exact priced checkout selections', () => {
    const key = buildApplePayCheckoutKey(checkout);
    expect(buildApplePayCheckoutKey({ ...checkout, discountCode: 'WELCOME' })).toBe(key);
    expect(buildApplePayCheckoutKey({
      ...checkout,
      items: [{ ...checkout.items[0], quantity: 1 }],
    })).not.toBe(key);
    expect(buildApplePayCheckoutKey({ ...checkout, orderType: 'pickup' })).not.toBe(key);
    expect(buildApplePayCheckoutKey({ ...checkout, loyaltyPointsUsed: 50 })).not.toBe(key);
    expect(buildApplePayCheckoutKey({ ...checkout, deliveryAddress: '2 Main St, Sydney NSW 2000' })).not.toBe(key);
  });

  it('only accepts a complete server intent for the current checkout', () => {
    const intent: ApplePayIntentSnapshot = {
      clientSecret: 'pi_test_secret',
      paymentIntentId: 'pi_test',
      amountCents: 1234,
      checkoutKey: 'current',
    };
    expect(isUsableApplePayIntent(intent, 'current')).toBe(true);
    expect(isUsableApplePayIntent(intent, 'changed')).toBe(false);
    expect(isUsableApplePayIntent({ ...intent, amountCents: 49 }, 'current')).toBe(false);
    expect(isUsableApplePayIntent({ ...intent, clientSecret: '' }, 'current')).toBe(false);
  });

  it('formats Apple Pay display amounts from server cents without float drift', () => {
    expect(formatApplePayAmount(1234)).toBe('12.34');
    expect(formatApplePayAmount(5)).toBe('0.05');
    expect(() => formatApplePayAmount(1.5)).toThrow(/integer number of cents/);
  });

  it('waits for order submission and reports its failure without dropping the payment result', async () => {
    let finishOrder!: () => void;
    let orderFinished = false;
    const result = runApplePayConfirmation(
      async () => ({}),
      () => new Promise<void>((resolve) => {
        finishOrder = () => {
          orderFinished = true;
          resolve();
        };
      }),
    );

    await Promise.resolve();
    expect(orderFinished).toBe(false);
    finishOrder();
    await expect(result).resolves.toBe(true);
    expect(orderFinished).toBe(true);

    const onError = vi.fn();
    await expect(runApplePayConfirmation(
      async () => ({}),
      async () => { throw new Error('Order service unavailable'); },
      onError,
    )).resolves.toBe(false);
    expect(onError).toHaveBeenCalledWith('Order service unavailable');
  });

  it('identifies a cancelled wallet sheet as a recoverable cancellation', async () => {
    const onError = vi.fn();
    await expect(runApplePayConfirmation(
      async () => ({ error: { code: 'Canceled', message: 'Cancelled' } }),
      vi.fn(),
      onError,
    )).resolves.toBe(false);
    expect(onError).toHaveBeenCalledWith('Cancelled', true);
  });
});
