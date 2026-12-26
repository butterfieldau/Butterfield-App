import React, { memo, useCallback, useRef } from 'react';
import { PlatformPay, PlatformPayButton, usePlatformPay } from '@stripe/stripe-react-native';
import { formatApplePayAmount, runApplePayConfirmation } from '@/lib/applePayCheckout';

export type StableApplePayButtonProps = {
  clientSecret: string | null;
  totalAmountCents: number;
  paymentConfirmed?: boolean;
  merchantCountryCode?: string;
  currencyCode?: string;
  onSuccess?: () => void;
  onError?: (message: string, cancelled?: boolean) => void;
  onFinished?: () => void;
};

function StableApplePayButtonBase({
  clientSecret,
  totalAmountCents,
  paymentConfirmed = false,
  merchantCountryCode = 'AU',
  currencyCode = 'AUD',
  onSuccess,
  onError,
  onFinished,
}: StableApplePayButtonProps) {
  const { confirmPlatformPayPayment } = usePlatformPay();
  const processingRef = useRef(false);

  const handlePress = useCallback(async () => {
    if (processingRef.current) return;
    if (!clientSecret) return; // button is only rendered once the secret is ready
    processingRef.current = true;

    try {
      if (paymentConfirmed) {
        await onSuccess?.();
        return;
      }
      await runApplePayConfirmation(
        () => confirmPlatformPayPayment(clientSecret, {
          applePay: {
            merchantCountryCode,
            currencyCode,
            cartItems: [
              {
                label: 'Butterfield',
                amount: formatApplePayAmount(totalAmountCents),
                paymentType: PlatformPay.PaymentType.Immediate,
              },
            ],
          },
        } as any),
        onSuccess,
        onError,
      );
    } catch (error) {
      onError?.(error instanceof Error ? error.message : 'Something went wrong with Apple Pay.');
    } finally {
      processingRef.current = false;
      onFinished?.();
    }
  }, [
    clientSecret,
    totalAmountCents,
    paymentConfirmed,
    merchantCountryCode,
    currencyCode,
    confirmPlatformPayPayment,
    onSuccess,
    onError,
    onFinished,
  ]);

  return (
    <PlatformPayButton
      type={PlatformPay.ButtonType.Pay}
      appearance={PlatformPay.ButtonStyle.Black}
      borderRadius={12}
      onPress={handlePress}
      style={{ width: '100%', height: 52 }}
    />
  );
}

export const StableApplePayButton = memo(StableApplePayButtonBase);
