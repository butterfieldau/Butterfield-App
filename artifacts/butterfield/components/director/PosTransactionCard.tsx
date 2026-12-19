import React from 'react';
import type { PosTransaction } from '@/lib/api';
import { posTransactionToApiOrder } from '@/lib/orderStatus';
import { UnifiedOrderRow } from './UnifiedOrderRow';

/** Backward-compatible wrapper delegating to the canonical UnifiedOrderRow. */
export default function PosTransactionCard({
  tx,
  onPress,
}: {
  tx: PosTransaction;
  onPress?: () => void;
}) {
  return (
    <UnifiedOrderRow
      order={posTransactionToApiOrder(tx)}
      onPress={onPress ?? (() => {})}
      variant="card"
      showChannelBadge={false}
    />
  );
}
