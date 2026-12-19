import React from 'react';
import type { ApiOrder } from '@/lib/api';
import { UnifiedOrderRow } from './UnifiedOrderRow';

/** Backward-compatible wrapper delegating to the canonical UnifiedOrderRow. */
export default function DirectorOrderCard({
  order,
  onPress,
  onPrint,
  printing,
}: {
  order: ApiOrder;
  onPress: () => void;
  onPrint: () => Promise<void> | void;
  printing: boolean;
}) {
  return (
    <UnifiedOrderRow
      order={order}
      onPress={onPress}
      variant="card"
      onPrint={onPrint}
      printing={printing}
    />
  );
}
