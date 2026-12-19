import React from 'react';
import { Redirect } from 'expo-router';
import { CustomerProfileModal } from '@/components/director/people';

/**
 * Legacy export kept for backwards compatibility with any caller importing ShopifyCustomerDetailModal.
 */
export function ShopifyCustomerDetailModal({
  customerId,
  onClose,
  onDelete,
}: {
  customerId: string;
  onClose: () => void;
  onDelete?: () => void;
}) {
  return (
    <CustomerProfileModal
      visible
      customerId={customerId}
      onClose={onClose}
      onRefreshList={onDelete}
    />
  );
}

export default function LegacyDirectorCustomersRedirect() {
  return <Redirect href={'/(director)/users?tab=Customers' as any} />;
}
