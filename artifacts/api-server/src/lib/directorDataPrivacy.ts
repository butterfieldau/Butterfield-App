export function redactWholesaleOrderFinancials<T extends Record<string, any>>(order: T) {
  const sensitiveField =
    /price|amount|subtotal|total|tax|gst|discount|cost|invoice|paid|payment|credit|refund|stripe|deliveryFee|handlingFee|overrideCents/i;
  const safe: Record<string, any> = { ...order };
  for (const field of Object.keys(safe)) {
    if (sensitiveField.test(field)) delete safe[field];
  }
  if (Array.isArray(order.items)) {
    safe.items = order.items.map((item: Record<string, any>) => {
      const safeItem = { ...item };
      for (const field of Object.keys(safeItem)) {
        if (sensitiveField.test(field)) delete safeItem[field];
      }
      return safeItem;
    });
  }
  safe.financialsRestricted = true;
  return safe;
}
