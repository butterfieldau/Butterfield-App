export function existingPaymentIntentOrderBelongsToCustomer(
  order: { userId: string } | null | undefined,
  userId: string,
): boolean {
  return order?.userId === userId;
}
